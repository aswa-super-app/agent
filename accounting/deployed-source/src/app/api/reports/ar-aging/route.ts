import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";

// AR Aging: group outstanding invoices into aging buckets
// Supports ?stream=premium|commission|fee|all (default "all")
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
    client: string;
    date: string;
    dueDate: string;
    total: number;
    amountPaid: number;
    outstanding: number;
    daysOverdue: number;
    bucket: string;
    documentType?: string;
    principalId?: string;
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

  // Commission stream uses submissions collection
  if (stream === "commission") {
    const submissions = serialize(await prisma.submission.findMany());
    const buckets = makeBuckets();
    let totalOutstanding = 0;

    for (const sub of submissions) {
      if (sub.isDeleted) continue;
      if (sub.commissionStatus !== "Accrued" && sub.commissionStatus !== "Confirmed") continue;

      const outstanding = sub.totalCommissionReceivable || 0;
      if (outstanding <= 0) continue;

      const subDate = new Date(sub.submissionDate || sub.createdAt);
      subDate.setHours(0, 0, 0, 0);
      const daysOverdue = Math.floor((today.getTime() - subDate.getTime()) / (1000 * 60 * 60 * 24));
      const bucket = classify(daysOverdue);

      const entry: AgingItem = {
        id: sub.id,
        reference: sub.submissionId || sub.id,
        client: sub.clientName || "",
        date: sub.submissionDate || "",
        dueDate: sub.submissionDate || "",
        total: outstanding,
        amountPaid: 0,
        outstanding,
        daysOverdue: Math.max(0, daysOverdue),
        bucket: buckets[bucket].label,
        principalId: sub.principalCode,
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

  // Invoice-based streams: premium, fee, all
  const invoices = serialize(await prisma.invoice.findMany({ orderBy: { dueDate: "asc" } }));
  const buckets = makeBuckets();
  let totalOutstanding = 0;

  for (const inv of invoices) {
    if (inv.status === "Paid" || inv.status === "Cancelled") continue;

    // Stream filtering
    const docType = inv.documentType || "Invoice";
    if (stream === "premium" && docType !== "DebitNote") continue;
    if (stream === "fee" && docType !== "Invoice") continue;
    // "all" includes everything

    const outstanding = (inv.total || 0) - (inv.amountPaid || 0);
    if (outstanding <= 0) continue;

    const dueDate = new Date(inv.dueDate);
    dueDate.setHours(0, 0, 0, 0);
    const daysOverdue = Math.floor((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
    const bucket = classify(daysOverdue);

    const entry: AgingItem = {
      id: inv.id,
      reference: inv.invoiceNumber,
      client: inv.client,
      date: inv.date,
      dueDate: inv.dueDate,
      total: inv.total,
      amountPaid: inv.amountPaid || 0,
      outstanding,
      daysOverdue: Math.max(0, daysOverdue),
      bucket: buckets[bucket].label,
      documentType: docType,
      principalId: inv.principalCode ?? undefined,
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
