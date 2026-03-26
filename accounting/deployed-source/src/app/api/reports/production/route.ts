import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";

// GET /api/reports/production — Production report: submissions by class, insurer, adviser
// Query params: ?principal=, ?adviser=, ?yearFrom=, ?yearTo=
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(req.url);
  const principal = searchParams.get("principal");
  const adviser = searchParams.get("adviser");
  const yearFrom = searchParams.get("yearFrom") ? Number(searchParams.get("yearFrom")) : null;
  const yearTo = searchParams.get("yearTo") ? Number(searchParams.get("yearTo")) : null;

  const submissions = serialize(await prisma.submission.findMany());

  interface ProductionRow {
    principalId: string;
    transactionType: string;
    sellingAdviserName: string;
    count: number;
    totalContribution: number;
    totalCommission: number;
    avgCommissionRate: number;
  }

  const map = new Map<string, ProductionRow>();
  let totalCount = 0;
  let totalContribution = 0;
  let totalCommission = 0;

  // Adviser-level aggregates
  const adviserMap = new Map<string, { count: number; contribution: number; commission: number }>();
  // Principal-level aggregates
  const principalMap = new Map<string, { count: number; contribution: number; commission: number }>();

  for (const sub of submissions) {
    if (sub.isDeleted) continue;

    // Year filter based on submission date
    if (yearFrom || yearTo) {
      const subYear = new Date(sub.submissionDate || sub.createdAt).getFullYear();
      if (yearFrom && subYear < yearFrom) continue;
      if (yearTo && subYear > yearTo) continue;
    }
    if (principal && sub.principalCode !== principal) continue;
    if (adviser && sub.sellingAdviserName !== adviser) continue;

    const key = `${sub.principalCode}|${sub.transactionType}|${sub.sellingAdviserName}`;
    const existing = map.get(key);
    const contribution = sub.totalContribution || 0;
    const commission = sub.totalCommissionReceivable || 0;

    if (existing) {
      existing.count += 1;
      existing.totalContribution += contribution;
      existing.totalCommission += commission;
    } else {
      map.set(key, {
        principalId: sub.principalCode || "",
        transactionType: sub.transactionType || "",
        sellingAdviserName: sub.sellingAdviserName || "",
        count: 1,
        totalContribution: contribution,
        totalCommission: commission,
        avgCommissionRate: 0,
      });
    }

    totalCount += 1;
    totalContribution += contribution;
    totalCommission += commission;

    // Adviser aggregate
    const adviserName = sub.sellingAdviserName || "Unknown";
    const advAgg = adviserMap.get(adviserName) || { count: 0, contribution: 0, commission: 0 };
    advAgg.count += 1;
    advAgg.contribution += contribution;
    advAgg.commission += commission;
    adviserMap.set(adviserName, advAgg);

    // Principal aggregate
    const pid = sub.principalCode || "Unknown";
    const pAgg = principalMap.get(pid) || { count: 0, contribution: 0, commission: 0 };
    pAgg.count += 1;
    pAgg.contribution += contribution;
    pAgg.commission += commission;
    principalMap.set(pid, pAgg);
  }

  // Compute avg commission rate
  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    avgCommissionRate: r.totalContribution > 0
      ? Math.round((r.totalCommission / r.totalContribution) * 10000) / 100
      : 0,
  }));

  // Sort by total contribution desc
  rows.sort((a, b) => b.totalContribution - a.totalContribution);

  // Top advisers
  const topAdvisers = Array.from(adviserMap.entries())
    .map(([name, agg]) => ({ name, ...agg }))
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, 10);

  // Top principals
  const topPrincipals = Array.from(principalMap.entries())
    .map(([id, agg]) => ({ principalId: id, ...agg }))
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, 10);

  // Commission split transparency: total paid to advisers vs company margin
  const adviserPayments = serialize(await prisma.adviserPaymentItem.findMany({
    select: {
      submissionId: true,
      commissionAmount: true,
      adviserPayment: { select: { adviserName: true, adviserRole: true } },
    },
  }));

  // Group adviser payouts by submission
  const submissionPayouts = new Map<string, { aa: number; far: number; other: number }>();
  for (const item of adviserPayments) {
    const existing = submissionPayouts.get(item.submissionId) || { aa: 0, far: 0, other: 0 };
    const role = item.adviserPayment.adviserRole?.toLowerCase() || "";
    if (role.includes("aa") || role.includes("agency")) {
      existing.aa += item.commissionAmount;
    } else if (role.includes("far") || role.includes("representative")) {
      existing.far += item.commissionAmount;
    } else {
      existing.other += item.commissionAmount;
    }
    submissionPayouts.set(item.submissionId, existing);
  }

  // Aggregate commission split across all filtered submissions
  let totalAAPayout = 0;
  let totalFARPayout = 0;
  let totalOtherPayout = 0;
  for (const sub of submissions) {
    if (sub.isDeleted) continue;
    if (yearFrom || yearTo) {
      const subYear = new Date(sub.submissionDate || sub.createdAt).getFullYear();
      if (yearFrom && subYear < yearFrom) continue;
      if (yearTo && subYear > yearTo) continue;
    }
    if (principal && sub.principalCode !== principal) continue;
    if (adviser && sub.sellingAdviserName !== adviser) continue;

    const payout = submissionPayouts.get(sub.id);
    if (payout) {
      totalAAPayout += payout.aa;
      totalFARPayout += payout.far;
      totalOtherPayout += payout.other;
    }
  }

  const totalAdviserPayout = Math.round((totalAAPayout + totalFARPayout + totalOtherPayout) * 100) / 100;
  const companyMargin = Math.round((totalCommission - totalAdviserPayout) * 100) / 100;

  return NextResponse.json({
    rows,
    summary: {
      totalCount,
      totalContribution: Math.round(totalContribution * 100) / 100,
      totalCommission: Math.round(totalCommission * 100) / 100,
      avgCommissionRate: totalContribution > 0
        ? Math.round((totalCommission / totalContribution) * 10000) / 100
        : 0,
    },
    commissionSplit: {
      totalCommission: Math.round(totalCommission * 100) / 100,
      aaPayout: Math.round(totalAAPayout * 100) / 100,
      farPayout: Math.round(totalFARPayout * 100) / 100,
      otherPayout: Math.round(totalOtherPayout * 100) / 100,
      totalAdviserPayout,
      companyMargin,
      aaPercent: totalCommission > 0 ? Math.round((totalAAPayout / totalCommission) * 10000) / 100 : 0,
      farPercent: totalCommission > 0 ? Math.round((totalFARPayout / totalCommission) * 10000) / 100 : 0,
      companyPercent: totalCommission > 0 ? Math.round((companyMargin / totalCommission) * 10000) / 100 : 0,
    },
    topAdvisers,
    topPrincipals,
  });
}
