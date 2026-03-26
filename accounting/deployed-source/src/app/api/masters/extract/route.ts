import { NextResponse, NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { requireRole, isAuthError } from "@/lib/auth";
import type {
  AdviserRole,
} from "@/lib/types";

// Principal legal name mapping (from BNM registry)
const PRINCIPAL_NAMES: Record<string, string> = {
  EGTB: "Etiqa General Takaful Berhad",
  TIGB: "Takaful Ikhlas General Berhad",
  HLMT: "Hong Leong MSIG Takaful Berhad",
  STMAB: "Syarikat Takaful Malaysia Am Berhad",
  ZGTB: "Zurich General Takaful Malaysia Berhad",
  GETB: "Great Eastern Takaful Berhad",
  AIA: "AIA Public Takaful Bhd",
  ASWA: "ASWA Advisory Sdn Bhd",
  EFTB: "Etiqa Family Takaful Berhad",
  PruBSN: "Prudential BSN Takaful Berhad",
  ZFTB: "Zurich Takaful Malaysia Berhad",
};

// Classify principal by takaful type based on transaction types seen
function classifyLicenseTypes(txnTypes: Set<string>): string[] {
  const types: string[] = [];
  for (const t of txnTypes) {
    if (t === "Family Takaful" && !types.includes("Family Takaful")) types.push("Family Takaful");
    if (t === "General Takaful" && !types.includes("General Takaful")) types.push("General Takaful");
    if (t === "Group Takaful" && !types.includes("Group Takaful")) types.push("Group Takaful");
    if (t === "Others" && !types.includes("Others")) types.push("Others");
  }
  return types;
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  // 1. Read all submissions with lines
  const submissions = serialize(await prisma.submission.findMany({
    include: { lines: true },
  }));

  if (submissions.length === 0) {
    return NextResponse.json({ error: "No submissions found. Import CSV first." }, { status: 400 });
  }

  // Accumulators
  const principalMap = new Map<string, {
    code: string; txnTypes: Set<string>; categories: Set<string>;
    bizCodes: Set<string>; subCount: number; totalContrib: number;
  }>();
  const clientMap = new Map<string, {
    name: string; refNo: string; category: string;
    principals: Set<string>; policies: number; totalContrib: number;
  }>();
  const adviserMap = new Map<string, {
    name: string; ranks: Set<string>; roles: Set<string>;
    principals: Set<string>; sales: number;
  }>();
  const scheduleMap = new Map<string, {
    principalId: string; productCode: string; productName: string;
    lineType: string; productCategory: string; freq: string; hasBSC: boolean;
    y1: number; y2: number; y3: number; y4: number; y5: number; y6: number;
    count: number;
  }>();
  const bscEntries: Array<{
    submissionId: string; submissionDate: string; clientName: string;
    principalId: string; productCode: string; productName: string;
    lineType: string; lic: number; commRate: number; holdbackAmt: number;
    holdStartDate: string; expectedReleaseDate: string;
    sellingAdviserName: string; sellingAdviserRank: string;
  }> = [];

  // 2. Process each submission
  for (const sub of submissions) {
    const pid = sub.principalCode;

    // --- Principal ---
    if (!principalMap.has(pid)) {
      principalMap.set(pid, {
        code: pid, txnTypes: new Set(), categories: new Set(),
        bizCodes: new Set(), subCount: 0, totalContrib: 0,
      });
    }
    const p = principalMap.get(pid)!;
    p.txnTypes.add(sub.transactionType);
    if (sub.productCategory) p.categories.add(sub.productCategory);
    if (sub.businessCode) p.bizCodes.add(sub.businessCode);
    p.subCount++;
    p.totalContrib += sub.totalContribution || 0;

    // --- Client ---
    const clientKey = `${sub.clientName}|${sub.referenceOrCertificateNo}`;
    if (!clientMap.has(clientKey)) {
      clientMap.set(clientKey, {
        name: sub.clientName, refNo: sub.referenceOrCertificateNo,
        category: sub.clientContactCategory, principals: new Set(),
        policies: 0, totalContrib: 0,
      });
    }
    const c = clientMap.get(clientKey)!;
    c.principals.add(pid);
    c.policies++;
    c.totalContrib += sub.totalContribution || 0;

    // --- Advisers ---
    const addAdviser = (name: string, rank: string, role: AdviserRole) => {
      if (!name) return;
      if (!adviserMap.has(name)) {
        adviserMap.set(name, { name, ranks: new Set(), roles: new Set(), principals: new Set(), sales: 0 });
      }
      const a = adviserMap.get(name)!;
      if (rank) a.ranks.add(rank);
      a.roles.add(role);
      a.principals.add(pid);
      if (role === "Selling") a.sales++;
    };
    addAdviser(sub.sellingAdviserName, sub.sellingAdviserRank, "Selling");
    addAdviser(sub.aaAdviserName, "AA", "AA");
    addAdviser(sub.farAdviserName, "FAR", "FAR");
    addAdviser(sub.faAdviserName, "", "FA");

    // --- Product Commission Schedules + BSC ---
    for (const line of sub.lines || []) {
      const schedKey = `${pid}|${line.productCode}|${line.lineType}`;
      if (!scheduleMap.has(schedKey)) {
        scheduleMap.set(schedKey, {
          principalId: pid, productCode: line.productCode,
          productName: line.productName, lineType: line.lineType,
          productCategory: sub.productCategory, freq: sub.coverageFrequency,
          hasBSC: line.productBSC, y1: line.commY1, y2: line.commY2,
          y3: line.commY3, y4: line.commY4, y5: line.commY5, y6: line.commY6,
          count: 0,
        });
      }
      scheduleMap.get(schedKey)!.count++;

      // BSC holdback entries
      if (line.productBSC && line.lineItemContribution > 0) {
        const commRate = line.commY1 || 0;
        const grossComm = line.lineItemContribution * commRate;
        const holdbackAmt = grossComm * 0.175; // BSC_HOLD_RATE
        const holdDate = sub.submissionDate;
        const releaseDate = holdDate
          ? new Date(new Date(holdDate).getTime() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
          : "";

        bscEntries.push({
          submissionId: sub.submissionId, submissionDate: holdDate,
          clientName: sub.clientName, principalId: pid,
          productCode: line.productCode, productName: line.productName,
          lineType: line.lineType, lic: line.lineItemContribution,
          commRate, holdbackAmt, holdStartDate: holdDate,
          expectedReleaseDate: releaseDate,
          sellingAdviserName: sub.sellingAdviserName,
          sellingAdviserRank: sub.sellingAdviserRank,
        });
      }
    }
  }

  // 3. Clear existing master tables (idempotent re-extract)
  await prisma.$transaction([
    prisma.bSCHoldback.deleteMany(),
    prisma.adviser.deleteMany(),
    prisma.client.deleteMany(),
    prisma.commissionSchedule.deleteMany(),
    prisma.businessCode.deleteMany(),
    prisma.principal.deleteMany(),
  ]);

  // 4. Write Principals
  let principalCount = 0;
  for (const [, p] of principalMap) {
    await prisma.principal.create({
      data: {
        code: p.code,
        name: PRINCIPAL_NAMES[p.code] || p.code,
        bnmLicenseType: classifyLicenseTypes(p.txnTypes),
        productCategories: [...p.categories],
        businessCodes: {
          create: [...p.bizCodes].map((bc) => ({ businessCode: bc })),
        },
        paymentTermDays: 30,
        isActive: true,
        submissionCount: p.subCount,
        totalContribution: Math.round(p.totalContrib * 100) / 100,
      },
    });
    principalCount++;
  }

  // 5. Write Commission Schedules (batched via createMany)
  const freqMap: Record<string, string> = {
    "Monthly": "Monthly", "Quarterly": "Quarterly",
    "Half Yearly": "HalfYearly", "Yearly": "Yearly", "One Time": "OneTime",
  };
  const schedDocs = [...scheduleMap.values()].map((s) => ({
    principalCode: s.principalId,
    productCode: s.productCode,
    productName: s.productName,
    lineType: s.lineType,
    productCategory: s.productCategory,
    coverageFrequency: (freqMap[s.freq] || s.freq) as any,
    hasBSC: s.hasBSC,
    commY1: s.y1, commY2: s.y2, commY3: s.y3,
    commY4: s.y4, commY5: s.y5, commY6: s.y6,
    effectiveFrom: new Date("2022-01-01"),
    submissionCount: s.count,
  }));
  const schedResult = await prisma.commissionSchedule.createMany({ data: schedDocs });
  const scheduleCount = schedResult.count;

  // 6. Write Clients (batched via createMany)
  const clientDocs = [...clientMap.values()].map((c) => ({
    name: c.name,
    referenceNo: c.refNo || null,
    category: (c.category || undefined) as any,
    principalIds: [...c.principals],
    totalPolicies: c.policies,
    totalContribution: Math.round(c.totalContrib * 100) / 100,
    isActive: true,
  }));
  const clientResult = await prisma.client.createMany({ data: clientDocs });
  const clientCount = clientResult.count;

  // 7. Write Advisers
  let adviserCount = 0;
  for (const [, a] of adviserMap) {
    const ranksArr = [...a.ranks].filter(Boolean);
    const currentRank = ranksArr.includes("FAR") ? "FAR" : "AA";
    await prisma.adviser.create({
      data: {
        name: a.name,
        currentRank: currentRank as any,
        roles: [...a.roles],
        principalIds: [...a.principals],
        totalSales: a.sales,
        isActive: true,
        rankHistory: {
          create: [{ rank: currentRank as any, effectiveFrom: new Date("2022-01-01") }],
        },
      },
    });
    adviserCount++;
  }

  // 8. Write BSC Holdbacks (batched via createMany)
  const bscDocs = bscEntries.map((b) => ({
    submissionRef: b.submissionId,
    submissionDate: new Date(b.submissionDate),
    clientName: b.clientName,
    principalCode: b.principalId,
    productCode: b.productCode,
    productName: b.productName,
    lineType: b.lineType,
    lineItemContribution: b.lic,
    commissionRate: b.commRate,
    holdbackAmount: Math.round(b.holdbackAmt * 100) / 100,
    holdStartDate: new Date(b.holdStartDate),
    expectedReleaseDate: new Date(b.expectedReleaseDate),
    status: "Held" as any,
    sellingAdviserName: b.sellingAdviserName,
    sellingAdviserRank: b.sellingAdviserRank as any,
  }));
  const bscResult = await prisma.bSCHoldback.createMany({ data: bscDocs });
  const bscCount = bscResult.count;

  return NextResponse.json({
    extracted: {
      principals: principalCount,
      commissionSchedules: scheduleCount,
      clients: clientCount,
      advisers: adviserCount,
      bscHoldbacks: bscCount,
    },
    sourceSubmissions: submissions.length,
  });
}
