import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireRole, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";
import { getGL } from "@/lib/gl";

// POST /api/fx-revaluation — period-end revaluation of open foreign-currency AR/AP
// Body: { date: "YYYY-MM-DD", rates: { "USD": 4.72, "SGD": 3.45, ... } }
export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await req.json();
  const { date, rates } = body as { date: string; rates: Record<string, number> };

  if (!date || !rates || typeof rates !== "object" || Object.keys(rates).length === 0) {
    return NextResponse.json({ error: "date and rates (currency→MYR rate map) required" }, { status: 400 });
  }

  const [glAR, glAP, glFXGain, glFXLoss] = await Promise.all([
    getGL("ACCOUNTS_RECEIVABLE"),
    getGL("ACCOUNTS_PAYABLE"),
    getGL("FX_GAIN"),
    getGL("FX_LOSS"),
  ]);

  // Period close check
  const periodId = date.substring(0, 7);
  const period = await prisma.accountingPeriod.findUnique({ where: { id: periodId } });
  if (period && (period.status === "Closed" || period.status === "Locked")) {
    return NextResponse.json(
      { error: `Cannot post to ${period.status.toLowerCase()} period ${periodId}` },
      { status: 400 }
    );
  }

  // Find open foreign-currency invoices (AR)
  const openInvoices = serialize(await prisma.invoice.findMany({
    where: {
      status: { in: ["Outstanding", "Partial"] },
      currency: { not: "MYR" },
    },
    select: { id: true, invoiceNumber: true, currency: true, exchangeRate: true, total: true, amountPaid: true },
  }));

  // Find open foreign-currency bills (AP)
  const openBills = serialize(await prisma.bill.findMany({
    where: {
      status: { in: ["Outstanding", "Partial"] },
      currency: { not: "MYR" },
    },
    select: { id: true, billNumber: true, currency: true, exchangeRate: true, total: true, amountPaid: true },
  }));

  interface JELine { accountCode: string; accountName: string; debit: number; credit: number }
  const jeLines: JELine[] = [];
  const details: { type: string; ref: string; currency: string; oldRate: number; newRate: number; adjustment: number }[] = [];

  // Revalue AR
  for (const inv of openInvoices) {
    const newRate = rates[inv.currency];
    if (!newRate || newRate === inv.exchangeRate) continue;

    const outstanding = inv.total - (inv.amountPaid || 0);
    const oldMYR = Math.round(outstanding * inv.exchangeRate * 100) / 100;
    const newMYR = Math.round(outstanding * newRate * 100) / 100;
    const diff = Math.round((newMYR - oldMYR) * 100) / 100;

    if (diff === 0) continue;

    details.push({ type: "AR", ref: inv.invoiceNumber, currency: inv.currency, oldRate: inv.exchangeRate, newRate, adjustment: diff });

    if (diff > 0) {
      // AR increases → debit AR, credit unrealized FX gain
      jeLines.push({ accountCode: glAR, accountName: "Accounts Receivable", debit: diff, credit: 0 });
      jeLines.push({ accountCode: glFXGain, accountName: "Unrealized FX Gain", debit: 0, credit: diff });
    } else {
      const absDiff = Math.abs(diff);
      // AR decreases → debit unrealized FX loss, credit AR
      jeLines.push({ accountCode: glFXLoss, accountName: "Unrealized FX Loss", debit: absDiff, credit: 0 });
      jeLines.push({ accountCode: glAR, accountName: "Accounts Receivable", debit: 0, credit: absDiff });
    }

    // Update the invoice exchange rate
    await prisma.invoice.update({ where: { id: inv.id }, data: { exchangeRate: newRate } });
  }

  // Revalue AP
  for (const bill of openBills) {
    const newRate = rates[bill.currency];
    if (!newRate || newRate === bill.exchangeRate) continue;

    const outstanding = bill.total - (bill.amountPaid || 0);
    const oldMYR = Math.round(outstanding * bill.exchangeRate * 100) / 100;
    const newMYR = Math.round(outstanding * newRate * 100) / 100;
    const diff = Math.round((newMYR - oldMYR) * 100) / 100;

    if (diff === 0) continue;

    details.push({ type: "AP", ref: bill.billNumber, currency: bill.currency, oldRate: bill.exchangeRate, newRate, adjustment: diff });

    if (diff > 0) {
      // AP increases → debit unrealized FX loss, credit AP
      jeLines.push({ accountCode: glFXLoss, accountName: "Unrealized FX Loss", debit: diff, credit: 0 });
      jeLines.push({ accountCode: glAP, accountName: "Accounts Payable", debit: 0, credit: diff });
    } else {
      const absDiff = Math.abs(diff);
      // AP decreases → debit AP, credit unrealized FX gain
      jeLines.push({ accountCode: glAP, accountName: "Accounts Payable", debit: absDiff, credit: 0 });
      jeLines.push({ accountCode: glFXGain, accountName: "Unrealized FX Gain", debit: 0, credit: absDiff });
    }

    await prisma.bill.update({ where: { id: bill.id }, data: { exchangeRate: newRate } });
  }

  if (jeLines.length === 0) {
    return NextResponse.json({ message: "No foreign-currency items to revalue", adjustments: 0 });
  }

  // Create the revaluation JE
  const totalDebit = Math.round(jeLines.reduce((s, l) => s + l.debit, 0) * 100) / 100;
  const totalCredit = Math.round(jeLines.reduce((s, l) => s + l.credit, 0) * 100) / 100;

  const je = await prisma.journalEntry.create({
    data: {
      date,
      reference: `FX-REVAL-${date}`,
      description: `Period-end FX revaluation — ${details.length} item(s)`,
      totalDebit,
      totalCredit,
      status: "Posted",
      createdBy: auth.uid,
      sourceType: "journal",
      lines: { create: jeLines },
    },
  });

  await logAudit("journals", je.id, "create", undefined,
    { reference: je.reference, sourceType: "fx-revaluation", details } as unknown as Record<string, unknown>,
    auth.uid, auth.email
  );

  return NextResponse.json({
    journalId: je.id,
    reference: je.reference,
    adjustments: details.length,
    details,
    totalDebit,
    totalCredit,
  }, { status: 201 });
}
