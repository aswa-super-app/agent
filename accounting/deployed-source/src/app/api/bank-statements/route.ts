import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import type { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const bankFilter = request.nextUrl.searchParams.get("bank");

  const where: Prisma.BankStatementLineWhereInput = {};
  if (bankFilter) where.bank = bankFilter.toUpperCase() as "MBB" | "RHB";

  const lines = await prisma.bankStatementLine.findMany({
    where,
    orderBy: { date: "asc" },
  });
  return NextResponse.json(serialize(lines));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const { date, description, deposit, withdrawal, balance, bank } = body;

  if (!date || !description) {
    return NextResponse.json(
      { error: "date and description required" },
      { status: 400 }
    );
  }

  const line = await prisma.bankStatementLine.create({
    data: {
      bank: (bank || "MBB").toUpperCase() as "MBB" | "RHB",
      date,
      description,
      payee: body.payee || "",
      reference: body.reference || "",
      transactionType: deposit > 0 ? "CREDIT" : "DEBIT",
      amount: Math.round((Math.abs(deposit || 0) + Math.abs(withdrawal || 0)) * 100) / 100,
      deposit: Math.round((deposit || 0) * 100) / 100,
      withdrawal: Math.round((withdrawal || 0) * 100) / 100,
      balance: Math.round((balance || 0) * 100) / 100,
      matched: false,
    },
  });

  await logAudit("bankStatements", line.id, "create", undefined, line as unknown as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json(serialize(line), { status: 201 });
}

// DELETE: clear all bank statement lines (for re-import)
export async function DELETE(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  const bankFilter = request.nextUrl.searchParams.get("bank");

  const where: Prisma.BankStatementLineWhereInput = {};
  if (bankFilter) where.bank = bankFilter.toUpperCase() as "MBB" | "RHB";

  const result = await prisma.bankStatementLine.deleteMany({ where });

  await logAudit("bankStatements", bankFilter || "all", "delete", undefined, { deleted: result.count }, auth.uid, auth.email);

  return NextResponse.json({ deleted: result.count });
}
