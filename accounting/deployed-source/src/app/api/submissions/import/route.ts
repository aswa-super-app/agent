import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import {
  COMMISSION_SHARING,
  type SubmissionLine,
} from "@/lib/types";
import { getGL } from "@/lib/gl";

// Known data corrections
const RATE_CORRECTIONS: Record<string, Record<string, number>> = {
  "0.54|0.33|0.22|0.16|0.8|0.8": { commY5: 0.08, commY6: 0.08 },
};

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  // Resolve all commission GL codes before processing
  const [glCommReceivable, glCommRevenue, glCommExpenseAA, glCommExpenseFAR,
    glCommPayableAA, glCommPayableFAR, glBSCPayable] = await Promise.all([
    getGL("COMMISSION_RECEIVABLE"),
    getGL("COMMISSION_REVENUE"),
    getGL("COMMISSION_EXPENSE_AA"),
    getGL("COMMISSION_EXPENSE_FAR"),
    getGL("COMMISSION_PAYABLE_AA"),
    getGL("COMMISSION_PAYABLE_FAR"),
    getGL("BSC_PAYABLE"),
  ]);
  const commGL = {
    COMMISSION_RECEIVABLE: glCommReceivable,
    COMMISSION_REVENUE: glCommRevenue,
    COMMISSION_EXPENSE_AA: glCommExpenseAA,
    COMMISSION_EXPENSE_FAR: glCommExpenseFAR,
    COMMISSION_PAYABLE_AA: glCommPayableAA,
    COMMISSION_PAYABLE_FAR: glCommPayableFAR,
    BSC_PAYABLE: glBSCPayable,
  };

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const fyParam = formData.get("fiscalYear") as string | null;

  if (!file) {
    return NextResponse.json({ error: "CSV file is required" }, { status: 400 });
  }

  const fiscalYear = fyParam ? parseInt(fyParam) : new Date().getFullYear();

  const text = await file.text();
  const allRows = parseCSVText(text);

  if (allRows.length < 2) {
    return NextResponse.json(
      { error: "CSV must have a header row and at least one data row" },
      { status: 400 }
    );
  }

  const header = allRows[0].map((h) => h.trim());
  const col: Record<string, number> = {};
  header.forEach((h, i) => { col[h] = i; });

  const required = [
    "submissionDate", "submissionId", "principalId",
    "basicriderTpaSstFeeOthers", "commY1", "commY2",
  ];
  for (const c of required) {
    if (col[c] === undefined) {
      return NextResponse.json(
        { error: `Missing required column: ${c}. Found: ${header.join(", ")}` },
        { status: 400 }
      );
    }
  }

  const licCol = header.find((h) => h.startsWith("lineItemContribution")) || "lineItemContribution";
  const tcCol = header.find((h) => h.startsWith("totalContribution")) || "totalContribution";
  void tcCol; // used by some CSV layouts
  const cy4Col = header.find((h) => h.toLowerCase() === "commy4") || "CommY4";

  const rawRows: Record<string, string>[] = [];
  const parseErrors: string[] = [];

  for (let i = 1; i < allRows.length; i++) {
    const cells = allRows[i];
    if (cells.length < required.length) continue;
    const record: Record<string, string> = {};
    header.forEach((h, idx) => { record[h.trim()] = (cells[idx] || "").trim(); });
    rawRows.push(record);
  }

  const grouped = new Map<string, Record<string, string>[]>();
  for (const row of rawRows) {
    const sid = row["submissionId"];
    if (!sid) continue;
    if (!grouped.has(sid)) grouped.set(sid, []);
    grouped.get(sid)!.push(row);
  }

  // Build submission data objects
  interface SubData {
    submissionId: string; uniqueSubmissionId: string; submissionDate: string;
    faAdviserName: string; farAdviserName: string; aaAdviserName: string;
    sellingAdviserName: string; sellingAdviserRank: string;
    referenceOrCertificateNo: string; clientContactCategory: string; clientName: string;
    transactionType: string; principalId: string; businessCode: string;
    coverageStartDate: string; coverageEndDate: string; coveragePeriod: string;
    coverageFrequency: string; productCategory: string;
    totalContribution: number; totalCommissionReceivable: number;
    commissionYear: number; commissionStatus: string;
    lines: SubmissionLine[];
  }

  const submissions: SubData[] = [];

  for (const [submissionId, rows] of grouped) {
    const first = rows[0];
    const isoDate = parseDMY(first["submissionDate"]);
    if (!isoDate) {
      parseErrors.push(`${submissionId}: invalid date "${first["submissionDate"]}"`);
      continue;
    }

    const subYear = parseInt(isoDate.substring(0, 4));
    const commYearNum = fiscalYear - subYear + 1;
    const coverStart = parseDMY(first["CoverageStartDate"]) || isoDate;
    const coverEnd = parseDMY(first["CoverageEndDate"]) || "";

    const subLines: SubmissionLine[] = [];
    let totalContrib = 0;
    let totalCommission = 0;

    for (const row of rows) {
      const rawContrib = row[licCol] || row["lineItemContribution"] || "0";
      const contrib = parseNum(rawContrib);

      let y1 = parseFloat(row["commY1"]) || 0;
      let y2 = parseFloat(row["commY2"]) || 0;
      let y3 = parseFloat(row["commY3"]) || 0;
      let y4 = parseFloat(row[cy4Col] || row["CommY4"] || row["commy4"]) || 0;
      let y5 = parseFloat(row["commY5"]) || 0;
      let y6 = parseFloat(row["commY6"]) || 0;

      const rateKey = `${y1}|${y2}|${y3}|${y4}|${y5}|${y6}`;
      const correction = RATE_CORRECTIONS[rateKey];
      if (correction) {
        if (correction.commY5 !== undefined) y5 = correction.commY5;
        if (correction.commY6 !== undefined) y6 = correction.commY6;
      }

      const commRate = getCommRate(commYearNum, y1, y2, y3, y4, y5, y6);
      const lineCommission = round2(commRate * contrib);

      totalContrib += contrib;
      totalCommission += lineCommission;

      subLines.push({
        lineType: row["basicriderTpaSstFeeOthers"] as SubmissionLine["lineType"],
        productCode: row["productCode"] || "",
        productName: row["productName"] || "",
        productDetails: row["productDetails"] || "",
        lineItemContribution: round2(contrib),
        productBSC: row["productBSC"] === "Yes",
        commY1: y1, commY2: y2, commY3: y3,
        commY4: y4, commY5: y5, commY6: y6,
      });
    }

    submissions.push({
      submissionId,
      uniqueSubmissionId: first["uniqueSubmissionId"] || submissionId,
      submissionDate: isoDate,
      faAdviserName: first["faAdviserName"] || "",
      farAdviserName: first["farAdviserName"] || "",
      aaAdviserName: first["aaAdviserName"] || "",
      sellingAdviserName: first["sellingAdviserName"] || "",
      sellingAdviserRank: first["sellingAdviserRankOnSubmission"] || "AA",
      referenceOrCertificateNo: first["referenceOrCertificateNo"] || "",
      clientContactCategory: first["clientContactCategory"] || "",
      clientName: first["clientName"] || "",
      transactionType: first["transactionType"] || "",
      principalId: first["principalId"] || "",
      businessCode: first["businessCode"] || "",
      coverageStartDate: coverStart,
      coverageEndDate: coverEnd,
      coveragePeriod: first["coveragePeriod"] || "",
      coverageFrequency: first["coverageFrequency"] || "OneTime",
      productCategory: first["productCategory"] || "",
      totalContribution: round2(totalContrib),
      totalCommissionReceivable: round2(totalCommission),
      commissionYear: commYearNum > 0 && commYearNum <= 6 ? commYearNum : 0,
      commissionStatus: "Accrued",
      lines: subLines,
    });
  }

  // Batch write submissions + JEs in a single Prisma transaction
  let writtenSubs = 0;
  let writtenJEs = 0;

  // Process in chunks to avoid overly large transactions
  const CHUNK = 100;
  for (let i = 0; i < submissions.length; i += CHUNK) {
    const chunk = submissions.slice(i, i + CHUNK);

    await prisma.$transaction(async (tx) => {
      for (const sub of chunk) {
        const created = await tx.submission.create({
          data: {
            submissionId: sub.submissionId,
            uniqueSubmissionId: sub.uniqueSubmissionId,
            submissionDate: sub.submissionDate,
            faAdviserName: sub.faAdviserName,
            farAdviserName: sub.farAdviserName,
            aaAdviserName: sub.aaAdviserName,
            sellingAdviserName: sub.sellingAdviserName,
            sellingAdviserRank: sub.sellingAdviserRank as any,
            referenceOrCertificateNo: sub.referenceOrCertificateNo,
            clientContactCategory: sub.clientContactCategory,
            clientName: sub.clientName,
            transactionType: sub.transactionType,
            principalCode: sub.principalId,
            businessCode: sub.businessCode,
            coverageStartDate: sub.coverageStartDate,
            coverageEndDate: sub.coverageEndDate,
            coveragePeriod: sub.coveragePeriod,
            coverageFrequency: sub.coverageFrequency as any,
            productCategory: sub.productCategory,
            totalContribution: sub.totalContribution,
            totalCommissionReceivable: sub.totalCommissionReceivable,
            commissionYear: sub.commissionYear,
            commissionStatus: sub.commissionStatus as any,
            lines: {
              create: sub.lines.map((l) => ({
                lineType: l.lineType,
                productCode: l.productCode,
                productName: l.productName,
                productDetails: l.productDetails,
                lineItemContribution: l.lineItemContribution,
                productBSC: l.productBSC,
                commY1: l.commY1, commY2: l.commY2, commY3: l.commY3,
                commY4: l.commY4, commY5: l.commY5, commY6: l.commY6,
              })),
            },
          },
        });
        writtenSubs++;

        // Generate commission JE if applicable
        if (sub.totalCommissionReceivable > 0) {
          const je = buildCommissionJE(sub, commGL);
          if (je) {
            await tx.journalEntry.create({
              data: {
                date: je.date,
                reference: je.reference,
                description: je.description,
                totalDebit: je.totalDebit,
                totalCredit: je.totalCredit,
                status: je.status as any,
                sourceType: "submission",
                sourceId: created.id,
                lines: { create: je.lines },
              },
            });
            await tx.submission.update({
              where: { id: created.id },
              data: { journalRef: je.reference },
            });
            writtenJEs++;
          }
        }
      }
    });
  }

  // Compute breakdown summary
  const byFrequency: Record<string, { count: number; comm: number }> = {};
  const byCommYear: Record<string, { count: number; comm: number }> = {};
  const futureDated: string[] = [];

  for (const sub of submissions) {
    const fk = sub.coverageFrequency;
    if (!byFrequency[fk]) byFrequency[fk] = { count: 0, comm: 0 };
    byFrequency[fk].count++;
    byFrequency[fk].comm += sub.totalCommissionReceivable;

    const yk = `Y${sub.commissionYear}`;
    if (!byCommYear[yk]) byCommYear[yk] = { count: 0, comm: 0 };
    byCommYear[yk].count++;
    byCommYear[yk].comm += sub.totalCommissionReceivable;

    if (sub.commissionYear === 0) {
      futureDated.push(`${sub.submissionId} (${sub.submissionDate}) — beyond FY${fiscalYear} trail range, RM 0 commission`);
    }
  }

  await logAudit("submissions", "bulk-import", "create", undefined, { imported: writtenSubs, journalsCreated: writtenJEs, fiscalYear } as unknown as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json({
    imported: writtenSubs,
    journalsCreated: writtenJEs,
    totalCSVRows: rawRows.length,
    uniqueSubmissions: grouped.size,
    fiscalYear,
    totalCommissionReceivable: round2(
      submissions.reduce((s, sub) => s + sub.totalCommissionReceivable, 0)
    ),
    byFrequency,
    byCommYear,
    warnings: futureDated,
    errors: parseErrors.length,
    errorDetails: parseErrors.slice(0, 20),
  }, { status: 201 });
}

