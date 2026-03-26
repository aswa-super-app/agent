import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";

// Customer Statement: all invoices + payments for a specific client with running balance
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const client = searchParams.get("client");

  // Get unique client names from invoices
  const allInvoices = serialize(await prisma.invoice.findMany({ orderBy: { date: "asc" }, include: { items: true } }));

  const clientSet = new Set<string>();
  for (const inv of allInvoices) {
    if (inv.client) {
      clientSet.add(inv.client);
    }
  }
  const clientList = Array.from(clientSet).sort();

  if (!client) {
    return NextResponse.json({ clientList, transactions: [], summary: null });
  }

  // Get invoices for this client
  const clientInvoices = allInvoices.filter((inv) => inv.client === client);

  // Get payments linked to these invoices
  const allPayments = serialize(await prisma.payment.findMany({ orderBy: { date: "asc" } }));

  const invoiceIds = new Set(clientInvoices.map((inv) => inv.id));
  // Also match by fromTo field
  const clientPayments = allPayments.filter((p) => {
    return invoiceIds.has(p.invoiceId || "") || p.fromTo === client;
  });

  // Build unified transaction list
  interface Transaction {
    date: string;
    type: "Invoice" | "Payment";
    reference: string;
    description: string;
    debit: number;  // charges (invoices)
    credit: number; // payments
    balance: number;
  }

  const transactions: Transaction[] = [];

  for (const inv of clientInvoices) {
    transactions.push({
      date: inv.date,
      type: "Invoice",
      reference: inv.invoiceNumber,
      description: `Invoice — ${inv.items?.length || 0} item(s)`,
      debit: inv.total,
      credit: 0,
      balance: 0,
    });
  }

  for (const pay of clientPayments) {
    transactions.push({
      date: pay.date,
      type: "Payment",
      reference: pay.reference,
      description: `Payment via ${pay.method}${pay.invoiceNumber ? ` — ${pay.invoiceNumber}` : ""}`,
      debit: 0,
      credit: pay.amount,
      balance: 0,
    });
  }

  // Sort by date, then invoices before payments
  transactions.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.type === "Invoice" ? -1 : 1;
  });

  // Compute running balance
  let runningBalance = 0;
  for (const t of transactions) {
    runningBalance += t.debit - t.credit;
    t.balance = Math.round(runningBalance * 100) / 100;
  }

  const totalInvoiced = transactions.reduce((s, t) => s + t.debit, 0);
  const totalPaid = transactions.reduce((s, t) => s + t.credit, 0);

  return NextResponse.json({
    clientList,
    client,
    transactions,
    summary: {
      totalInvoiced: Math.round(totalInvoiced * 100) / 100,
      totalPaid: Math.round(totalPaid * 100) / 100,
      balance: Math.round((totalInvoiced - totalPaid) * 100) / 100,
    },
  });
}
