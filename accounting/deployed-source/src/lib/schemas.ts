import { z } from "zod/v4";

// ── Shared ─────────────────────────────────────────────────────────────
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD");
const positiveNumber = z.number().positive().max(999_999_999);
const nonNegative = z.number().nonnegative().max(999_999_999);

// ── Invoice / Debit Note / Credit Note ─────────────────────────────────
export const invoiceItemSchema = z.object({
  description: z.string().min(1),
  quantity: positiveNumber,
  unitPrice: nonNegative,
});

export const createInvoiceSchema = z
  .object({
    client: z.string().min(1),
    date: isoDate,
    dueDate: isoDate,
    items: z.array(invoiceItemSchema).min(1),
    documentType: z.enum(["Invoice", "DebitNote", "CreditNote"]).default("Invoice"),
    tax: nonNegative.optional(),
    notes: z.string().optional(),
    // Insurance fields (required for DebitNote)
    principalId: z.string().optional(),
    policyNumber: z.string().optional(),
    classOfBusiness: z.string().optional(),
    inceptionDate: z.string().optional(),
    expiryDate: z.string().optional(),
    sumInsured: nonNegative.optional(),
    stampDuty: nonNegative.optional(),
    // Credit note linkage
    originalDocumentId: z.string().optional(),
    originalDocumentNumber: z.string().optional(),
    originalDocumentType: z.enum(["Invoice", "DebitNote"]).optional(),
    // Multi-currency
    currency: z.string().length(3).default("MYR"),
    exchangeRate: z.number().positive().default(1.0),
  })
  .refine(
    (d) =>
      d.documentType !== "DebitNote" || (d.principalId && d.policyNumber),
    { message: "principalId and policyNumber required for Debit Notes" }
  )
  .refine(
    (d) =>
      d.documentType !== "CreditNote" || d.originalDocumentId,
    { message: "originalDocumentId required for Credit Notes" }
  );

// ── Payment ────────────────────────────────────────────────────────────
const allocationSchema = z.object({
  invoiceId: z.string().min(1),
  invoiceNumber: z.string().min(1),
  amount: positiveNumber,
});

export const createPaymentSchema = z.object({
  date: isoDate,
  fromTo: z.string().min(1),
  method: z.string().min(1),
  amount: positiveNumber,
  bankCode: z.enum(["MBB", "RHB"]).default("MBB"),
  paymentCategory: z.enum(["operating", "premium", "claims"]).default("operating"),
  invoiceId: z.string().optional(),
  invoiceAllocations: z.array(allocationSchema).optional(),
  notes: z.string().optional(),
  currency: z.string().length(3).default("MYR"),
  exchangeRate: z.number().positive().default(1.0),
});

// ── Bill ───────────────────────────────────────────────────────────────
export const createBillSchema = z.object({
  vendor: z.string().min(1),
  date: isoDate,
  dueDate: isoDate,
  items: z.array(invoiceItemSchema).min(1),
  tax: nonNegative.optional(),
  notes: z.string().optional(),
  principalId: z.string().optional(),
  currency: z.string().length(3).default("MYR"),
  exchangeRate: z.number().positive().default(1.0),
});

// ── Journal Entry ──────────────────────────────────────────────────────
const journalLineSchema = z.object({
  accountCode: z.string().min(1),
  accountName: z.string().min(1),
  debit: nonNegative,
  credit: nonNegative,
  description: z.string().optional(),
});

export const createJournalSchema = z
  .object({
    date: isoDate,
    description: z.string().min(1),
    lines: z.array(journalLineSchema).min(2),
    status: z.enum(["Draft", "PendingApproval", "Posted"]).default("Draft"),
    isAutoReversing: z.boolean().default(false),
  })
  .refine(
    (d) => {
      const totalDebit = d.lines.reduce((s, l) => s + l.debit, 0);
      const totalCredit = d.lines.reduce((s, l) => s + l.credit, 0);
      return Math.abs(totalDebit - totalCredit) < 0.01;
    },
    { message: "Total debits must equal total credits" }
  );

