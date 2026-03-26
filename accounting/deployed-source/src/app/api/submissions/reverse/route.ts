import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireRole, isAuthError } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const { submissionIds, reason } = body;

  if (!submissionIds || !Array.isArray(submissionIds) || submissionIds.length === 0) {
    return NextResponse.json({ error: "submissionIds array required" }, { status: 400 });
  }

  let reversed = 0;
  let failed = 0;
  const errors: string[] = [];
  const now = new Date().toISOString();

  // Period close enforcement
  const periodId = now.substring(0, 7);
  const period = await prisma.accountingPeriod.findUnique({ where: { id: periodId } });
  if (period && (period.status === "Closed" || period.status === "Locked")) {
    return NextResponse.json(
      { error: `Cannot post to ${period.status.toLowerCase()} period ${periodId}` },
      { status: 400 }
    );
  }

  for (const id of submissionIds) {
    const sub = await prisma.submission.findUnique({ where: { id } });

    if (!sub) {
      failed++;
      errors.push(`${id}: not found`);
      continue;
    }

    if (sub.commissionStatus === "Reversed") {
      failed++;
      errors.push(`${id}: already reversed`);
      continue;
    }

    // Generate reversing JE from the original
    if (sub.journalRef) {
      const origJE = await prisma.journalEntry.findFirst({
        where: { reference: sub.journalRef },
        include: { lines: true },
      });

      if (origJE) {
        const reversedLines = origJE.lines.map((l) => ({
          accountCode: l.accountCode,
          accountName: l.accountName,
          debit: l.credit,
          credit: l.debit,
          description: l.description || undefined,
        }));

        const revRef = `REV-${sub.journalRef}`;
        await prisma.journalEntry.create({
          data: {
            date: now.substring(0, 10),
            reference: revRef,
            description: `Reversal: ${origJE.description}${reason ? ` — ${reason}` : ""}`,
            totalDebit: origJE.totalCredit,
            totalCredit: origJE.totalDebit,
            status: "Posted",
            reversalOf: sub.journalRef,
            sourceType: "submission",
            sourceId: id,
            lines: { create: reversedLines },
          },
        });

        await prisma.journalEntry.update({
          where: { id: origJE.id },
          data: { status: "Reversed", reversedByRef: revRef },
        });
      }
    }

    await prisma.submission.update({
      where: { id },
      data: { commissionStatus: "Reversed" },
    });

    await logAudit("submissions", id, "statusChange",
      { commissionStatus: sub.commissionStatus },
      { commissionStatus: "Reversed", reason: reason || "" }
    );
    reversed++;
  }

  return NextResponse.json({ reversed, failed, errors });
}
