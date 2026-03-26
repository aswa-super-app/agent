import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { getGL } from "@/lib/gl";
import type { Prisma } from "@prisma/client";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(req.url);
  const adviser = searchParams.get("adviser");
  const dateFrom = searchParams.get("dateFrom");
  const dateTo = searchParams.get("dateTo");

  const where: Record<string, unknown> = {};
  if (adviser) where.adviserName = adviser;
  if (dateFrom || dateTo) {
    where.date = {};
    if (dateFrom) (where.date as Record<string, string>).gte = dateFrom;
    if (dateTo) (where.date as Record<string, string>).lte = dateTo;
  }

  const results = await prisma.adviserPayment.findMany({
    where: where as any,
    orderBy: { date: "desc" },
    include: { items: true },
  });

  return NextResponse.json(serialize(results));
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await req.json();
  const {
    adviserName,
    adviserRole,
    date,
    bankCode = "MBB",
    method = "BankTransfer",
    items = [],
    notes,
  } = body;

  if (!adviserName || !date || !items.length) {
    return NextResponse.json(
      { error: "adviserName, date, and items required" },
      { status: 400 }
    );
  }

  const totalAmount = Math.round(items.reduce((s: number, i: { commissionAmount: number }) => s + (i.commissionAmount || 0), 0) * 100) / 100;
  if (totalAmount <= 0) {
    return NextResponse.json({ error: "Total amount must be positive" }, { status: 400 });
  }

  // Period check
  const periodId = date.substring(0, 7);
  const period = await prisma.accountingPeriod.findUnique({ where: { id: periodId } });
  if (period) {
    if (period.status === "Closed" || period.status === "Locked") {
      return NextResponse.json(
        { error: `Cannot post to ${period.status.toLowerCase()} period ${periodId}` },
        { status: 400 }
      );
    }
  }

  // Resolve GL codes before entering transaction
  const [glCommPayableFAR, glCommPayableAA, glRHBClientTrust, glMBBOperations] = await Promise.all([
    getGL("COMMISSION_PAYABLE_FAR"),
    getGL("COMMISSION_PAYABLE_AA"),
    getGL("RHB_CLIENT_TRUST"),
    getGL("MBB_OPERATIONS"),
  ]);

  const now = new Date();
  const yyyymmdd = now.toISOString().split("T")[0].replace(/-/g, "");
  const countExisting = await prisma.adviserPayment.count({
    where: { date: { gte: date.substring(0, 10), lte: date.substring(0, 10) + "T23:59:59" } },
  });
  const seq = String(countExisting + 1).padStart(3, "0");
  const reference = `AP-${yyyymmdd}-${seq}`;

  const role = adviserRole || "AA";
  const payableGL = role === "FAR" ? glCommPayableFAR : glCommPayableAA;
  const payableGLName = role === "FAR" ? "Commission Payable - FAR" : "Commission Payable - AA";

  const cashGL = bankCode === "RHB" ? glRHBClientTrust : glMBBOperations;
  const cashGLName = bankCode === "RHB" ? "RHB Client Trust" : "MBB Operations";

  const jeRef = `${reference}-JE`;

  const [payment, je] = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const pay = await tx.adviserPayment.create({
      data: {
        reference,
        adviserName,
        adviserRole: role,
        date,
        bankCode,
        method,
        totalAmount,
        status: "Completed",
        notes: notes || "",
        items: {
          create: items.map((i: { submissionId?: string; principalId?: string; commissionAmount: number; submissionDate?: string }) => ({
            submissionId: i.submissionId || "",
            submissionDate: i.submissionDate || date,
            principalCode: i.principalId || "",
            commissionAmount: i.commissionAmount,
          })),
        },
      },
      include: { items: true },
    });

    const createdJE = await tx.journalEntry.create({
      data: {
        date,
        reference: jeRef,
        description: `Adviser payment to ${adviserName} (${role}) - ${reference}`,
        totalDebit: totalAmount,
        totalCredit: totalAmount,
        status: "Posted",
        sourceType: "adviser_payment",
        sourceId: pay.id,
        lines: {
          create: [
            { accountCode: payableGL, accountName: payableGLName, debit: totalAmount, credit: 0, description: `Settle ${role} commission` },
            { accountCode: cashGL, accountName: cashGLName, debit: 0, credit: totalAmount, description: `Payment via ${method}` },
          ],
        },
      },
    });

    return [pay, createdJE];
  });

  await logAudit("adviser_payments", payment.id, "create", undefined, payment as unknown as Record<string, unknown>);
  await logAudit("journals", je.id, "create", undefined, { reference: je.reference, sourceType: "adviser_payment", sourceId: payment.id } as Record<string, unknown>);

  return NextResponse.json(serialize({ ...payment, journalRef: jeRef }));
}