// ── Account ────────────────────────────────────────────────────────────
export const createAccountSchema = z.object({
  code: z.string().min(1).max(10),
  name: z.string().min(1),
  type: z.enum(["Asset", "Liability", "Equity", "Revenue", "Expense"]),
  subtype: z.string().min(1),
  description: z.string().optional(),
});

// ── Client ─────────────────────────────────────────────────────────────
export const createClientSchema = z.object({
  name: z.string().min(1).max(200),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().max(30).optional().or(z.literal("")),
  category: z.string().max(100).optional(),
  principalIds: z.array(z.string()).optional(),
  address: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
});

// ── Adviser ────────────────────────────────────────────────────────────
export const createAdviserSchema = z.object({
  name: z.string().min(1).max(200),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().max(30).optional().or(z.literal("")),
  roles: z.array(z.string().min(1)).optional(),
  licenseNumber: z.string().max(50).optional(),
  notes: z.string().max(2000).optional(),
});

// ── Remittance ─────────────────────────────────────────────────────────
export const createRemittanceSchema = z.object({
  principalId: z.string().min(1),
  date: isoDate,
  items: z
    .array(
      z.object({
        debitNoteId: z.string().min(1),
        policyNumber: z.string().min(1),
        client: z.string().min(1),
        grossPremium: positiveNumber,
        commissionOffset: nonNegative,
        stampDuty: nonNegative.optional().default(0),
      })
    )
    .min(1),
  paymentReference: z.string().optional(),
  notes: z.string().optional(),
});

// ── Commission Transfer ────────────────────────────────────────────────
export const createCommissionTransferSchema = z.object({
  principalId: z.string().min(1),
  amount: positiveNumber,
  commissionStatementRef: z.string().optional(),
  date: isoDate,
  bankCode: z.enum(["MBB", "RHB"]).default("RHB"),
  notes: z.string().optional(),
});

// ── Period Management ──────────────────────────────────────────────────
export const periodActionSchema = z.object({
  year: z.number().int().min(2020).max(2099),
  month: z.number().int().min(1).max(12),
  action: z.enum(["close", "lock", "reopen", "fiscal-year-close"]),
});

// ── SST Return ─────────────────────────────────────────────────────────
const yyyyMM = z.string().regex(/^\d{4}-\d{2}$/, "Must be YYYY-MM");

export const createSSTReturnSchema = z.object({
  periodFrom: yyyyMM,
  periodTo: yyyyMM,
  adjustments: z.number().optional(),
  reference: z.string().optional(),
  notes: z.string().optional(),
});

export const updateSSTReturnSchema = z.object({
  status: z.enum(["Draft", "Filed", "Paid"]).optional(),
  adjustments: z.number().optional(),
  reference: z.string().optional(),
  filedDate: isoDate.optional(),
  paidDate: isoDate.optional(),
  notes: z.string().optional(),
});

// ── Budget ─────────────────────────────────────────────────────────────
export const createBudgetSchema = z.object({
  accountCode: z.string().min(1).max(10),
  year: z.number().int().min(2020).max(2099),
  month: z.number().int().min(1).max(12),
  amount: z.number().nonnegative().max(999_999_999),
  notes: z.string().optional(),
});

// ── User ───────────────────────────────────────────────────────────────
export const createUserSchema = z.object({
  uid: z.string().min(1),
  email: z.email(),
  displayName: z.string().optional(),
  role: z.enum(["admin", "accountant", "clerk", "viewer"]),
});

// ── Helper: parse and return typed data or error response ──────────────
import { NextResponse } from "next/server";

export function parseBody<T>(
  schema: z.ZodType<T>,
  data: unknown
): { success: true; data: T } | { success: false; response: NextResponse } {
  const result = schema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return {
    success: false,
    response: NextResponse.json(
      {
        error: "Validation failed",
        details: result.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400 }
    ),
  };
}
