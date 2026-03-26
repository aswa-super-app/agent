import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";
import { getGL } from "@/lib/gl";

// GET /api/reports/trust-reconciliation — Monthly trust account reconciliation
// Query params: ?year=2025, ?month=3
// Proves client money segregation per BNM requirements
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(req.url);
  const year = Number(searchParams.get("year") || new Date().getFullYear());
  const month = Number(searchParams.get("month") || new Date().getMonth() + 1);

  const periodStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const periodEnd = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;

  const [glClientTrustCreditors, glRHBClientTrust] = await Promise.all([
    getGL("CLIENT_TRUST_CREDITORS"),
    getGL("RHB_CLIENT_TRUST"),
  ]);

  // Fetch all posted journal entries
  const entries = serialize(await prisma.journalEntry.findMany({ include: { lines: true } }));

  // Track GL 2300 (Client Trust Creditors) and GL 1050 (RHB Trust Cash) movements
  let openingTrustLiability = 0;  // GL 2300 balance before period
  let premiumsReceived = 0;       // Credits to 2300 in period
  let premiumsRemitted = 0;       // Debits to 2300 in period
  let commissionTransferred = 0;  // Transfers out in period

  let openingTrustCash = 0;       // GL 1050 balance before period
  let trustCashDebits = 0;        // Debits to 1050 in period
  let trustCashCredits = 0;       // Credits to 1050 in period

  for (const je of entries) {
    if (je.status !== "Posted") continue;
    const jeDate = je.date || "";

    for (const line of je.lines) {
      // GL 2300 — Client Trust Creditors (liability: credits increase, debits decrease)
      if (line.accountCode === glClientTrustCreditors) {
        if (jeDate < periodStart) {
          openingTrustLiability += (line.credit || 0) - (line.debit || 0);
        } else if (jeDate >= periodStart && jeDate < periodEnd) {
          premiumsReceived += line.credit || 0;
          premiumsRemitted += line.debit || 0;
        }
      }

      // GL 1050 — RHB Client Trust Cash (asset: debits increase, credits decrease)
      if (line.accountCode === glRHBClientTrust) {
        if (jeDate < periodStart) {
          openingTrustCash += (line.debit || 0) - (line.credit || 0);
        } else if (jeDate >= periodStart && jeDate < periodEnd) {
          trustCashDebits += line.debit || 0;
          trustCashCredits += line.credit || 0;
        }
      }
    }
  }

  // Commission transferred = a subset of trust cash credits that correspond to
  // commission-transfer JEs (DR 1000 / CR 1050). We approximate from 1050 credits minus remittance credits.
  // In actual implementation, commission transfers tagged specifically would be filtered.
  // For now, we compute as: total credits to 1050 = remittances + commission transfers
  // So commissionTransferred = trustCashCredits - premiumsRemitted (approx)
  commissionTransferred = Math.max(0, trustCashCredits - premiumsRemitted);

  const closingTrustLiability = openingTrustLiability + premiumsReceived - premiumsRemitted;
  const closingTrustCash = openingTrustCash + trustCashDebits - trustCashCredits;

  // Cross-check: GL 2300 closing should equal GL 1050 closing (if trust is properly segregated)
  const difference = Math.round((closingTrustCash - closingTrustLiability) * 100) / 100;

  return NextResponse.json({
    period: { year, month },
    trustLiability: {
      opening: Math.round(openingTrustLiability * 100) / 100,
      premiumsReceived: Math.round(premiumsReceived * 100) / 100,
      premiumsRemitted: Math.round(premiumsRemitted * 100) / 100,
      commissionTransferred: Math.round(commissionTransferred * 100) / 100,
      closing: Math.round(closingTrustLiability * 100) / 100,
    },
    trustCash: {
      opening: Math.round(openingTrustCash * 100) / 100,
      receipts: Math.round(trustCashDebits * 100) / 100,
      disbursements: Math.round(trustCashCredits * 100) / 100,
      closing: Math.round(closingTrustCash * 100) / 100,
    },
    difference,
    isReconciled: Math.abs(difference) < 0.01,
  });
}
