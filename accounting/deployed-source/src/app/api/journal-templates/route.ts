import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import type { JournalTemplate } from "@/lib/types";

// GET /api/journal-templates — list all templates
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const templates = await prisma.journalTemplate.findMany({
    orderBy: { name: "asc" },
  });
  return NextResponse.json(serialize(templates));
}

// POST /api/journal-templates — create a template
export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await req.json();
  const { name, description, lines, frequency = "Manual", isActive = true } = body as JournalTemplate;

  if (!name || !lines?.length) {
    return NextResponse.json({ error: "name and lines required" }, { status: 400 });
  }

  // Validate lines balance
  const totalDebit = lines.reduce((s: number, l: { debit?: number }) => s + (l.debit || 0), 0);
  const totalCredit = lines.reduce((s: number, l: { credit?: number }) => s + (l.credit || 0), 0);
  if (Math.abs(totalDebit - totalCredit) > 0.01) {
    return NextResponse.json({ error: "Template lines must balance" }, { status: 400 });
  }

  const template = await prisma.journalTemplate.create({
    data: {
      name,
      description: description || "",
      lines: lines as unknown as import("@prisma/client").Prisma.InputJsonValue,
      frequency,
      isActive,
    },
  });

  await logAudit("journalTemplates", template.id, "create", undefined, template as unknown as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json(serialize(template));
}

// PATCH /api/journal-templates — update a template
// Body: { id, ...fields }
export async function PATCH(req: NextRequest) {
  const auth = await requireRole(req, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await req.json();
  const { id, ...updates } = body;

  if (!id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }

  // If lines provided, validate balance
  if (updates.lines?.length) {
    const totalDebit = updates.lines.reduce((s: number, l: { debit?: number }) => s + (l.debit || 0), 0);
    const totalCredit = updates.lines.reduce((s: number, l: { credit?: number }) => s + (l.credit || 0), 0);
    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      return NextResponse.json({ error: "Template lines must balance" }, { status: 400 });
    }
  }

  const existing = await prisma.journalTemplate.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }

  const safeUpdates: Record<string, unknown> = {};
  if (updates.name !== undefined) safeUpdates.name = updates.name;
  if (updates.description !== undefined) safeUpdates.description = updates.description;
  if (updates.lines !== undefined) safeUpdates.lines = updates.lines;
  if (updates.frequency !== undefined) safeUpdates.frequency = updates.frequency;
  if (updates.isActive !== undefined) safeUpdates.isActive = updates.isActive;

  const result = await prisma.journalTemplate.update({
    where: { id },
    data: safeUpdates as any,
  });

  await logAudit("journalTemplates", id, "update", existing as unknown as Record<string, unknown>, result as unknown as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json(serialize(result));
}
