import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";
import { getGL } from "@/lib/gl";

// GET /api/dashboard/alerts — aggregate operational alerts
export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ["admin", "accountant", "clerk"]);
  if (isAuthError(auth)) return auth;

  // Resolve GL codes for cash position query
  const [glMBBOperations, glRHBClientTrust] = await Promise.all([
    getGL("MBB_OPERATIONS"),
    getGL("RHB_CLIENT_TRUST"),
  ]);

  const today = new Date().toISOString().split("T")[0];
  const currentYear = new Date().getFullYear();
  // 7 days from now
  const in7Days = new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0];
  // 30 days from now
  const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];

  const [
    overdueInvoices,
    approachingDueInvoices,
    draftJournals,
    pendingApprovalJournals,
    openPeriods,
    unreconciledPeriods,
    pendingRemittances,
    bscApproachingRelease,
    cashLines,
  ] = await Promise.all([
    // Overdue invoices (Outstanding or Partial where dueDate < today)
    prisma.invoice.count({
      where: {
        status: { in: ["Outstanding", "Partial"] },
        dueDate: { lt: today },
      },
    }),
    // Invoices approaching due date (due within 7 days, not yet overdue)
    prisma.invoice.count({
      where: {
        status: { in: ["Outstanding", "Partial"] },
        dueDate: { gte: today, lte: in7Days },
      },
    }),
    // Draft journals not yet posted
    prisma.journalEntry.count({
      where: { status: "Draft" },
    }),
    // Journals pending approval
    prisma.journalEntry.count({
      where: { status: "PendingApproval" },
    }),
    // Open periods for current year
    prisma.accountingPeriod.count({
      where: { year: currentYear, status: "Open" },
    }),
    // Periods needing reconciliation (open but not fully reconciled)
    prisma.accountingPeriod.count({
      where: {
        status: "Open",
        OR: [{ mbbReconciled: false }, { rhbReconciled: false }],
      },
    }),
    // Pending remittances
    prisma.remittance.count({
      where: { status: "Prepared" },
    }),
    // BSC holdbacks approaching release within 30 days
    prisma.bSCHoldback.count({
      where: {
        status: "Held",
        expectedReleaseDate: { lte: in30Days },
      },
    }),
    // Cash position: sum journal lines for MBB (1000) and RHB (1050)
    prisma.journalLine.findMany({
      where: {
        accountCode: { in: [glMBBOperations, glRHBClientTrust] },
        journal: { status: "Posted" },
      },
      select: { accountCode: true, debit: true, credit: true },
    }).then(serialize),
  ]);

  const alerts: { label: string; count: number; severity: "red" | "amber" | "blue"; href: string }[] = [];

  if (overdueInvoices > 0) {
    alerts.push({ label: "Overdue Invoices", count: overdueInvoices, severity: "red", href: "/dashboard/invoices?status=Overdue" });
  }
  if (approachingDueInvoices > 0) {
    alerts.push({ label: "Invoices Due Within 7 Days", count: approachingDueInvoices, severity: "amber", href: "/dashboard/invoices" });
  }
  if (pendingApprovalJournals > 0) {
    alerts.push({ label: "Journals Pending Approval", count: pendingApprovalJournals, severity: "amber", href: "/dashboard/journals?status=Pending+Approval" });
  }
  if (draftJournals > 0) {
    alerts.push({ label: "Draft Journals", count: draftJournals, severity: "blue", href: "/dashboard/journals" });
  }
  if (unreconciledPeriods > 0) {
    alerts.push({ label: "Unreconciled Periods", count: unreconciledPeriods, severity: "amber", href: "/dashboard/periods" });
  }
  if (pendingRemittances > 0) {
    alerts.push({ label: "Pending Remittances", count: pendingRemittances, severity: "blue", href: "/dashboard/remittances" });
  }
  if (bscApproachingRelease > 0) {
    alerts.push({ label: "BSC Holdbacks Approaching Release", count: bscApproachingRelease, severity: "amber", href: "/dashboard/bsc-holdbacks" });
  }
  if (openPeriods > 0) {
    alerts.push({ label: "Open Periods (FY" + currentYear + ")", count: openPeriods, severity: "blue", href: "/dashboard/periods" });
  }

  // Compute cash position from journal lines
  let mbbBalance = 0;
  let rhbBalance = 0;
  for (const line of cashLines) {
    const net = line.debit - line.credit;
    if (line.accountCode === glMBBOperations) mbbBalance += net;
    else if (line.accountCode === glRHBClientTrust) rhbBalance += net;
  }
  mbbBalance = Math.round(mbbBalance * 100) / 100;
  rhbBalance = Math.round(rhbBalance * 100) / 100;

  const LOW_CASH_THRESHOLD = 10_000;
  if (mbbBalance < LOW_CASH_THRESHOLD) {
    alerts.push({ label: `Low Operating Cash (MBB): RM ${mbbBalance.toLocaleString()}`, count: 1, severity: "red", href: "/dashboard/reports/cash-flow" });
  }
  if (rhbBalance < LOW_CASH_THRESHOLD) {
    alerts.push({ label: `Low Trust Cash (RHB): RM ${rhbBalance.toLocaleString()}`, count: 1, severity: "red", href: "/dashboard/reports/trust-fund" });
  }

  return NextResponse.json({
    alerts,
    cashPosition: {
      mbbOperations: mbbBalance,
      rhbClientTrust: rhbBalance,
      total: Math.round((mbbBalance + rhbBalance) * 100) / 100,
    },
  });
}
