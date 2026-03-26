import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireRole, isAuthError } from "@/lib/auth";
import { getGL } from "@/lib/gl";

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const { submissionId, clawbackAmount, reason } = body;

  if (!submissionId || !clawbackAmount || !reason) {
    return NextResponse.json(
      { error: "submissionId, clawbackAmount, reason required" },
      { status: 400 }
    );
  }

  const sub = serialize(await prisma.submission.findUnique({ where: { id: submissionId } }));

  if (!sub) {
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }

  if (sub.commissionStatus !== "Confirmed") {
    return NextResponse.json(
      { error: `Cannot clawback: status is ${sub.commissionStatus}, expected Confirmed` },
      { status: 400 }
    );
  }

  const [glCommRevenue, glCommReceivable] = await Promise.all([
    getGL("COMMISSION_REVENUE"),
    getGL("COMMISSION_RECEIVABLE"),
  ]);

  const totalComm = sub.totalCommissionReceivable || 0;
  if (clawbackAmount > totalComm) {
    return NextResponse.json(
      { error: `Clawback amount ${clawbackAmount} exceeds commission ${totalComm}` },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const ratio = clawbackAmount / totalComm;

  interface JELine { accountCode: string; accountName: string; debit: number; credit: number; description?: string }
  const jeLines: JELine[] = [];

  jeLines.push({
    accountCode: glCommRevenue,
    accountName: "Commission Income",
    debit: Math.round(clawbackAmount * 100) / 100,
    credit: 0,
    description: `Clawback: ${sub.submissionId} — ${reason}`,
  });
  jeLines.push({
    accountCode: glCommReceivable,
    accountName: "Commission Receivable",
    debit: 0,
    credit: Math.round(clawbackAmount * 100) / 100,
    description: `Clawback: ${sub.submissionId}`,
  });

  if (sub.journalRef) {
    const origJE = serialize(await prisma.journalEntry.findFirst({
      where: { reference: sub.journalRef },
      include: { lines: true },
    }));

    if (origJE) {
      for (const line of origJE.lines) {
        if (line.accountCode === glCommReceivable ||
            line.accountCode === glCommRevenue) continue;

        const reversedDebit = Math.round(line.credit * ratio * 100) / 100;
        const reversedCredit = Math.round(line.debit * ratio * 100) / 100;

        if (reversedDebit > 0 || reversedCredit > 0) {
          jeLines.push({
            accountCode: line.accountCode,
            accountName: line.accountName,
            debit: reversedDebit,
            credit: reversedCredit,
            description: `Clawback reversal: ${sub.submissionId}`,
          });
        }
      }
    }
  }

  const totalDebit = Math.round(jeLines.reduce((s, l) => s + l.debit, 0) * 100) / 100;
  const totalCredit = Math.round(jeLines.reduce((s, l) => s + l.credit, 0) * 100) / 100;

  const dateStr = now.substring(0, 10).replace(/-/g, "");
  const clawRef = `CLAW-${dateStr}-${sub.submissionId.replace("SUB-", "")}`;

  await prisma.$transaction(async (tx) => {
    await tx.journalEntry.create({
      data: {
        date: now.substring(0, 10),
        reference: clawRef,
        description: `Clawback: ${sub.principalCode} ${sub.submissionId} — ${reason}`,
        totalDebit,
        totalCredit,
        status: "Posted",
        sourceType: "submission",
        sourceId: submissionId,
        lines: { create: jeLines },
      },
    });

    await tx.submission.update({
      where: { id: submissionId },
      data: { commissionStatus: "Reversed" },
    });
  });

  await logAudit("submissions", submissionId, "statusChange",
    { commissionStatus: "Confirmed", totalCommissionReceivable: totalComm },
    { commissionStatus: "Reversed", clawbackAmount, reason }
  );

  return NextResponse.json({
    clawbackAmount,
    journalRef: clawRef,
    message: `Clawback of RM ${clawbackAmount.toFixed(2)} processed`,
  });
}
