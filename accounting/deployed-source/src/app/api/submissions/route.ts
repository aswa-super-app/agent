import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const principal = searchParams.get("principal");
  const year = searchParams.get("year");
  const frequency = searchParams.get("frequency");

  const where: Record<string, unknown> = { isDeleted: false };

  if (principal) where.principalCode = principal;
  if (frequency) where.coverageFrequency = frequency;
  if (year) {
    where.submissionDate = { gte: `${year}-01-01`, lte: `${year}-12-31` };
  }

  const submissions = await prisma.submission.findMany({
    where: where as any,
    orderBy: { submissionDate: "desc" },
    take: 2000,
    include: { lines: true },
  });
  return NextResponse.json(serialize(submissions));
}

// DELETE: soft-delete all submissions AND their auto-generated commission journals (for re-import)
export async function DELETE(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  const now = new Date().toISOString();

  const [subResult, jeResult] = await prisma.$transaction([
    prisma.submission.updateMany({
      where: { isDeleted: false },
      data: { isDeleted: true },
    }),
    prisma.journalEntry.deleteMany({
      where: { reference: { startsWith: "COMM-" } },
    }),
  ]);

  // Also delete journal lines for deleted commission journals
  // (cascades handle this if ON DELETE CASCADE is set, otherwise handled by Prisma relations)

  await logAudit("submissions", "bulk", "delete", undefined, { softDeleted: subResult.count, journalsDeleted: jeResult.count });

  return NextResponse.json({ deleted: subResult.count, journalsDeleted: jeResult.count });
}
