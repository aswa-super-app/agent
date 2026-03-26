import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";

const r2 = (n: number) => Math.round(n * 100) / 100;

const classify = (code: string) => {
  const n = parseInt(code, 10);
  if (n < 2000) return "Asset";
  if (n < 3000) return "Liability";
  if (n < 4000) return "Equity";
  if (n < 5000) return "Revenue";
  return "Expense";
};

async function computeBalances(dateFilter: { from?: string; to?: string }) {
  const where: Record<string, unknown> = { status: "Posted" };
  if (dateFilter.from || dateFilter.to) {
    where.date = {};
    if (dateFilter.from) (where.date as Record<string, string>).gte = dateFilter.from;
    if (dateFilter.to) (where.date as Record<string, string>).lte = dateFilter.to;
  }

  const entries = serialize(await prisma.journalEntry.findMany({
    where: where as any,
    include: { lines: true },
  }));

  const balances: Record<string, { accountCode: string; accountName: string; debit: number; credit: number }> = {};
  for (const je of entries) {
    for (const line of je.lines) {
      const key = line.accountCode;
      if (!balances[key]) {
        balances[key] = { accountCode: key, accountName: line.accountName, debit: 0, credit: 0 };
      }
      balances[key].debit += line.debit || 0;
      balances[key].credit += line.credit || 0;
    }
  }

  const accounts = Object.values(balances).sort((a, b) => a.accountCode.localeCompare(b.accountCode));

  const totalDebits = r2(accounts.reduce((s, a) => s + a.debit, 0));
  const totalCredits = r2(accounts.reduce((s, a) => s + a.credit, 0));
  const variance = r2(totalDebits - totalCredits);
  const isBalanced = Math.abs(variance) < 0.01;

  const withNet = accounts.map((a) => {
    const type = classify(a.accountCode);
    const normalIsDebit = type === "Asset" || type === "Expense";
    const net = normalIsDebit ? a.debit - a.credit : a.credit - a.debit;
    return { ...a, type, net };
  });

  const totalAssets = r2(withNet.filter((a) => a.type === "Asset").reduce((s, a) => s + a.net, 0));
  const totalLiabilities = r2(withNet.filter((a) => a.type === "Liability").reduce((s, a) => s + a.net, 0));
  const totalRevenue = r2(withNet.filter((a) => a.type === "Revenue").reduce((s, a) => s + a.net, 0));
  const totalExpenses = r2(withNet.filter((a) => a.type === "Expense").reduce((s, a) => s + a.net, 0));
  const netIncome = r2(totalRevenue - totalExpenses);

  // Equity breakdown: Share Capital (3000), Retained Earnings (3100), other equity accounts
  const shareCapital = r2(withNet.filter((a) => a.accountCode === "3000").reduce((s, a) => s + a.net, 0));
  const retainedEarnings = r2(withNet.filter((a) => a.accountCode === "3100").reduce((s, a) => s + a.net, 0));
  const otherEquity = r2(withNet.filter((a) => a.type === "Equity" && a.accountCode !== "3000" && a.accountCode !== "3100").reduce((s, a) => s + a.net, 0));
  const totalEquity = r2(shareCapital + retainedEarnings + otherEquity);

  return {
    accounts: withNet,
    trialBalance: accounts,
    trialBalanceCheck: { totalDebits, totalCredits, variance, isBalanced },
    summary: {
      totalAssets,
      totalLiabilities,
      totalEquity,
      totalRevenue,
      totalExpenses,
      netIncome,
    },
    equityBreakdown: {
      shareCapital,
      retainedEarnings,
      currentYearNetIncome: netIncome,
      otherEquity,
      totalEquity: r2(shareCapital + retainedEarnings + netIncome + otherEquity),
    },
  };
}

// Compute account balances from Posted journal entries
// Supports ?from=YYYY-MM-DD&to=YYYY-MM-DD for period-specific statements
// Supports ?compareTo=YYYY-MM-DD for comparative statements (prior period end date)
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const compareTo = searchParams.get("compareTo");

  const current = await computeBalances({ from: from || undefined, to: to || undefined });

  const result: Record<string, unknown> = {
    trialBalance: current.trialBalance,
    trialBalanceCheck: current.trialBalanceCheck,
    summary: current.summary,
    equityBreakdown: current.equityBreakdown,
    accounts: current.accounts,
  };

  // Comparative period: compute prior period balances with same span shifted back
  if (compareTo) {
    // compareTo is the end date of the prior period (e.g. "2024-12-31")
    // If from/to given, compute the same duration offset
    let priorFrom: string | undefined;
    if (from && to) {
      const fromDate = new Date(from);
      const toDate = new Date(to);
      const compareDate = new Date(compareTo);
      const spanMs = toDate.getTime() - fromDate.getTime();
      const priorStart = new Date(compareDate.getTime() - spanMs);
      priorFrom = priorStart.toISOString().slice(0, 10);
    }
    const prior = await computeBalances({ from: priorFrom, to: compareTo });
    result.prior = {
      trialBalance: prior.trialBalance,
      trialBalanceCheck: prior.trialBalanceCheck,
      summary: prior.summary,
      equityBreakdown: prior.equityBreakdown,
      accounts: prior.accounts,
    };
  }

  return NextResponse.json(result);
}
