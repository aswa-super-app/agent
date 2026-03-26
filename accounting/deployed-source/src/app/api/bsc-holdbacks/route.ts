import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const principal = searchParams.get("principal");

  const where: Record<string, unknown> = {};
  if (status) where.status = status;
  if (principal) where.principalCode = principal;

  const holdbacks = await prisma.bSCHoldback.findMany({
    where: where as any,
    orderBy: { holdStartDate: "desc" },
    take: 2000,
  });
  return NextResponse.json(serialize(holdbacks));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const holdback = await prisma.bSCHoldback.create({ data: body });
  return NextResponse.json(serialize(holdback), { status: 201 });
}
