import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";
import { getGL } from "@/lib/gl";

// SST Register: summarise SST Output (Payable 2200) vs SST Input (Recoverable 1300)
// Supports ?from=YYYY-MM&to=YYYY-MM for period range (default current year)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isAuthError(auth)) return auth;

  const [glSSTPayable, glSSTRecoverable] = await Promise.all([
    getGL("SST_PAYABLE"),
    getGL("SST_RECOVERABLE"),
  ]);

  const { searchParams } = new URL(req.url);
  const now = new Date();
  const fromParam = searchParams.get("from") || `${now.getFullYear()}-01`;
  const toParam = searchParams.get("to") || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  // Fetch all journal lines for SST accounts within date range
  const journalLines = serialize(await prisma.journalLine.findMany({
    where: {
      accountCode: { in: [glSSTPayable, glSSTRecoverable] },
      journal: {
        date: { gte: `${fromParam}-01`, lte: `${toParam}-31` },
        status: "Posted",
      },
    },
    include: {
      journal: { select: { date: true, reference: true, description: true, sourceType: true } },
    },
    orderBy: { journal: { date: "asc" } },
  }));

  // Group by period (YYYY-MM)
  interface PeriodSummary {
    period: string;
    sstOutput: number; // Collected (SST Payable 2200 credits)
    sstInput: number;  // Paid (SST Recoverable 1300 debits)
    netPayable: number;
  }
  const periodsMap = new Map<string, PeriodSummary>();

  // Also build detail rows
  interface DetailRow {
    date: string;
    reference: string;
    description: string;
    sourceType: string;
    account: string;
    debit: number;
    credit: number;
  }
  const details: DetailRow[] = [];

  for (const line of journalLines) {
    const je = line.journal;
    const period = je.date.substring(0, 7);

    if (!periodsMap.has(period)) {
      periodsMap.set(period, { period, sstOutput: 0, sstInput: 0, netPayable: 0 });
    }
    const ps = periodsMap.get(period)!;

    if (line.accountCode === glSSTPayable) {
      // SST Output = credits on 2200 (collected from clients)
      ps.sstOutput += line.credit - line.debit;
    } else if (line.accountCode === glSSTRecoverable) {
      // SST Input = debits on 1300 (paid to vendors)
      ps.sstInput += line.debit - line.credit;
    }

    details.push({
      date: je.date,
      reference: je.reference,
      description: je.description,
      sourceType: je.sourceType || "",
      account: line.accountCode === glSSTPayable ? "SST Payable (Output)" : "SST Recoverable (Input)",
      debit: line.debit,
      credit: line.credit,
    });
  }

  const periods = Array.from(periodsMap.values())
    .map((p) => ({
      ...p,
      sstOutput: Math.round(p.sstOutput * 100) / 100,
      sstInput: Math.round(p.sstInput * 100) / 100,
      netPayable: Math.round((p.sstOutput - p.sstInput) * 100) / 100,
    }))
    .sort((a, b) => a.period.localeCompare(b.period));

  const totalOutput = Math.round(periods.reduce((s, p) => s + p.sstOutput, 0) * 100) / 100;
  const totalInput = Math.round(periods.reduce((s, p) => s + p.sstInput, 0) * 100) / 100;
  const totalNetPayable = Math.round((totalOutput - totalInput) * 100) / 100;

  // Fetch SST filing records to show filed vs unfiled status per period
  const filings = await prisma.sSTReturn.findMany({
    where: {
      periodFrom: { gte: fromParam },
      periodTo: { lte: toParam },
    },
    orderBy: { periodFrom: "asc" },
  });

  // Map filing status to each computed period
  const periodsWithFiling = periods.map((p) => {
    const filing = filings.find((f) => f.periodFrom <= p.period && f.periodTo >= p.period);
    return {
      ...p,
      filingStatus: filing ? filing.status : "Unfiled",
      filingId: filing?.id || null,
      filingReference: filing?.reference || null,
    };
  });

  return NextResponse.json({
    from: fromParam,
    to: toParam,
    summary: { totalOutput, totalInput, totalNetPayable },
    periods: periodsWithFiling,
    filings,
    details,
  });
}
