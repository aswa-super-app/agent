import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { requireRole, isAuthError } from "@/lib/auth";

// Detect journal entries whose source document no longer exists (orphans)
export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  // Get all JEs that claim a source document
  const linked = await prisma.journalEntry.findMany({
    where: { sourceType: { not: null }, sourceId: { not: null } },
    select: { id: true, reference: true, date: true, description: true, sourceType: true, sourceId: true, totalDebit: true, status: true },
  });

  const orphans: typeof linked = [];

  // Group by sourceType for efficient batch lookups
  const byType: Record<string, typeof linked> = {};
  for (const je of linked) {
    const st = je.sourceType!;
    if (!byType[st]) byType[st] = [];
    byType[st].push(je);
  }

  // Check each sourceType against its table
  const tableMap: Record<string, string> = {
    invoice: "invoice",
    payment: "payment",
    bill: "bill",
    remittance: "remittance",
    commission_transfer: "commissionTransfer",
    submission: "submission",
    adviser_payment: "adviserPayment",
    bsc_holdback: "bSCHoldback",
    journal: "journalEntry",
  };

  for (const [sourceType, jes] of Object.entries(byType)) {
    const modelName = tableMap[sourceType];
    if (!modelName) {
      // Unknown sourceType — all are orphans
      orphans.push(...jes);
      continue;
    }

    const ids = jes.map((j) => j.sourceId!);
    // Use raw query for dynamic table lookup
    const model = (prisma as Record<string, any>)[modelName];
    if (!model) {
      orphans.push(...jes);
      continue;
    }

    const existing = await model.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    const existingIds = new Set(existing.map((e: { id: string }) => e.id));

    for (const je of jes) {
      if (!existingIds.has(je.sourceId!)) {
        orphans.push(je);
      }
    }
  }

  // Also get unlinked JEs (no sourceType) that aren't manual
  const unlinked = await prisma.journalEntry.findMany({
    where: { sourceType: null },
    select: { id: true, reference: true, date: true, description: true, sourceType: true, sourceId: true, totalDebit: true, status: true },
  });

  return NextResponse.json(serialize({
    orphans,
    unlinkedCount: unlinked.length,
    linkedCount: linked.length,
    orphanCount: orphans.length,
  }));
}
