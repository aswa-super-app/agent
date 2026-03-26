import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";

// Cash Flow Statement — Indirect Method (MPERS Section 7)
// Supports ?from=YYYY-MM-DD&to=YYYY-MM-DD (default: full history)
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  // Build date filters for current period and prior period (opening balances)
  const periodWhere: Record<string, unknown> = { status: "Posted" };
  const priorWhere: Record<string, unknown> = { status: "Posted" };

  if (from || to) {
    periodWhere.date = {};
    if (from) {
      (periodWhere.date as Record<string, string>).gte = from;
      priorWhere.date = { lt: from };
    }
    if (to) (periodWhere.date as Record<string, string>).lte = to;
  }

  const [periodEntries, priorEntries] = await Promise.all([
    prisma.journalEntry.findMany({ where: periodWhere, include: { lines: true } }),
    from
      ? prisma.journalEntry.findMany({ where: priorWhere, include: { lines: true } })
      : Promise.resolve([]),
  ]).then(([p, pr]) => [serialize(p), serialize(pr)] as const);

  // Helper: sum net balance for a list of entries filtered by account codes
  const sumNet = (
    entries: typeof periodEntries,
    codes: string[],
    normalDebit: boolean,
  ) => {
    let total = 0;
    for (const je of entries) {
      for (const line of je.lines) {
        if (codes.includes(line.accountCode)) {
          total += normalDebit
            ? (line.debit || 0) - (line.credit || 0)
            : (line.credit || 0) - (line.debit || 0);
        }
      }
    }
    return total;
  };

  const sumByRange = (
    entries: typeof periodEntries,
    minCode: number,
    maxCode: number,
    normalDebit: boolean,
  ) => {
    let total = 0;
    for (const je of entries) {
      for (const line of je.lines) {
        const code = parseInt(line.accountCode, 10);
        if (code >= minCode && code < maxCode) {
          total += normalDebit
            ? (line.debit || 0) - (line.credit || 0)
            : (line.credit || 0) - (line.debit || 0);
        }
      }
    }
    return total;
  };

  const r = (n: number) => Math.round(n * 100) / 100;

  // --- OPERATING ACTIVITIES (Indirect Method) ---
  // Start with Net Income
  const revenue = sumByRange(periodEntries, 4000, 5000, false);
  const expenses = sumByRange(periodEntries, 5000, 10000, true);
  const netIncome = revenue - expenses;

  // Add back non-cash items
  const depreciation = sumNet(periodEntries, ["6300"], true);

  // Working capital changes (increase in asset = cash outflow, increase in liability = cash inflow)
  const arCodes = ["1100", "1110", "1120"];
  const prepaidCodes = ["1200"];
  const apCodes = ["2000", "2010", "2020", "2030", "2100", "2200", "2300", "8000"];

  const arClosing = sumNet(periodEntries, arCodes, true);
  const arOpening = sumNet(priorEntries, arCodes, true);
  const changeAR = arClosing - arOpening; // increase = negative cash impact

  const prepaidClosing = sumNet(periodEntries, prepaidCodes, true);
  const prepaidOpening = sumNet(priorEntries, prepaidCodes, true);
  const changePrepaid = prepaidClosing - prepaidOpening;

  const apClosing = sumNet(periodEntries, apCodes, false);
  const apOpening = sumNet(priorEntries, apCodes, false);
  const changeAP = apClosing - apOpening; // increase = positive cash impact

  const operatingItems = [
    { label: "Net Income", amount: r(netIncome) },
    { label: "Add: Depreciation", amount: r(depreciation) },
    { label: "Change in Accounts Receivable", amount: r(-changeAR) },
    { label: "Change in Prepaid Expenses", amount: r(-changePrepaid) },
    { label: "Change in Accounts Payable & Accruals", amount: r(changeAP) },
  ].filter((i) => i.amount !== 0);

  const totalOperating = operatingItems.reduce((s, i) => s + i.amount, 0);

  // --- INVESTING ACTIVITIES ---
  const fixedAssetCodes = ["1500", "1510"];
  const faMovement = sumNet(periodEntries, fixedAssetCodes, true);

  const investingItems = [
    { label: "Purchase of Fixed Assets", amount: r(-faMovement) },
  ].filter((i) => i.amount !== 0);

  const totalInvesting = investingItems.reduce((s, i) => s + i.amount, 0);

  // --- FINANCING ACTIVITIES ---
  const shareCapMovement = sumNet(periodEntries, ["3000"], false);
  // Retained earnings direct entries (dividends, etc.)
  const reMovement = sumNet(periodEntries, ["3100"], false);

  const financingItems = [
    ...(shareCapMovement !== 0 ? [{ label: "Share Capital Changes", amount: r(shareCapMovement) }] : []),
    ...(reMovement !== 0 ? [{ label: "Dividends / Retained Earnings Adjustments", amount: r(-reMovement) }] : []),
  ];

  const totalFinancing = financingItems.reduce((s, i) => s + i.amount, 0);

  // --- CASH RECONCILIATION ---
  const netChange = r(totalOperating + totalInvesting + totalFinancing);
  const cashCodes = ["1000", "1050"];
  const openingCash = from ? r(sumNet(priorEntries, cashCodes, true)) : 0;
  const closingCash = r(openingCash + netChange);

  return NextResponse.json({
    operating: operatingItems,
    investing: investingItems,
    financing: financingItems,
    totalOperating: r(totalOperating),
    totalInvesting: r(totalInvesting),
    totalFinancing: r(totalFinancing),
    netChange,
    openingCash,
    closingCash,
  });
}
