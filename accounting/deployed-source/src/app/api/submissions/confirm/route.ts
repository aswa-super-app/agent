import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const { submissionIds } = body;

  if (!submissionIds || !Array.isArray(submissionIds) || submissionIds.length === 0) {
    return NextResponse.json({ error: "submissionIds array required" }, { status: 400 });
  }

  let confirmed = 0;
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

    if (sub.commissionStatus !== "Accrued") {
      failed++;
      errors.push(`${id}: status is ${sub.commissionStatus}, expected Accrued`);
      continue;
    }

    await prisma.submission.update({
      where: { id },
      data: { commissionStatus: "Confirmed", confirmedDate: now },
    });

    // Post the Draft JE to Posted
    if (sub.journalRef) {
      const je = await prisma.journalEntry.findFirst({
        where: { reference: sub.journalRef },
      });

      if (je) {
        await prisma.journalEntry.update({
          where: { id: je.id },
          data: { status: "Posted" },
        });
        await logAudit("journals", je.id, "statusChange",
          { status: "Draft" },
          { status: "Posted" }
        );
      }
    }

    await logAudit("submissions", id, "statusChange",
      { commissionStatus: "Accrued" },
      { commissionStatus: "Confirmed", confirmedDate: now }
    );
    confirmed++;
  }

  return NextResponse.json({ confirmed, failed, errors });
}
