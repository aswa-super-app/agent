import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { parseBody, createAdviserSchema } from "@/lib/schemas";
import type { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const rank = searchParams.get("rank");

  const where: Prisma.AdviserWhereInput = {};
  if (rank) where.currentRank = rank as any;

  const advisers = await prisma.adviser.findMany({
    where,
    orderBy: { name: "asc" },
    take: 500,
    include: {
      introducer: { select: { id: true, name: true } },
    },
  });
  return NextResponse.json(serialize(advisers));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant", "clerk"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const parsed = parseBody(createAdviserSchema, body);
  if (!parsed.success) return parsed.response;
  const { name, email, phone, roles, licenseNumber, notes } = parsed.data;

  const adviser = await prisma.adviser.create({
    data: {
      name,
      email: email || "",
      phone: phone || "",
      roles: roles || [],
      licenseNumber: licenseNumber || "",
      notes: notes || "",
    },
  });
  return NextResponse.json(serialize(adviser), { status: 201 });
}
