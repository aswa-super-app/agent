import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";

// Statement of Changes in Equity (MPERS Section 6)
// Columns: Share Capital, Retained Earnings, Total Equity
// Rows: Opening → Net Income → Dividends → Other → Closing
// Supports ?year=YYYY (default current year)
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const yearParam = searchParams.get("year");
  const year = yearParam ? parseInt(yearParam, 10) : new Date().getFullYear();

  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;

  // Entries before the fiscal year (for opening balances)
  const priorEntries = serialize(await prisma.journalEntry.findMany({
    where: { status: "Posted", date: { lt: yearStart } },
    include: { lines: true },
  }));

  // Entries within the fiscal year (for current period movement)
  const currentEntries = serialize(await prisma.journalEntry.findMany({
    where: { status: "Posted", date: { gte: yearStart, lte: yearEnd } },
    include: { lines: true },
  }));

  // Compute opening balances from prior-period entries
  let openingShareCapital = 0;
  let openingRetained = 0;

  for (const je of priorEntries) {
    for (const line of je.lines) {
      const code = parseInt(line.accountCode, 10);
      const net = (line.credit || 0) - (line.debit || 0);

      if (line.accountCode === "3000") {
        openingShareCapital += net;
      } else if (line.accountCode === "3100") {
        openingRetained += net;
      } else if (code >= 4000 && code < 5000) {
        openingRetained += net; // prior revenue closes to retained
      } else if (code >= 5000) {
        openingRetained -= (line.debit || 0) - (line.credit || 0); // prior expenses close to retained
      }
    }
  }

  // Compute current period P&L from current-year entries
  let currentShareCapital = 0;
  let totalRevenue = 0;
  let totalExpenses = 0;

  for (const je of currentEntries) {
    for (const line of je.lines) {
      const code = parseInt(line.accountCode, 10);
      const net = (line.credit || 0) - (line.debit || 0);

      if (line.accountCode === "3000") {
        currentShareCapital += net;
      } else if (line.accountCode === "3100") {
        openingRetained += net; // direct RE adjustments in current year affect opening
      } else if (code >= 4000 && code < 5000) {
        totalRevenue += net;
      } else if (code >= 5000) {
        totalExpenses += (line.debit || 0) - (line.credit || 0);
      }
    }
  }

  const netIncome = totalRevenue - totalExpenses;
  const shareCapital = openingShareCapital + currentShareCapital;
  const closingRetained = openingRetained + netIncome;

  const r = (n: number) => Math.round(n * 100) / 100;

  const statement = {
    period: `FY${year}`,
    columns: ["Share Capital", "Retained Earnings", "Total Equity"],
    rows: [
      {
        label: "Opening Balance",
        shareCapital: r(openingShareCapital),
        retainedEarnings: r(openingRetained),
        totalEquity: r(openingShareCapital + openingRetained),
      },
      {
        label: "Net Income for the Period",
        shareCapital: 0,
        retainedEarnings: r(netIncome),
        totalEquity: r(netIncome),
      },
      {
        label: "Dividends Declared",
        shareCapital: 0,
        retainedEarnings: 0, // placeholder — no dividend tracking yet
        totalEquity: 0,
      },
      {
        label: "Closing Balance",
        shareCapital: r(shareCapital),
        retainedEarnings: r(closingRetained),
        totalEquity: r(shareCapital + closingRetained),
      },
    ],
    summary: {
      totalRevenue: r(totalRevenue),
      totalExpenses: r(totalExpenses),
      netIncome: r(netIncome),
    },
  };

  return NextResponse.json(statement);
}
