import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { parseBody, createJournalSchema } from "@/lib/schemas";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const entries = await prisma.journalEntry.findMany({
    orderBy: { date: "desc" },
    include: { lines: true },
  });
  return NextResponse.json(serialize(entries));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const parsed = parseBody(createJournalSchema, body);
  if (!parsed.success) return parsed.response;
  const { date, description, lines, status, isAutoReversing } = parsed.data;

  const totalDebit = lines.reduce((s, l) => s + l.debit, 0);
  const totalCredit = lines.reduce((s, l) => s + l.credit, 0);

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
    const dateStr = date.replace(/-/g, "");
    const countExisting = await tx.journalEntry.count({ where: { date } });
    const seq = countExisting + 1;
    const reference = `JE-${dateStr}-${String(seq).padStart(3, "0")}`;

    return tx.journalEntry.create({
      data: {
        date,
        reference,
        description,
        totalDebit: Math.round(totalDebit * 100) / 100,
        totalCredit: Math.round(totalCredit * 100) / 100,
        status: status === "Posted" ? "Posted" : status === "PendingApproval" ? "PendingApproval" : "Draft",
        isAutoReversing,
        sourceType: "manual",
        createdBy: auth.uid,
        lines: {
          create: lines.map((l) => ({
            accountCode: l.accountCode,
            accountName: l.accountName,
            debit: l.debit,
            credit: l.credit,
            description: l.description || undefined,
          })),
        },
      },
      include: { lines: true },
    });
  });

  await logAudit("journals", result.id, "create", undefined, result as unknown as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json(serialize(result), { status: 201 });
}
