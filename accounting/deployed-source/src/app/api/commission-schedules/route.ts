import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import type { Prisma } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const principal = searchParams.get("principal");

  const where: Prisma.CommissionScheduleWhereInput = {};
  if (principal) where.principalCode = principal;

  const schedules = await prisma.commissionSchedule.findMany({
    where,
    orderBy: { principalCode: "asc" },
    take: 2000,
  });
  return NextResponse.json(serialize(schedules));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant", "clerk"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const schedule = await prisma.commissionSchedule.create({
    data: {
      principalCode: body.principalId || "",
      productCode: body.productCode || "",
      productName: body.productName || "",
      lineType: body.lineType || "",
      productCategory: body.productCategory || "",
      coverageFrequency: (body.coverageFrequency || "OneTime") as "Monthly" | "Quarterly" | "HalfYearly" | "Yearly" | "OneTime",
      hasBSC: body.hasBSC || false,
      commY1: body.commY1 || 0,
      commY2: body.commY2 || 0,
      commY3: body.commY3 || 0,
      commY4: body.commY4 || 0,
      commY5: body.commY5 || 0,
      commY6: body.commY6 || 0,
      effectiveFrom: body.effectiveFrom || "",
      effectiveTo: body.effectiveTo || null,
    },
  });
  await logAudit("commissionSchedules", schedule.id, "create", undefined, schedule as unknown as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json(serialize(schedule), { status: 201 });
}