// --- Commission Journal Entry Builder ---
interface JELineData { accountCode: string; accountName: string; debit: number; credit: number; description?: string }
interface JEData { date: string; reference: string; description: string; totalDebit: number; totalCredit: number; status: string; lines: JELineData[] }

function buildCommissionJE(sub: { submissionId: string; submissionDate: string; principalId: string; clientName: string; commissionYear: number; coverageFrequency: string; totalCommissionReceivable: number; farAdviserName: string; aaAdviserName: string; lines: SubmissionLine[] }, commGL: Record<string, string>): JEData | null {
  const comm = sub.totalCommissionReceivable;
  if (comm <= 0) return null;

  let totalAAPaid = 0;
  let totalFAR = 0;
  let totalBSC = 0;

  for (const line of sub.lines) {
    const rate = getCommRate(sub.commissionYear,
      line.commY1, line.commY2, line.commY3,
      line.commY4, line.commY5, line.commY6);
    const lineComm = round2(rate * line.lineItemContribution);

    if (line.productBSC) {
      totalAAPaid += round2(lineComm * COMMISSION_SHARING.BSC_AA_RATE);
      totalFAR += round2(lineComm * COMMISSION_SHARING.BSC_FAR_RATE);
      totalBSC += round2(lineComm * COMMISSION_SHARING.BSC_HOLD_RATE);
    } else {
      totalAAPaid += round2(lineComm * COMMISSION_SHARING.AA_RATE);
      totalFAR += round2(lineComm * COMMISSION_SHARING.FAR_RATE);
    }
  }

  totalAAPaid = round2(totalAAPaid);
  totalFAR = round2(totalFAR);
  totalBSC = round2(totalBSC);
  const totalAAExpense = round2(totalAAPaid + totalBSC);

  const journalLines: JELineData[] = [];

  journalLines.push({ accountCode: commGL.COMMISSION_RECEIVABLE, accountName: "Commission Receivable", debit: comm, credit: 0, description: `${sub.principalId} - ${sub.submissionId} CommY${sub.commissionYear}` });
  journalLines.push({ accountCode: commGL.COMMISSION_REVENUE, accountName: "Commission Income", debit: 0, credit: comm, description: `${sub.principalId} - ${sub.clientName}` });

  if (totalAAExpense > 0) {
    journalLines.push({ accountCode: commGL.COMMISSION_EXPENSE_AA, accountName: "Commission Expense - AA", debit: totalAAExpense, credit: 0, description: `AA: ${sub.aaAdviserName}` });
    if (totalAAPaid > 0) journalLines.push({ accountCode: commGL.COMMISSION_PAYABLE_AA, accountName: "Commission Payable - AA", debit: 0, credit: totalAAPaid, description: `AA: ${sub.aaAdviserName}` });
    if (totalBSC > 0) journalLines.push({ accountCode: commGL.BSC_PAYABLE, accountName: "BSC Payable", debit: 0, credit: totalBSC, description: `BSC hold 1yr - ${sub.submissionId}` });
  }

  if (totalFAR > 0) {
    journalLines.push({ accountCode: commGL.COMMISSION_EXPENSE_FAR, accountName: "Commission Expense - FAR", debit: totalFAR, credit: 0, description: `FAR: ${sub.farAdviserName}` });
    journalLines.push({ accountCode: commGL.COMMISSION_PAYABLE_FAR, accountName: "Commission Payable - FAR", debit: 0, credit: totalFAR, description: `FAR: ${sub.farAdviserName}` });
  }

  const finalDebit = round2(journalLines.reduce((s, l) => s + l.debit, 0));
  const finalCredit = round2(journalLines.reduce((s, l) => s + l.credit, 0));

  if (Math.abs(finalDebit - finalCredit) > 0.01) return null;

  const dateStr = sub.submissionDate.replace(/-/g, "");
  const reference = `COMM-${dateStr}-${sub.submissionId.replace("SUB-", "")}`;

  return { date: sub.submissionDate, reference, description: `Commission: ${sub.principalId} ${sub.submissionId} - ${sub.clientName} (Y${sub.commissionYear}, ${sub.coverageFrequency})`, totalDebit: finalDebit, totalCredit: finalCredit, status: "Draft", lines: journalLines };
}

