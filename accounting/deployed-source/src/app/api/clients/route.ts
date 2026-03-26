import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { parseBody, createClientSchema } from "@/lib/schemas";
import type { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const principal = searchParams.get("principal");
  const category = searchParams.get("category");

  const where: Prisma.ClientWhereInput = {};
  if (principal) where.principalIds = { has: principal };
  if (category) where.category = category as "Individual" | "CorporateOrganization" | "RetailOrganization";

  const clients = await prisma.client.findMany({
    where,
    orderBy: { name: "asc" },
    take: 2000,
  });
  return NextResponse.json(serialize(clients));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant", "clerk"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const parsed = parseBody(createClientSchema, body);
  if (!parsed.success) return parsed.response;
  const { name, email, phone, category, principalIds, address, notes } = parsed.data;

  const client = await prisma.client.create({
    data: {
      name,
      email: email || "",
      phone: phone || "",
      category: (category || "Individual") as "Individual" | "CorporateOrganization" | "RetailOrganization",
      principalIds: principalIds || [],
      address: address || "",
      notes: notes || "",
    },
  });
  return NextResponse.json(serialize(client), { status: 201 });
}
