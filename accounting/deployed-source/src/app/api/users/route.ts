import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { requireRole, isAuthError } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import type { SystemRole } from "@/lib/types";

// GET /api/users — list all system users (admin only)
export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  const users = await prisma.user.findMany({ orderBy: { email: "asc" } });
  const mapped = users.map(({ passwordHash: _ph, ...rest }) => rest);
  return NextResponse.json(serialize(mapped));
}

// POST /api/users — create a user (admin only)
export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const { email, password, displayName, role } = body as {
    email: string;
    password: string;
    displayName: string;
    role: SystemRole;
  };

  if (!email || !password || !role) {
    return NextResponse.json(
      { error: "email, password, role required" },
      { status: 400 }
    );
  }

  const validRoles: SystemRole[] = ["admin", "accountant", "clerk", "viewer"];
  if (!validRoles.includes(role)) {
    return NextResponse.json(
      { error: `role must be one of: ${validRoles.join(", ")}` },
      { status: 400 }
    );
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json(
      { error: "Email already exists" },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      displayName: displayName || email,
      role,
      isActive: true,
    },
  });

  return NextResponse.json(
    { id: user.id, email, role, displayName: user.displayName },
    { status: 201 }
  );
}

// PATCH /api/users — update user status or role (admin only)
export async function PATCH(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const { id, ...updates } = body;

  if (!id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }

  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const allowed = ["role", "displayName", "isActive"];
  const safeUpdates: Record<string, unknown> = {};
  for (const key of allowed) {
    if (updates[key] !== undefined) {
      safeUpdates[key] = updates[key];
    }
  }

  const updated = await prisma.user.update({
    where: { id },
    data: safeUpdates as any,
  });
  return NextResponse.json({ id: updated.id, ...safeUpdates });
}
