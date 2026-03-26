import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(req.url);
  const year = parseInt(searchParams.get("year") || String(new Date().getFullYear()), 10);
  const month = searchParams.get("month") ? parseInt(searchParams.get("month")!, 10) : undefined;

  // Fetch budgets for the year (optionally filtered by month)
  const budgets = serialize(await prisma.budget.findMany({
    where: { year, ...(month ? { month } : {}) },
  }));

  // Determine date range for actuals
  const fromDate = month ? `${year}-${String(month).padStart(2, "0")}-01` : `${year}-01-01`;
  const toDate = month ? `${year}-${String(month).padStart(2, "0")}-31` : `${year}-12-31`;

  // Fetch actual GL balances from posted journal lines
  const journalLines = serialize(await prisma.journalLine.findMany({
    where: {
      journal: {
        date: { gte: fromDate, lte: toDate },
        status: "Posted",
      },
    },
    select: { accountCode: true, debit: true, credit: true },
  }));

  // Aggregate actuals by account
  const actualsByAccount = new Map<string, number>();
  for (const line of journalLines) {
    const prev = actualsByAccount.get(line.accountCode) || 0;
    actualsByAccount.set(line.accountCode, prev + line.debit - line.credit);
  }

  // Aggregate budgets by account (sum across months if full year)
  const budgetsByAccount = new Map<string, number>();
  for (const b of budgets) {
    const prev = budgetsByAccount.get(b.accountCode) || 0;
    budgetsByAccount.set(b.accountCode, prev + b.amount);
  }

  // Get all account names
  const allCodes = new Set([...actualsByAccount.keys(), ...budgetsByAccount.keys()]);
  const accounts = await prisma.account.findMany({
    where: { code: { in: Array.from(allCodes) } },
    select: { code: true, name: true, type: true },
  });
  const accountMap = new Map(accounts.map((a) => [a.code, a]));

  // Build variance rows
  const rows = Array.from(allCodes)
    .map((code) => {
      const acct = accountMap.get(code);
      const budget = budgetsByAccount.get(code) || 0;
      let actual = actualsByAccount.get(code) || 0;
      // For Revenue/Liability/Equity, natural balance is credit (negative debit-credit)
      if (acct && (acct.type === "Revenue" || acct.type === "Liability" || acct.type === "Equity")) {
        actual = -actual;
      }
      actual = Math.round(actual * 100) / 100;
      const variance = Math.round((actual - budget) * 100) / 100;
      const variancePct = budget !== 0 ? Math.round((variance / budget) * 10000) / 100 : null;
      return {
        accountCode: code,
        accountName: acct?.name || code,
        accountType: acct?.type || "Unknown",
        budget: Math.round(budget * 100) / 100,
        actual,
        variance,
        variancePct,
      };
    })
    .sort((a, b) => a.accountCode.localeCompare(b.accountCode));

  const totalBudget = Math.round(rows.reduce((s, r) => s + r.budget, 0) * 100) / 100;
  const totalActual = Math.round(rows.reduce((s, r) => s + r.actual, 0) * 100) / 100;

  return NextResponse.json({
    year,
    month: month || null,
    summary: { totalBudget, totalActual, totalVariance: Math.round((totalActual - totalBudget) * 100) / 100 },
    rows,
  });
}
