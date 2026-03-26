import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { parseBody, createInvoiceSchema } from "@/lib/schemas";
import { getGL } from "@/lib/gl";

const APPROVAL_THRESHOLD = 50_000;

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const invoices = await prisma.invoice.findMany({
    orderBy: { date: "desc" },
    include: { items: true },
  });
  return NextResponse.json(serialize(invoices));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const parsed = parseBody(createInvoiceSchema, body);
  if (!parsed.success) return parsed.response;
  const { client, date, dueDate, items, documentType, tax: rawTax, notes,
    principalId, policyNumber, classOfBusiness, inceptionDate, expiryDate,
    sumInsured, stampDuty, originalDocumentId, originalDocumentNumber,
    originalDocumentType, currency, exchangeRate } = parsed.data;

  const subtotal = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const tax = rawTax || 0;
  const total = Math.round((subtotal + tax) * 100) / 100;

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
  const [glAR, glSSTPayable, glAdvisoryFee, glClientTrustCreditors] = await Promise.all([
    getGL("ACCOUNTS_RECEIVABLE"),
    getGL("SST_PAYABLE"),
    getGL("ADVISORY_FEE_INCOME"),
    getGL("CLIENT_TRUST_CREDITORS"),
  ]);

  const dateStr = date.replace(/-/g, "");
  const prefix = documentType === "DebitNote" ? "DN" : documentType === "CreditNote" ? "CN" : "INV";
  const numPattern = `${prefix}-${dateStr}-%`;

  const result = await (async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await prisma.$transaction(async (tx) => {
    // Find highest existing sequence for this prefix+date
    const latest = await tx.invoice.findFirst({
      where: { invoiceNumber: { startsWith: `${prefix}-${dateStr}-` } },
      orderBy: { invoiceNumber: "desc" },
      select: { invoiceNumber: true },
    });
    const seq = latest
      ? parseInt(latest.invoiceNumber.split("-").pop() || "0", 10) + 1
      : 1;
    const invoiceNumber = `${prefix}-${dateStr}-${String(seq).padStart(3, "0")}`;

    const computedItems = items.map((i) => ({
      description: i.description,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      amount: Math.round(i.quantity * i.unitPrice * 100) / 100,
    }));

    // Credit Note: update original document
    if (documentType === "CreditNote" && originalDocumentId) {
      const orig = serialize(await tx.invoice.findUnique({ where: { id: originalDocumentId } }));
      if (!orig) throw new Error("ORIG_NOT_FOUND");
      const newPaid = Math.max(0, (orig.amountPaid || 0) - total);
      const newStatus = newPaid <= 0 ? "Cancelled" : newPaid >= orig.total ? "Paid" : "Partial";
      await tx.invoice.update({
        where: { id: originalDocumentId },
        data: { amountPaid: newPaid, status: newStatus, version: orig.version + 1 },
      });
    }

    const invoice = await tx.invoice.create({
      data: {
        invoiceNumber,
        client,
        date,
        dueDate,
        subtotal: Math.round(subtotal * 100) / 100,
        tax: Math.round(tax * 100) / 100,
        total,
        amountPaid: 0,
        status: "Outstanding",
        notes: notes || "",
        documentType: documentType || "Invoice",
        currency: currency || "MYR",
        exchangeRate: exchangeRate || 1.0,
        functionalAmount: currency && currency !== "MYR" ? Math.round(total * exchangeRate * 100) / 100 : undefined,
        principalCode: principalId || undefined,
        policyNumber: policyNumber || undefined,
        classOfBusiness: classOfBusiness || undefined,
        inceptionDate: inceptionDate || undefined,
        expiryDate: expiryDate || undefined,
        sumInsured: sumInsured ?? undefined,
        stampDuty: stampDuty ?? undefined,
        originalDocumentId: originalDocumentId || undefined,
        originalDocumentNumber: originalDocumentNumber || undefined,
        ...(documentType === "DebitNote" && { remittanceStatus: "PendingRemit" }),
        items: { create: computedItems },
      },
      include: { items: true },
    });

    // Auto-create journal entry
    interface JELine { accountCode: string; accountName: string; debit: number; credit: number }
    const jeLines: JELine[] = [];
    const roundedSubtotal = Math.round(subtotal * 100) / 100;
    const roundedTax = Math.round(tax * 100) / 100;

    if (documentType === "CreditNote") {
      const origType = originalDocumentType || "Invoice";
      const revenueAccount = origType === "DebitNote" ? glClientTrustCreditors : glAdvisoryFee;
      const revenueLabel = origType === "DebitNote" ? "Client Trust Creditors" : "Advisory Fee Income";
      jeLines.push({ accountCode: revenueAccount, accountName: revenueLabel, debit: roundedSubtotal, credit: 0 });
      if (roundedTax > 0) jeLines.push({ accountCode: glSSTPayable, accountName: "SST Payable", debit: roundedTax, credit: 0 });
      jeLines.push({ accountCode: glAR, accountName: "Accounts Receivable", debit: 0, credit: total });
    } else if (documentType === "DebitNote") {
      jeLines.push({ accountCode: glAR, accountName: "Accounts Receivable", debit: total, credit: 0 });
      jeLines.push({ accountCode: glClientTrustCreditors, accountName: "Client Trust Creditors", debit: 0, credit: roundedSubtotal });
      if (roundedTax > 0) jeLines.push({ accountCode: glSSTPayable, accountName: "SST Payable", debit: 0, credit: roundedTax });
    } else {
      jeLines.push({ accountCode: glAR, accountName: "Accounts Receivable", debit: total, credit: 0 });
      if (roundedTax > 0) {
        jeLines.push({ accountCode: glAdvisoryFee, accountName: "Advisory Fee Income", debit: 0, credit: roundedSubtotal });
        jeLines.push({ accountCode: glSSTPayable, accountName: "SST Payable", debit: 0, credit: roundedTax });
      } else {
        jeLines.push({ accountCode: glAdvisoryFee, accountName: "Advisory Fee Income", debit: 0, credit: total });
      }
    }

    const totalDebit = Math.round(jeLines.reduce((s, l) => s + l.debit, 0) * 100) / 100;
    const totalCredit = Math.round(jeLines.reduce((s, l) => s + l.credit, 0) * 100) / 100;
    const jeRefStr = `${prefix}-JE-${dateStr}-${String(seq).padStart(3, "0")}`;
    const requiresApproval = total > APPROVAL_THRESHOLD;

    const je = await tx.journalEntry.create({
      data: {
        date,
        reference: jeRefStr,
        description: `${documentType === "CreditNote" ? "Credit Note" : documentType === "DebitNote" ? "Debit Note" : "Invoice"} ${invoiceNumber} — ${client}`,
        totalDebit,
        totalCredit,
        status: requiresApproval ? "PendingApproval" : "Posted",
        createdBy: auth.uid,
        sourceType: "invoice",
        sourceId: invoice.id,
        lines: { create: jeLines },
      },
    });

    return { invoice, je };
  });
      } catch (e: unknown) {
        // Retry on unique constraint violation (concurrent numbering)
        if (typeof e === "object" && e !== null && "code" in e && (e as { code: string }).code === "P2002" && attempt < 2) continue;
        throw e;
      }
    }
    throw new Error("Failed to generate unique document number after retries");
  })();

  await logAudit("invoices", result.invoice.id, "create", undefined, result.invoice as unknown as Record<string, unknown>, auth.uid, auth.email);
  await logAudit("journals", result.je.id, "create", undefined, { reference: result.je.reference, sourceType: "invoice", sourceId: result.invoice.id } as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json(serialize(result.invoice), { status: 201 });
}
