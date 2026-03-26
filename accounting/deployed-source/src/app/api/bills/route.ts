import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { parseBody, createBillSchema } from "@/lib/schemas";
import { getGL } from "@/lib/gl";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const bills = await prisma.bill.findMany({
    orderBy: { date: "desc" },
    include: { items: true },
  });
  return NextResponse.json(serialize(bills));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const parsed = parseBody(createBillSchema, body);
  if (!parsed.success) return parsed.response;
  const { vendor, date, dueDate, items, tax: rawTax, notes, principalId, currency, exchangeRate } = parsed.data;

  const subtotal = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const tax = rawTax || 0;
  const total = Math.round((subtotal + tax) * 100) / 100;
  const expenseCode = body.expenseCode || "5400";
  const expenseName = body.expenseName || "Professional Fees";

  // Period close enforcement
  const periodId = date.substring(0, 7);
  const period = await prisma.accountingPeriod.findUnique({ where: { id: periodId } });
  if (period && (period.status === "Closed" || period.status === "Locked")) {
    return NextResponse.json(
      { error: `Cannot post to ${period.status.toLowerCase()} period ${periodId}` },
      { status: 400 }
    );
  }

  // Resolve GL codes before entering transaction
  const [glSSTRecoverable, glAP] = await Promise.all([
    getGL("SST_RECOVERABLE"),
    getGL("ACCOUNTS_PAYABLE"),
  ]);

  const result = await (async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await prisma.$transaction(async (tx) => {
    const dateStr = date.replace(/-/g, "");
    // Find highest existing sequence for this date
    const latest = await tx.bill.findFirst({
      where: { billNumber: { startsWith: `BILL-${dateStr}-` } },
      orderBy: { billNumber: "desc" },
      select: { billNumber: true },
    });
    const seq = latest
      ? parseInt(latest.billNumber.split("-").pop() || "0", 10) + 1
      : 1;
    const billNumber = `BILL-${dateStr}-${String(seq).padStart(3, "0")}`;

    const computedItems = items.map((i) => ({
      description: i.description,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      amount: Math.round(i.quantity * i.unitPrice * 100) / 100,
    }));

    const bill = await tx.bill.create({
      data: {
        billNumber,
        vendor,
        date,
        dueDate,
        subtotal: Math.round(subtotal * 100) / 100,
        tax: Math.round(tax * 100) / 100,
        total,
        amountPaid: 0,
        status: "Outstanding",
        notes: notes || "",
        expenseCode,
        principalCode: principalId || undefined,
        currency: currency || "MYR",
        exchangeRate: exchangeRate || 1.0,
        functionalAmount: currency && currency !== "MYR" ? Math.round(total * exchangeRate * 100) / 100 : undefined,
        items: { create: computedItems },
      },
      include: { items: true },
    });

    // Auto-create journal entry with SST split
    interface JELine { accountCode: string; accountName: string; debit: number; credit: number }
    const jeLines: JELine[] = [];
    const roundedSubtotal = Math.round(subtotal * 100) / 100;
    const roundedTax = Math.round(tax * 100) / 100;

    if (roundedTax > 0) {
      jeLines.push({ accountCode: expenseCode, accountName: expenseName, debit: roundedSubtotal, credit: 0 });
      jeLines.push({ accountCode: glSSTRecoverable, accountName: "SST Recoverable (Input Tax)", debit: roundedTax, credit: 0 });
      jeLines.push({ accountCode: glAP, accountName: "Accounts Payable", debit: 0, credit: total });
    } else {
      jeLines.push({ accountCode: expenseCode, accountName: expenseName, debit: total, credit: 0 });
      jeLines.push({ accountCode: glAP, accountName: "Accounts Payable", debit: 0, credit: total });
    }

    const jeRefStr = `BILL-JE-${dateStr}-${String(seq).padStart(3, "0")}`;
    const je = await tx.journalEntry.create({
      data: {
        date,
        reference: jeRefStr,
        description: `Bill ${billNumber} — ${vendor}`,
        totalDebit: total,
        totalCredit: total,
        status: "Posted",
        sourceType: "bill",
        sourceId: bill.id,
        lines: { create: jeLines },
      },
    });

    return { bill, je };
  });
      } catch (e: unknown) {
        if (typeof e === "object" && e !== null && "code" in e && (e as { code: string }).code === "P2002" && attempt < 2) continue;
        throw e;
      }
    }
    throw new Error("Failed to generate unique document number after retries");
  })();

  await logAudit("bills", result.bill.id, "create", undefined, result.bill as unknown as Record<string, unknown>, auth.uid, auth.email);
  await logAudit("journals", result.je.id, "create", undefined, { reference: result.je.reference, sourceType: "bill", sourceId: result.bill.id } as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json(serialize(result.bill), { status: 201 });
}