// --- Helpers ---
function getCommRate(year: number, y1: number, y2: number, y3: number, y4: number, y5: number, y6: number): number {
  switch (year) { case 1: return y1; case 2: return y2; case 3: return y3; case 4: return y4; case 5: return y5; case 6: return y6; default: return 0; }
}

function round2(n: number): number { return Math.round(n * 100) / 100; }

function parseNum(s: string): number {
  if (!s || s.match(/^\s*-\s*$/)) return 0;
  return parseFloat(s.replace(/,/g, "")) || 0;
}

function parseDMY(s: string): string | null {
  if (!s) return null;
  const parts = s.trim().split("/");
  if (parts.length !== 3) return null;
  const day = parseInt(parts[0]);
  const month = parseInt(parts[1]);
  const year = parseInt(parts[2]);
  if (!day || !month || !year) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseCSVText(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') { field += '"'; i++; } else { inQuotes = false; }
      } else { field += ch; }
    } else {
      if (ch === '"') { inQuotes = true; }
      else if (ch === ",") { row.push(field.trim()); field = ""; }
      else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && i + 1 < text.length && text[i + 1] === "\n") i++;
        row.push(field.trim());
        if (row.some((f) => f !== "")) rows.push(row);
        row = []; field = "";
      } else { field += ch; }
    }
  }
  if (field || row.length > 0) { row.push(field.trim()); if (row.some((f) => f !== "")) rows.push(row); }
  return rows;
}
