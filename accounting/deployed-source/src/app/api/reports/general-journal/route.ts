import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";
import type { Prisma } from "@prisma/client";

// General Journal Listing: all journal entries with full line details
// Supports status filter and date range
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status"); // Draft, Posted, Reversed, or null for all
  const from = searchParams.get("from");     // ISO date
  const to = searchParams.get("to");         // ISO date

  const where: Prisma.JournalEntryWhereInput = {};
  if (status) where.status = status as any;
  if (from || to) {
    where.date = {};
    if (from) (where.date as Prisma.StringFilter).gte = from;
    if (to) (where.date as Prisma.StringFilter).lte = to;
  }

  const entries = serialize(await prisma.journalEntry.findMany({
    where,
    include: { lines: true },
    orderBy: { date: "desc" },
  }));

  // Compute summary
  let totalDebit = 0;
  let totalCredit = 0;
  for (const je of entries) {
    totalDebit += je.totalDebit || 0;
    totalCredit += je.totalCredit || 0;
  }

  return NextResponse.json({
    entries,
    count: entries.length,
    totalDebit: Math.round(totalDebit * 100) / 100,
    totalCredit: Math.round(totalCredit * 100) / 100,
  });
}
