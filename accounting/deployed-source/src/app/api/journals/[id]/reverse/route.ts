import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireRole, isAuthError } from "@/lib/auth";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const { id } = await params;
  const body = await request.json();
  const reason = body.reason || "";
  const now = new Date().toISOString();

  const je = await prisma.journalEntry.findUnique({ where: { id }, include: { lines: true } });

  if (!je) {
    return NextResponse.json({ error: "Journal entry not found" }, { status: 404 });
  }

  if (je.status === "Reversed") {
    return NextResponse.json({ error: "Journal entry already reversed" }, { status: 400 });
  }

  // Period close enforcement — check TODAY's period (reversal posts to today)
  const todayPeriodId = now.substring(0, 7);
  const period = await prisma.accountingPeriod.findUnique({ where: { id: todayPeriodId } });
  if (period && (period.status === "Closed" || period.status === "Locked")) {
    return NextResponse.json(
      { error: `Cannot post to ${period.status.toLowerCase()} period ${todayPeriodId}` },
      { status: 400 }
    );
  }

  const revReference = `REV-${je.reference}`;

  // Create reversing JE + mark original as reversed
  const newJE = await prisma.$transaction(async (tx) => {
    const created = await tx.journalEntry.create({
      data: {
        date: now.substring(0, 10),
        reference: revReference,
        description: `Reversal of ${je.reference}${reason ? ` — ${reason}` : ""}`,
        totalDebit: je.totalCredit,
        totalCredit: je.totalDebit,
        status: "Posted",
        reversalOf: je.reference,
        sourceType: "journal",
        sourceId: id,
        lines: {
          create: je.lines.map((l) => ({
            accountCode: l.accountCode,
            accountName: l.accountName,
            debit: l.credit,
            credit: l.debit,
            description: l.description,
          })),
        },
      },
      include: { lines: true },
    });

    await tx.journalEntry.update({
      where: { id },
      data: { status: "Reversed", reversedByRef: revReference },
    });

    return created;
  });

  await logAudit("journals", id, "statusChange",
    { status: je.status },
    { status: "Reversed", reversedByRef: revReference }
  );
  await logAudit("journals", newJE.id, "create", undefined, { reference: revReference, sourceType: "journal", sourceId: id } as Record<string, unknown>);

  return NextResponse.json({
    reversedJournalId: id,
    newJournalId: newJE.id,
    reference: revReference,
  }, { status: 201 });
}
