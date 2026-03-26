import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";

// Vendor Statement: all bills + bill payments for a specific vendor with running balance
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const vendor = searchParams.get("vendor");

  // Get unique vendor names from bills
  const allBills = serialize(await prisma.bill.findMany({ orderBy: { date: "asc" }, include: { items: true } }));

  const vendorSet = new Set<string>();
  for (const bill of allBills) {
    if (bill.vendor) {
      vendorSet.add(bill.vendor);
    }
  }
  const vendorList = Array.from(vendorSet).sort();

  if (!vendor) {
    return NextResponse.json({ vendorList, transactions: [], summary: null });
  }

  // Get bills for this vendor
  const vendorBills = allBills.filter((bill) => bill.vendor === vendor);

  // Get payments where fromTo matches the vendor (bill payments)
  const allPayments = serialize(await prisma.payment.findMany({ orderBy: { date: "asc" } }));

  // Match vendor payments by fromTo field
  const vendorPayments = allPayments.filter((p) => p.fromTo === vendor);

  // Build unified transaction list
  interface Transaction {
    date: string;
    type: "Bill" | "Payment";
    reference: string;
    description: string;
    debit: number;  // payments to vendor
    credit: number; // bills (what we owe)
    balance: number;
  }

  const transactions: Transaction[] = [];

  for (const bill of vendorBills) {
    transactions.push({
      date: bill.date,
      type: "Bill",
      reference: bill.billNumber,
      description: `Bill — ${bill.items?.length || 0} item(s)`,
      debit: 0,
      credit: bill.total,
      balance: 0,
    });
  }

  for (const pay of vendorPayments) {
    transactions.push({
      date: pay.date,
      type: "Payment",
      reference: pay.reference,
      description: `Payment via ${pay.method}`,
      debit: pay.amount,
      credit: 0,
      balance: 0,
    });
  }

  // Sort by date, then bills before payments
  transactions.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.type === "Bill" ? -1 : 1;
  });

  // Compute running balance (positive = we owe vendor)
  let runningBalance = 0;
  for (const t of transactions) {
    runningBalance += t.credit - t.debit;
    t.balance = Math.round(runningBalance * 100) / 100;
  }

  const totalBilled = transactions.reduce((s, t) => s + t.credit, 0);
  const totalPaid = transactions.reduce((s, t) => s + t.debit, 0);

  return NextResponse.json({
    vendorList,
    vendor,
    transactions,
    summary: {
      totalBilled: Math.round(totalBilled * 100) / 100,
      totalPaid: Math.round(totalPaid * 100) / 100,
      balance: Math.round((totalBilled - totalPaid) * 100) / 100,
    },
  });
}
