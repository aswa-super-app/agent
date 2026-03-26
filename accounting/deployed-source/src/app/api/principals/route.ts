import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const principals = await prisma.principal.findMany({ orderBy: { code: "asc" } });
  return NextResponse.json(serialize(principals));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant", "clerk"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  if (!body.code || typeof body.code !== "string" || !body.name || typeof body.name !== "string") {
    return NextResponse.json({ error: "code and name are required" }, { status: 400 });
  }

  const principal = await prisma.principal.create({
    data: {
      code: body.code,
      name: body.name,
      type: body.type || "",
      notes: body.notes || "",
    },
  });
  return NextResponse.json(serialize(principal), { status: 201 });
}
