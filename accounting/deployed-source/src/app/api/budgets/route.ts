import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { parseBody, createBudgetSchema } from "@/lib/schemas";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const year = searchParams.get("year");

  const budgets = await prisma.budget.findMany({
    where: year ? { year: parseInt(year, 10) } : undefined,
    orderBy: [{ accountCode: "asc" }, { year: "asc" }, { month: "asc" }],
  });
  return NextResponse.json(serialize(budgets));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const parsed = parseBody(createBudgetSchema, body);
  if (!parsed.success) return parsed.response;
  const { accountCode, year, month, amount, notes } = parsed.data;

  // Verify account exists
  const account = await prisma.account.findUnique({ where: { code: accountCode } });
  if (!account) return NextResponse.json({ error: `Account ${accountCode} not found` }, { status: 400 });

  const budget = await prisma.budget.upsert({
    where: { accountCode_year_month: { accountCode, year, month } },
    create: { accountCode, year, month, amount, notes: notes || undefined },
    update: { amount, notes: notes || undefined },
  });

  await logAudit("budgets", budget.id, "create", undefined, budget as unknown as Record<string, unknown>, auth.uid, auth.email);
  return NextResponse.json(serialize(budget), { status: 201 });
}
