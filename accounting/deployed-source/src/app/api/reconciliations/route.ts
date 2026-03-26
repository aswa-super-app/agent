import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import type { SavedReconciliation, BankCode } from "@/lib/types";
import type { Prisma } from "@prisma/client";

// GET /api/reconciliations — list saved reconciliations
// Query params: ?bank=MBB|RHB, ?year=2025
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(req.url);
  const bank = searchParams.get("bank") as BankCode | null;
  const year = searchParams.get("year");

  const where: Prisma.ReconciliationWhereInput = {};
  if (bank) where.bankCode = bank;
  if (year) where.periodYear = Number(year);

  const results = await prisma.reconciliation.findMany({
    where,
    orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
  });
  return NextResponse.json(serialize(results));
}

// POST /api/reconciliations — save/snapshot a reconciliation
export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await req.json();
  const {
    bankCode,
    periodYear,
    periodMonth,
    glBalance,
    bankBalance,
    adjustedGLBalance,
    adjustedBankBalance,
    difference,
    outstandingDeposits,
    outstandingWithdrawals,
    bankOnlyItems,
    glEntryCount,
    bankLineCount,
    matchedCount,
  } = body as SavedReconciliation;

  if (!bankCode || !periodYear || !periodMonth) {
    return NextResponse.json({ error: "bankCode, periodYear, periodMonth required" }, { status: 400 });
  }

  const reconId = `${bankCode}-${periodYear}-${String(periodMonth).padStart(2, "0")}`;

  const existing = await prisma.reconciliation.findUnique({ where: { id: reconId } });
  if (existing?.status === "Approved") {
    return NextResponse.json(
      { error: "Cannot overwrite an Approved reconciliation" },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const data = {
    bankCode,
    periodYear,
    periodMonth,
    glBalance: glBalance || 0,
    bankBalance: bankBalance || 0,
    adjustedGLBalance: adjustedGLBalance || 0,
    adjustedBankBalance: adjustedBankBalance || 0,
    difference: difference || 0,
    outstandingDeposits: outstandingDeposits || [],
    outstandingWithdrawals: outstandingWithdrawals || [],
    bankOnlyItems: bankOnlyItems || [],
    glEntryCount: glEntryCount || 0,
    bankLineCount: bankLineCount || 0,
    matchedCount: matchedCount || 0,
    status: "Draft",
    preparedBy: "system",
    preparedAt: now,
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const record = await prisma.reconciliation.upsert({
    where: { id: reconId },
    update: data as any,
    create: { id: reconId, ...data } as any,
  });

  await logAudit("reconciliations", reconId, "create", undefined, data as unknown as Record<string, unknown>);

  return NextResponse.json(serialize(record));
}

// PATCH /api/reconciliations — approve a reconciliation
// Body: { id: "MBB-2025-03" }
export async function PATCH(req: NextRequest) {
  const auth = await requireRole(req, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await req.json();
  const { id } = body as { id: string };

  if (!id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }

  const now = new Date().toISOString();

  try {
    await prisma.$transaction(async (tx) => {
      const recon = await tx.reconciliation.findUnique({ where: { id } });
      if (!recon) throw new Error("NOT_FOUND");
      if (recon.status === "Approved") throw new Error("ALREADY_APPROVED");

      await tx.reconciliation.update({
        where: { id },
        data: {
          status: "Approved",
          approvedBy: auth.email || "system",
          approvedAt: now,
        },
      });

      // Update the corresponding period's reconciled flag
      const periodId = `${recon.periodYear}-${String(recon.periodMonth).padStart(2, "0")}`;
      const period = await tx.accountingPeriod.findUnique({ where: { id: periodId } });
      if (period) {
        const field = recon.bankCode === "MBB" ? "mbbReconciled" : "rhbReconciled";
        await tx.accountingPeriod.update({
          where: { id: periodId },
          data: { [field]: true },
        });
      }
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Transaction failed";
    if (msg === "NOT_FOUND") return NextResponse.json({ error: "Reconciliation not found" }, { status: 404 });
    if (msg === "ALREADY_APPROVED") return NextResponse.json({ error: "Already approved" }, { status: 400 });
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  await logAudit("reconciliations", id, "statusChange",
    { status: "Draft" },
    { status: "Approved", approvedBy: auth.email || "system", approvedAt: now },
    auth.uid, auth.email
  );

  return NextResponse.json({ id, status: "Approved", approvedAt: now });
}
