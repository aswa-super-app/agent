import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { getGL } from "@/lib/gl";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const { id } = await params;
  const body = await request.json();
  const { amount, date, bankCode = "MBB", method = "BankTransfer", notes = "" } = body;

  if (!amount || amount <= 0 || !date) {
    return NextResponse.json({ error: "amount (>0) and date are required" }, { status: 400 });
  }
  if (!["MBB", "RHB"].includes(bankCode)) {
    return NextResponse.json({ error: "bankCode must be MBB or RHB" }, { status: 400 });
  }

  const bill = serialize(await prisma.bill.findUnique({ where: { id } }));
  if (!bill) {
    return NextResponse.json({ error: "Bill not found" }, { status: 404 });
  }
  if (bill.status === "Paid") {
    return NextResponse.json({ error: "Bill is already fully paid" }, { status: 400 });
  }

  const outstanding = Math.round((bill.total - bill.amountPaid) * 100) / 100;
  const payAmount = Math.round(Math.min(amount, outstanding) * 100) / 100;
  if (payAmount <= 0) {
    return NextResponse.json({ error: "No outstanding balance to pay" }, { status: 400 });
  }

  // Period close enforcement
  const periodId = date.substring(0, 7);
  const period = await prisma.accountingPeriod.findUnique({ where: { id: periodId } });
  if (period && (period.status === "Closed" || period.status === "Locked")) {
    return NextResponse.json(
      { error: `Cannot post to ${period.status.toLowerCase()} period ${periodId}` },
      { status: 400 }
    );
  }

  // Resolve GL codes before entering transaction
  const [glRHBClientTrust, glMBBOperations, glAP] = await Promise.all([
    getGL("RHB_CLIENT_TRUST"),
    getGL("MBB_OPERATIONS"),
    getGL("ACCOUNTS_PAYABLE"),
  ]);

  const newAmountPaid = Math.round((bill.amountPaid + payAmount) * 100) / 100;
  const newStatus = newAmountPaid >= bill.total ? "Paid" : "Partial";
  const cashGL = bankCode === "RHB" ? glRHBClientTrust : glMBBOperations;
  const cashName = bankCode === "RHB" ? "Cash at Bank - RHB Client Trust" : "Cash at Bank - MBB Operations";

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.bill.update({
      where: { id },
      data: {
        amountPaid: newAmountPaid,
        status: newStatus,
        version: bill.version + 1,
      },
    });

    const dateStr = date.replace(/-/g, "");
    const countExisting = await tx.journalEntry.count({
      where: { sourceType: "bill_payment", date },
    });
    const seq = countExisting + 1;
    const jeRef = `BILLPAY-${dateStr}-${String(seq).padStart(3, "0")}`;

    const je = await tx.journalEntry.create({
      data: {
        date,
        reference: jeRef,
        description: `Payment for ${bill.billNumber} — ${bill.vendor}${method ? ` (${method})` : ""}${notes ? ` — ${notes}` : ""}`,
        totalDebit: payAmount,
        totalCredit: payAmount,
        status: "Posted",
        sourceType: "bill_payment",
        sourceId: id,
        lines: {
          create: [
            { accountCode: glAP, accountName: "Accounts Payable", debit: payAmount, credit: 0 },
            { accountCode: cashGL, accountName: cashName, debit: 0, credit: payAmount },
          ],
        },
      },
    });

    return { bill: updated, je };
  });

  await logAudit("bills", id, "statusChange",
    { status: bill.status, amountPaid: bill.amountPaid },
    { status: newStatus, amountPaid: newAmountPaid, paymentAmount: payAmount },
    auth.uid, auth.email
  );
  await logAudit("journals", result.je.id, "create", undefined,
    { reference: result.je.reference, sourceType: "bill_payment", sourceId: id } as Record<string, unknown>,
    auth.uid, auth.email
  );

  return NextResponse.json({
    id,
    billNumber: bill.billNumber,
    paymentAmount: payAmount,
    newAmountPaid,
    status: newStatus,
    journalRef: result.je.reference,
  });
}
