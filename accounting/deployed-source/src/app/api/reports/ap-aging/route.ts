import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";

// AP Aging: group outstanding payables into aging buckets
// Supports ?stream=premium|commission|operating|all (default "all")
// Supports ?asAt=YYYY-MM-DD to compute aging as at a specific date (default today)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(req.url);
  const stream = searchParams.get("stream") || "all";
  const asAtParam = searchParams.get("asAt");

  const today = asAtParam ? new Date(asAtParam) : new Date();
  today.setHours(0, 0, 0, 0);

  interface AgingItem {
    id: string;
    reference: string;
    counterparty: string;
    date: string;
    dueDate: string;
    total: number;
    amountPaid: number;
    outstanding: number;
    daysOverdue: number;
    bucket: string;
    principalId?: string;
    stream?: string;
  }

  const makeBuckets = () => ({
    current: { label: "Current", items: [] as AgingItem[], total: 0 },
    "1-30": { label: "1–30 Days", items: [] as AgingItem[], total: 0 },
    "31-60": { label: "31–60 Days", items: [] as AgingItem[], total: 0 },
    "61-90": { label: "61–90 Days", items: [] as AgingItem[], total: 0 },
    "90+": { label: "90+ Days", items: [] as AgingItem[], total: 0 },
  });

  const classify = (daysOverdue: number) => {
    if (daysOverdue <= 0) return "current" as const;
    if (daysOverdue <= 30) return "1-30" as const;
    if (daysOverdue <= 60) return "31-60" as const;
    if (daysOverdue <= 90) return "61-90" as const;
    return "90+" as const;
  };

  // Premium stream: un-remitted debit notes (trust liability to insurers)
  if (stream === "premium") {
    const invoices = serialize(await prisma.invoice.findMany());
    const buckets = makeBuckets();
    let totalOutstanding = 0;

    for (const inv of invoices) {
      if ((inv.documentType || "Invoice") !== "DebitNote") continue;
      if (inv.remittanceStatus === "Remitted") continue;
      if (inv.status === "Cancelled") continue;

      const outstanding = (inv.total || 0) - (inv.remittedAmount || 0);
      if (outstanding <= 0) continue;

      const refDate = new Date(inv.date);
      refDate.setHours(0, 0, 0, 0);
      const daysOverdue = Math.floor((today.getTime() - refDate.getTime()) / (1000 * 60 * 60 * 24));
      const bucket = classify(daysOverdue);

      const entry: AgingItem = {
        id: inv.id,
        reference: inv.invoiceNumber,
        counterparty: inv.principalCode || inv.client,
        date: inv.date,
        dueDate: inv.dueDate,
        total: inv.total,
        amountPaid: inv.remittedAmount || 0,
        outstanding,
        daysOverdue: Math.max(0, daysOverdue),
        bucket: buckets[bucket].label,
        principalId: inv.principalCode ?? undefined,
        stream: "premium",
      };

      buckets[bucket].items.push(entry);
      buckets[bucket].total += outstanding;
      totalOutstanding += outstanding;
    }

    return NextResponse.json({
      stream: "premium",
      buckets: Object.values(buckets),
      totalOutstanding: Math.round(totalOutstanding * 100) / 100,
    });
  }

  // Commission stream: unpaid adviser commissions (GL 2010 + 2020 + 2030)
  if (stream === "commission") {
    const submissions = serialize(await prisma.submission.findMany());
    const buckets = makeBuckets();
    let totalOutstanding = 0;

    for (const sub of submissions) {
      if (sub.isDeleted) continue;
      if (sub.commissionStatus !== "Confirmed" && sub.commissionStatus !== "Accrued") continue;

      // Calculate total payable to advisers (AA 65% + FAR 5% = 70% of brokerage commission)
      const totalComm = sub.totalCommissionReceivable || 0;
      const AA_SHARE = 0.65;
      const FAR_SHARE = 0.05;
      const aaPayable = totalComm * AA_SHARE;
      const farPayable = totalComm * FAR_SHARE;
      const outstanding = aaPayable + farPayable;
      if (outstanding <= 0) continue;

      const subDate = new Date(sub.submissionDate || sub.createdAt);
      subDate.setHours(0, 0, 0, 0);
      const daysOverdue = Math.floor((today.getTime() - subDate.getTime()) / (1000 * 60 * 60 * 24));
      const bucket = classify(daysOverdue);

      const entry: AgingItem = {
        id: sub.id,
        reference: sub.submissionId || sub.id,
        counterparty: `${sub.aaAdviserName || ""} / ${sub.farAdviserName || ""}`.trim(),
        date: sub.submissionDate || "",
        dueDate: sub.submissionDate || "",
        total: outstanding,
        amountPaid: 0,
        outstanding,
        daysOverdue: Math.max(0, daysOverdue),
        bucket: buckets[bucket].label,
        principalId: sub.principalCode,
        stream: "commission",
      };

      buckets[bucket].items.push(entry);
      buckets[bucket].total += outstanding;
      totalOutstanding += outstanding;
    }

    return NextResponse.json({
      stream: "commission",
      buckets: Object.values(buckets),
      totalOutstanding: Math.round(totalOutstanding * 100) / 100,
    });
  }

  // Operating stream OR all: bills-based aging
  const bills = serialize(await prisma.bill.findMany({ orderBy: { dueDate: "asc" } }));
  const buckets = makeBuckets();
  let totalOutstanding = 0;

  for (const bill of bills) {
    if (bill.status === "Paid" || bill.status === "Cancelled") continue;

    // Operating stream excludes principal-linked bills
    if (stream === "operating" && bill.principalCode) continue;

    const outstanding = (bill.total || 0) - (bill.amountPaid || 0);
    if (outstanding <= 0) continue;

    const dueDate = new Date(bill.dueDate);
    dueDate.setHours(0, 0, 0, 0);
    const daysOverdue = Math.floor((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
    const bucket = classify(daysOverdue);

    const entry: AgingItem = {
      id: bill.id,
      reference: bill.billNumber,
      counterparty: bill.vendor,
      date: bill.date,
      dueDate: bill.dueDate,
      total: bill.total,
      amountPaid: bill.amountPaid || 0,
      outstanding,
      daysOverdue: Math.max(0, daysOverdue),
      bucket: buckets[bucket].label,
      principalId: bill.principalCode ?? undefined,
      stream: stream === "all" ? "operating" : stream,
    };

    buckets[bucket].items.push(entry);
    buckets[bucket].total += outstanding;
    totalOutstanding += outstanding;
  }

  return NextResponse.json({
    stream,
    buckets: Object.values(buckets),
    totalOutstanding: Math.round(totalOutstanding * 100) / 100,
  });
}
