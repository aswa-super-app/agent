import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { parseBody, createRemittanceSchema } from "@/lib/schemas";
import { getGL } from "@/lib/gl";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const principal = searchParams.get("principal");
  const status = searchParams.get("status");

  const where: Record<string, unknown> = {};
  if (principal) where.principalCode = principal;
  if (status) where.status = status;

  const remittances = await prisma.remittance.findMany({
    where: where as any,
    orderBy: { date: "desc" },
    take: 500,
    include: { items: true },
  });
  return NextResponse.json(serialize(remittances));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const parsed = parseBody(createRemittanceSchema, body);
  if (!parsed.success) return parsed.response;
  const { principalId, date, items, paymentReference, notes } = parsed.data;

  const [glClientTrustCreditors, glRHBClientTrust] = await Promise.all([
    getGL("CLIENT_TRUST_CREDITORS"),
    getGL("RHB_CLIENT_TRUST"),
  ]);

  // Period close enforcement
  const periodId = date.substring(0, 7);
  const period = await prisma.accountingPeriod.findUnique({ where: { id: periodId } });
  if (period && (period.status === "Closed" || period.status === "Locked")) {
    return NextResponse.json(
      { error: `Cannot post to ${period.status.toLowerCase()} period ${periodId}` },
      { status: 400 }
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    let totalGross = 0;
    let totalCommissionOffset = 0;
    let totalStampDuty = 0;

    const computedItems = items.map((item) => {
      const netAmount = Math.round((item.grossPremium - item.commissionOffset + (item.stampDuty || 0)) * 100) / 100;
      totalGross += item.grossPremium;
      totalCommissionOffset += item.commissionOffset;
      totalStampDuty += item.stampDuty || 0;
      return { ...item, netAmount };
    });

    const totalNet = Math.round((totalGross - totalCommissionOffset + totalStampDuty) * 100) / 100;

    const dateStr = date.replace(/-/g, "");
    const countExisting = await tx.remittance.count({ where: { date } });
    const seq = countExisting + 1;
    const remittanceNumber = `REM-${dateStr}-${String(seq).padStart(3, "0")}`;

    const remittance = await tx.remittance.create({
      data: {
        remittanceNumber,
        principalCode: principalId,
        date,
        bankCode: "RHB",
        totalGross: Math.round(totalGross * 100) / 100,
        totalCommissionOffset: Math.round(totalCommissionOffset * 100) / 100,
        totalStampDuty: Math.round(totalStampDuty * 100) / 100,
        totalNet,
        status: "Prepared",
        paymentReference: paymentReference || "",
        notes: notes || "",
        items: {
          create: computedItems.map((i) => ({
            debitNoteId: i.debitNoteId,
            policyNumber: i.policyNumber || "",
            client: i.client || "",
            grossPremium: i.grossPremium,
            commissionOffset: i.commissionOffset,
            stampDuty: i.stampDuty || 0,
            netAmount: i.netAmount,
          })),
        },
      },
      include: { items: true },
    });

    // Update each debit note's remittance status
    for (const item of computedItems) {
      const dn = await tx.invoice.findUnique({ where: { id: item.debitNoteId } });
      if (dn) {
        await tx.invoice.update({
          where: { id: item.debitNoteId },
          data: { remittanceStatus: "Remitted", remittedDate: date, remittedAmount: item.netAmount, version: dn.version + 1 },
        });
      }
    }

    // Auto-journal
    const jeRefStr = `REM-JE-${dateStr}-${String(seq).padStart(3, "0")}`;
    const je = await tx.journalEntry.create({
      data: {
        date,
        reference: jeRefStr,
        description: `Remittance ${remittanceNumber} to ${principalId} (${computedItems.length} policies)`,
        totalDebit: totalNet,
        totalCredit: totalNet,
        status: "Posted",
        sourceType: "remittance",
        sourceId: remittance.id,
        lines: {
          create: [
            { accountCode: glClientTrustCreditors, accountName: "Client Trust Creditors", debit: totalNet, credit: 0 },
            { accountCode: glRHBClientTrust, accountName: "Cash at Bank - RHB Client Trust", debit: 0, credit: totalNet },
          ],
        },
      },
    });

    return { remittance, je };
  });

  await logAudit("remittances", result.remittance.id, "create", undefined, result.remittance as unknown as Record<string, unknown>, auth.uid, auth.email);
  await logAudit("journals", result.je.id, "create", undefined, { reference: result.je.reference, sourceType: "remittance", sourceId: result.remittance.id } as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json(serialize(result.remittance), { status: 201 });
}

// PATCH /api/remittances — update remittance status transitions
// Body: { id, action: "send"|"acknowledge", paymentReference?, notes? }
export async function PATCH(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const { id, action, paymentReference, notes } = body;

  if (!id || !action) {
    return NextResponse.json({ error: "id and action are required" }, { status: 400 });
  }

  const validActions = ["send", "acknowledge"];
  if (!validActions.includes(action)) {
    return NextResponse.json({ error: `action must be one of: ${validActions.join(", ")}` }, { status: 400 });
  }

  const remittance = await prisma.remittance.findUnique({ where: { id } });
  if (!remittance) {
    return NextResponse.json({ error: "Remittance not found" }, { status: 404 });
  }

  // Validate state transition
  const transitions: Record<string, { from: string; to: string }> = {
    send: { from: "Prepared", to: "Sent" },
    acknowledge: { from: "Sent", to: "Acknowledged" },
  };

  const transition = transitions[action];
  if (remittance.status !== transition.from) {
    return NextResponse.json(
      { error: `Cannot ${action}: remittance status is ${remittance.status}, expected ${transition.from}` },
      { status: 400 }
    );
  }

  const updateData: Record<string, unknown> = { status: transition.to };
  if (action === "send" && paymentReference) {
    updateData.paymentReference = paymentReference;
  }
  if (notes) {
    updateData.notes = `${remittance.notes || ""}${remittance.notes ? " | " : ""}${notes}`;
  }

  const updated = await prisma.remittance.update({
    where: { id },
    data: updateData as any,
  });

  await logAudit("remittances", id, "statusChange",
    { status: remittance.status },
    { status: transition.to, action },
    auth.uid, auth.email
  );

  return NextResponse.json(serialize(updated));
}
