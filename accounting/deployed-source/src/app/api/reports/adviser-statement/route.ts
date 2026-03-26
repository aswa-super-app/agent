import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";

// GET /api/reports/adviser-statement — Per-adviser commission statement
// Query params: ?adviser=, ?dateFrom=, ?dateTo=
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(req.url);
  const adviser = searchParams.get("adviser");
  const dateFrom = searchParams.get("dateFrom");
  const dateTo = searchParams.get("dateTo");

  // Fetch submissions and adviser payments
  const [submissions, adviserPayments] = await Promise.all([
    prisma.submission.findMany(),
    prisma.adviserPayment.findMany(),
  ]).then(([s, p]) => [serialize(s), serialize(p)] as const);

  interface AdviserLine {
    submissionId: string;
    date: string;
    principalId: string;
    clientName: string;
    totalContribution: number;
    commissionEarned: number;
    commissionStatus: string;
  }

  interface AdviserPaymentLine {
    reference: string;
    date: string;
    amount: number;
    method: string;
  }

  // Build per-adviser statement
  const adviserData = new Map<string, {
    earned: AdviserLine[];
    payments: AdviserPaymentLine[];
    totalEarned: number;
    totalPaid: number;
  }>();

  const ensureAdviser = (name: string) => {
    if (!adviserData.has(name)) {
      adviserData.set(name, { earned: [], payments: [], totalEarned: 0, totalPaid: 0 });
    }
    return adviserData.get(name)!;
  };

  for (const sub of submissions) {
    if (sub.isDeleted) continue;
    if (dateFrom && (sub.submissionDate || "") < dateFrom) continue;
    if (dateTo && (sub.submissionDate || "") > dateTo) continue;

    const totalComm = sub.totalCommissionReceivable || 0;

    // AA adviser gets 65% of brokerage commission (configurable)
    const AA_SHARE = 0.65;
    const FAR_SHARE = 0.05;
    if (sub.aaAdviserName) {
      if (adviser && sub.aaAdviserName !== adviser) {
        // skip
      } else {
        const aaShare = totalComm * AA_SHARE;
        const data = ensureAdviser(sub.aaAdviserName);
        data.earned.push({
          submissionId: sub.submissionId || sub.id,
          date: sub.submissionDate || "",
          principalId: sub.principalCode || "",
          clientName: sub.clientName || "",
          totalContribution: sub.totalContribution || 0,
          commissionEarned: Math.round(aaShare * 100) / 100,
          commissionStatus: sub.commissionStatus || "Accrued",
        });
        data.totalEarned += aaShare;
      }
    }

    // FAR adviser gets 5% of brokerage commission (configurable)
    if (sub.farAdviserName) {
      if (adviser && sub.farAdviserName !== adviser) {
        // skip
      } else {
        const farShare = totalComm * FAR_SHARE;
        const data = ensureAdviser(sub.farAdviserName);
        data.earned.push({
          submissionId: sub.submissionId || sub.id,
          date: sub.submissionDate || "",
          principalId: sub.principalCode || "",
          clientName: sub.clientName || "",
          totalContribution: sub.totalContribution || 0,
          commissionEarned: Math.round(farShare * 100) / 100,
          commissionStatus: sub.commissionStatus || "Accrued",
        });
        data.totalEarned += farShare;
      }
    }
  }

  // Add payment records
  for (const pay of adviserPayments) {
    const name = pay.adviserName || "";
    if (adviser && name !== adviser) continue;
    if (dateFrom && (pay.date || "") < dateFrom) continue;
    if (dateTo && (pay.date || "") > dateTo) continue;

    const data = ensureAdviser(name);
    data.payments.push({
      reference: pay.reference || "",
      date: pay.date || "",
      amount: pay.totalAmount || 0,
      method: pay.method || "",
    });
    data.totalPaid += pay.totalAmount || 0;
  }

  // Build output
  const statements = Array.from(adviserData.entries()).map(([name, data]) => ({
    adviserName: name,
    earned: data.earned,
    payments: data.payments,
    totalEarned: Math.round(data.totalEarned * 100) / 100,
    totalPaid: Math.round(data.totalPaid * 100) / 100,
    outstanding: Math.round((data.totalEarned - data.totalPaid) * 100) / 100,
  }));

  // Sort by outstanding desc
  statements.sort((a, b) => b.outstanding - a.outstanding);

  // If specific adviser requested, return single statement
  if (adviser) {
    const stmt = statements.find((s) => s.adviserName === adviser);
    return NextResponse.json(stmt || { adviserName: adviser, earned: [], payments: [], totalEarned: 0, totalPaid: 0, outstanding: 0 });
  }

  return NextResponse.json({
    statements,
    summary: {
      adviserCount: statements.length,
      totalEarned: Math.round(statements.reduce((s, a) => s + a.totalEarned, 0) * 100) / 100,
      totalPaid: Math.round(statements.reduce((s, a) => s + a.totalPaid, 0) * 100) / 100,
      totalOutstanding: Math.round(statements.reduce((s, a) => s + a.outstanding, 0) * 100) / 100,
    },
  });
}
