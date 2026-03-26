import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";

// GET /api/reports/bordereaux — Per-principal bordereaux schedule
// Query params: ?principal=EGTB, ?dateFrom=, ?dateTo=, ?remittanceStatus=
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(req.url);
  const principal = searchParams.get("principal");
  const dateFrom = searchParams.get("dateFrom");
  const dateTo = searchParams.get("dateTo");
  const remittanceStatus = searchParams.get("remittanceStatus");

  // Fetch debit notes and their linked submissions for actual commission data
  const [invoices, submissions] = await Promise.all([
    prisma.invoice.findMany(),
    prisma.submission.findMany({ where: { isDeleted: false } }),
  ]).then(([inv, sub]) => [serialize(inv), serialize(sub)] as const);

  // Build lookup: principalId+clientName → totalCommissionReceivable
  const commLookup = new Map<string, number>();
  for (const sub of submissions) {
    const key = `${sub.principalCode || ""}|${sub.clientName || ""}`;
    commLookup.set(key, (commLookup.get(key) || 0) + (sub.totalCommissionReceivable || 0));
  }

  interface BordereauxRow {
    id: string;
    invoiceNumber: string;
    principalId: string;
    policyNumber: string;
    client: string;
    date: string;
    inceptionDate: string;
    expiryDate: string;
    classOfBusiness: string;
    grossPremium: number;
    stampDuty: number;
    sst: number;
    totalPremium: number;
    commission: number;
    netRemittable: number;
    remittanceStatus: string;
    remittedDate: string;
  }

  const rows: BordereauxRow[] = [];
  let totalGross = 0;
  let totalStamp = 0;
  let totalSST = 0;
  let totalPremium = 0;
  let totalCommission = 0;
  let totalNet = 0;

  for (const inv of invoices) {
    if ((inv.documentType || "Invoice") !== "DebitNote") continue;
    if (inv.status === "Cancelled") continue;
    if (principal && inv.principalCode !== principal) continue;

    if (dateFrom && inv.date < dateFrom) continue;
    if (dateTo && inv.date > dateTo) continue;
    if (remittanceStatus && (inv.remittanceStatus || "PendingRemit") !== remittanceStatus) continue;

    const grossPremium = inv.subtotal || 0;
    const stampDuty = inv.stampDuty || 0;
    const sst = inv.tax || 0;
    const totalPrem = grossPremium + stampDuty + sst;

    // Use actual commission from linked submission if available, else estimate 30% default
    const lookupKey = `${inv.principalCode || ""}|${inv.client || ""}`;
    const actualComm = commLookup.get(lookupKey);
    const commission = actualComm != null
      ? Math.round(actualComm * 100) / 100
      : Math.round(grossPremium * 0.30 * 100) / 100;
    const netRemittable = Math.round((totalPrem - commission) * 100) / 100;

    const row: BordereauxRow = {
      id: inv.id,
      invoiceNumber: inv.invoiceNumber || "",
      principalId: inv.principalCode || "",
      policyNumber: inv.policyNumber || "",
      client: inv.client || "",
      date: inv.date || "",
      inceptionDate: inv.inceptionDate || "",
      expiryDate: inv.expiryDate || "",
      classOfBusiness: inv.classOfBusiness || "",
      grossPremium,
      stampDuty,
      sst,
      totalPremium: totalPrem,
      commission,
      netRemittable,
      remittanceStatus: inv.remittanceStatus || "PendingRemit",
      remittedDate: inv.remittedDate || "",
    };

    rows.push(row);
    totalGross += grossPremium;
    totalStamp += stampDuty;
    totalSST += sst;
    totalPremium += totalPrem;
    totalCommission += commission;
    totalNet += netRemittable;
  }

  // Sort by date
  rows.sort((a, b) => a.date.localeCompare(b.date));

  return NextResponse.json({
    rows,
    summary: {
      count: rows.length,
      totalGross: Math.round(totalGross * 100) / 100,
      totalStampDuty: Math.round(totalStamp * 100) / 100,
      totalSST: Math.round(totalSST * 100) / 100,
      totalPremium: Math.round(totalPremium * 100) / 100,
      totalCommission: Math.round(totalCommission * 100) / 100,
      totalNet: Math.round(totalNet * 100) / 100,
    },
  });
}
