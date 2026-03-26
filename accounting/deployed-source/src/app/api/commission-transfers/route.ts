import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { parseBody, createCommissionTransferSchema } from "@/lib/schemas";
import { getGL } from "@/lib/gl";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const transfers = await prisma.commissionTransfer.findMany({
    orderBy: { date: "desc" },
    take: 500,
  });
  return NextResponse.json(serialize(transfers));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const parsed = parseBody(createCommissionTransferSchema, body);
  if (!parsed.success) return parsed.response;
  const { principalId, amount, commissionStatementRef, date, notes } = parsed.data;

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
  const [glMBBOperations, glRHBClientTrust] = await Promise.all([
    getGL("MBB_OPERATIONS"),
    getGL("RHB_CLIENT_TRUST"),
  ]);

  const result = await prisma.$transaction(async (tx) => {
    const dateStr = date.replace(/-/g, "");
    const countExisting = await tx.commissionTransfer.count({ where: { date } });
    const seq = countExisting + 1;
    const reference = `XFER-${dateStr}-${String(seq).padStart(3, "0")}`;

    const transfer = await tx.commissionTransfer.create({
      data: {
        reference,
        principalCode: principalId,
        amount: Math.round(amount * 100) / 100,
        commissionStatementRef: commissionStatementRef || "",
        date,
        notes: notes || "",
      },
    });

    const jeRefStr = `XFER-JE-${dateStr}-${String(seq).padStart(3, "0")}`;
    const je = await tx.journalEntry.create({
      data: {
        date,
        reference: jeRefStr,
        description: `Commission transfer from trust to operating — ${principalId} ${commissionStatementRef || ""}`.trim(),
        totalDebit: amount,
        totalCredit: amount,
        status: "Posted",
        sourceType: "commission_transfer",
        sourceId: transfer.id,
        lines: {
          create: [
            { accountCode: glMBBOperations, accountName: "Cash at Bank - MBB Operations", debit: amount, credit: 0 },
            { accountCode: glRHBClientTrust, accountName: "Cash at Bank - RHB Client Trust", debit: 0, credit: amount },
          ],
        },
      },
    });

    return { transfer, je };
  });

  await logAudit("commission_transfers", result.transfer.id, "create", undefined, result.transfer as unknown as Record<string, unknown>, auth.uid, auth.email);
  await logAudit("journals", result.je.id, "create", undefined, { reference: result.je.reference, sourceType: "commission_transfer", sourceId: result.transfer.id } as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json(serialize(result.transfer), { status: 201 });
}
