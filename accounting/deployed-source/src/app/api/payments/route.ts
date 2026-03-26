import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { parseBody, createPaymentSchema } from "@/lib/schemas";
import { getGL } from "@/lib/gl";

const APPROVAL_THRESHOLD = 50_000;

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const payments = await prisma.payment.findMany({
    orderBy: { date: "desc" },
    include: { allocations: true },
  });
  return NextResponse.json(serialize(payments));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const parsed = parseBody(createPaymentSchema, body);
  if (!parsed.success) return parsed.response;
  const { date, fromTo, method, amount, bankCode, paymentCategory,
    invoiceId, invoiceAllocations, notes, currency, exchangeRate } = parsed.data;

  const allocations = invoiceAllocations || [];

  // Period close enforcement
  const periodId = date.substring(0, 7);
  const period = await prisma.accountingPeriod.findUnique({ where: { id: periodId } });
  if (period && (period.status === "Closed" || period.status === "Locked")) {
    return NextResponse.json(
      { error: `Cannot post to ${period.status.toLowerCase()} period ${periodId}` },
      { status: 400 }
    );
  }

  if (allocations.length > 0) {
    const allocTotal = allocations.reduce((s, a) => s + a.amount, 0);
    if (Math.round(allocTotal * 100) / 100 > Math.round(amount * 100) / 100) {
      return NextResponse.json({ error: "Allocation total exceeds payment amount" }, { status: 400 });
    }
  }

  // Validate all referenced invoices exist and are payable
  if (allocations.length > 0) {
    for (const alloc of allocations) {
      const inv = await prisma.invoice.findUnique({ where: { id: alloc.invoiceId }, select: { id: true, status: true, invoiceNumber: true } });
      if (!inv) return NextResponse.json({ error: `Invoice ${alloc.invoiceId} not found` }, { status: 400 });
      if (inv.status === "Cancelled") return NextResponse.json({ error: `Invoice ${inv.invoiceNumber} is cancelled` }, { status: 400 });
      if (inv.status === "Paid") return NextResponse.json({ error: `Invoice ${inv.invoiceNumber} is already fully paid` }, { status: 400 });
    }
  } else if (invoiceId) {
    const inv = await prisma.invoice.findUnique({ where: { id: invoiceId }, select: { id: true, status: true, invoiceNumber: true } });
    if (!inv) return NextResponse.json({ error: `Invoice ${invoiceId} not found` }, { status: 400 });
    if (inv.status === "Cancelled") return NextResponse.json({ error: `Invoice ${inv.invoiceNumber} is cancelled` }, { status: 400 });
    if (inv.status === "Paid") return NextResponse.json({ error: `Invoice ${inv.invoiceNumber} is already fully paid` }, { status: 400 });
  }

  // Resolve GL codes before entering transaction
  const [glRHBClientTrust, glMBBOperations, glAR, glFXGain, glFXLoss] = await Promise.all([
    getGL("RHB_CLIENT_TRUST"),
    getGL("MBB_OPERATIONS"),
    getGL("ACCOUNTS_RECEIVABLE"),
    getGL("FX_GAIN"),
    getGL("FX_LOSS"),
  ]);

  const result = await (async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await prisma.$transaction(async (tx) => {
    const dateStr = date.replace(/-/g, "");
    // Find highest existing sequence for this date
    const latest = await tx.payment.findFirst({
      where: { reference: { startsWith: `PAY-${dateStr}-` } },
      orderBy: { reference: "desc" },
      select: { reference: true },
    });
    const seq = latest
      ? parseInt(latest.reference.split("-").pop() || "0", 10) + 1
      : 1;
    const reference = `PAY-${dateStr}-${String(seq).padStart(3, "0")}`;

    const cashGL = bankCode === "RHB" ? glRHBClientTrust : glMBBOperations;
    const cashName = bankCode === "RHB" ? "Cash at Bank - RHB Client Trust" : "Cash at Bank - MBB Operations";

    let invoiceNumber: string | undefined;
    let resolvedInvoiceId: string | undefined = invoiceId;

    if (allocations.length > 0) {
      for (const alloc of allocations) {
        const inv = await tx.invoice.findUnique({ where: { id: alloc.invoiceId } });
        if (inv) {
          const newPaid = Number(inv.amountPaid || 0) + alloc.amount;
          const newStatus = newPaid >= Number(inv.total) ? "Paid" : "Partial";
          await tx.invoice.update({
            where: { id: alloc.invoiceId },
            data: { amountPaid: newPaid, status: newStatus, version: inv.version + 1 },
          });
        }
      }
      invoiceNumber = allocations.map((a: { invoiceNumber?: string }) => a.invoiceNumber).join(", ");
    } else if (resolvedInvoiceId) {
      const inv = await tx.invoice.findUnique({ where: { id: resolvedInvoiceId } });
      if (inv) {
        invoiceNumber = inv.invoiceNumber;
        const newPaid = Number(inv.amountPaid || 0) + amount;
        const newStatus = newPaid >= Number(inv.total) ? "Paid" : "Partial";
        await tx.invoice.update({
          where: { id: resolvedInvoiceId },
          data: { amountPaid: newPaid, status: newStatus, version: inv.version + 1 },
        });
      }
    }

    const allocData = allocations.length > 0
      ? allocations.map((a: { invoiceId: string; invoiceNumber?: string; amount: number }) => ({
          invoiceId: a.invoiceId,
          invoiceNumber: a.invoiceNumber || "",
          amount: a.amount,
        }))
      : [];

    const payment = await tx.payment.create({
      data: {
        date,
        reference,
        invoiceId: resolvedInvoiceId || undefined,
        invoiceNumber: invoiceNumber || undefined,
        fromTo,
        method: method as any,
        amount: Math.round(amount * 100) / 100,
        status: "Completed",
        notes: notes || "",
        bankCode,
        paymentCategory,
        currency: currency || "MYR",
        exchangeRate: exchangeRate || 1.0,
        functionalAmount: currency && currency !== "MYR" ? Math.round(amount * exchangeRate * 100) / 100 : undefined,
        ...(allocData.length > 0 && { allocations: { create: allocData } }),
      },
      include: { allocations: true },
    });

    // Auto-create journal entry
    // Use functional (MYR) amount for GL entries
    const functionalAmount = currency && currency !== "MYR"
      ? Math.round(amount * exchangeRate * 100) / 100
      : amount;

    interface JELine { accountCode: string; accountName: string; debit: number; credit: number }
    const jeLines: JELine[] = [];
    if (paymentCategory === "premium" || paymentCategory === "claims") {
      jeLines.push({ accountCode: glRHBClientTrust, accountName: "Cash at Bank - RHB Client Trust", debit: functionalAmount, credit: 0 });
      jeLines.push({ accountCode: glAR, accountName: "Accounts Receivable", debit: 0, credit: functionalAmount });
    } else {
      jeLines.push({ accountCode: cashGL, accountName: cashName, debit: functionalAmount, credit: 0 });
      jeLines.push({ accountCode: glAR, accountName: "Accounts Receivable", debit: 0, credit: functionalAmount });
    }

    // FX gain/loss: if invoice was recorded at a different exchange rate
    if (currency && currency !== "MYR" && resolvedInvoiceId) {
      const inv = await tx.invoice.findUnique({ where: { id: resolvedInvoiceId }, select: { exchangeRate: true, total: true } });
      if (inv && Number(inv.exchangeRate) !== exchangeRate) {
        // Realized FX difference = payment amount * (payment rate - invoice rate)
        const fxDiff = Math.round(amount * (exchangeRate - Number(inv.exchangeRate)) * 100) / 100;
        if (fxDiff > 0) {
          // FX gain (credit)
          jeLines.push({ accountCode: glFXGain, accountName: "Realized FX Gain", debit: 0, credit: fxDiff });
          jeLines[0].debit += fxDiff; // Add to cash debit side
        } else if (fxDiff < 0) {
          // FX loss (debit)
          const absFx = Math.abs(fxDiff);
          jeLines.push({ accountCode: glFXLoss, accountName: "Realized FX Loss", debit: absFx, credit: 0 });
          jeLines[1].credit += absFx; // Add to AR credit side
        }
      }
    }

    const jeRefStr = `PAY-JE-${dateStr}-${String(seq).padStart(3, "0")}`;
    const requiresApproval = amount > APPROVAL_THRESHOLD;
    const jeTotalDebit = Math.round(jeLines.reduce((s, l) => s + l.debit, 0) * 100) / 100;
    const jeTotalCredit = Math.round(jeLines.reduce((s, l) => s + l.credit, 0) * 100) / 100;

    const je = await tx.journalEntry.create({
      data: {
        date,
        reference: jeRefStr,
        description: `Payment ${reference} from ${fromTo}${invoiceNumber ? ` \u2014 ${invoiceNumber}` : ""}`,
        totalDebit: jeTotalDebit,
        totalCredit: jeTotalCredit,
        status: requiresApproval ? "PendingApproval" : "Posted",
        createdBy: auth.uid,
        sourceType: "payment",
        sourceId: payment.id,
        lines: { create: jeLines },
      },
    });

    return { payment, je };
  });
      } catch (e: unknown) {
        if (typeof e === "object" && e !== null && "code" in e && (e as { code: string }).code === "P2002" && attempt < 2) continue;
        throw e;
      }
    }
    throw new Error("Failed to generate unique document number after retries");
  })();

  await logAudit("payments", result.payment.id, "create", undefined, result.payment as unknown as Record<string, unknown>, auth.uid, auth.email);
  await logAudit("journals", result.je.id, "create", undefined, { reference: result.je.reference, sourceType: "payment", sourceId: result.payment.id } as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json(serialize(result.payment), { status: 201 });
}
