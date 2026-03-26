import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";

interface TemplateLine {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  description?: string;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const { id } = await params;
  const body = await request.json();
  const date = body.date || new Date().toISOString().substring(0, 10);
  const description = body.description;

  const template = await prisma.journalTemplate.findUnique({ where: { id } });
  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }
  if (!template.isActive) {
    return NextResponse.json({ error: "Template is inactive" }, { status: 400 });
  }

  const lines = template.lines as unknown as TemplateLine[];
  if (!lines?.length) {
    return NextResponse.json({ error: "Template has no lines" }, { status: 400 });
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

  const totalDebit = Math.round(lines.reduce((s, l) => s + (l.debit || 0), 0) * 100) / 100;
  const totalCredit = Math.round(lines.reduce((s, l) => s + (l.credit || 0), 0) * 100) / 100;

  if (Math.abs(totalDebit - totalCredit) > 0.01) {
    return NextResponse.json({ error: "Template lines do not balance" }, { status: 400 });
  }

  const dateStr = date.replace(/-/g, "");
  const countExisting = await prisma.journalEntry.count({
    where: { sourceType: "template", date },
  });
  const seq = countExisting + 1;
  const jeRef = `TMPL-${dateStr}-${String(seq).padStart(3, "0")}`;

  const je = await prisma.journalEntry.create({
    data: {
      date,
      reference: jeRef,
      description: description || `Template: ${template.name}`,
      totalDebit,
      totalCredit,
      status: "Posted",
      sourceType: "template",
      sourceId: id,
      lines: {
        create: lines.map((l) => ({
          accountCode: l.accountCode,
          accountName: l.accountName,
          debit: l.debit || 0,
          credit: l.credit || 0,
          description: l.description || "",
        })),
      },
    },
    include: { lines: true },
  });

  // Update template lastUsed timestamp
  await prisma.journalTemplate.update({
    where: { id },
    data: { updatedAt: new Date() },
  });

  await logAudit("journals", je.id, "create", undefined,
    { reference: je.reference, sourceType: "template", sourceId: id, templateName: template.name } as Record<string, unknown>,
    auth.uid, auth.email
  );

  return NextResponse.json(serialize({ journalEntry: je, templateName: template.name }), { status: 201 });
}
