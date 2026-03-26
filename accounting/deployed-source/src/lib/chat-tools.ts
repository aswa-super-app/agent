// ═══════════════════════════════════════════════════════════════════════
// ASWA Agent — Database CRUD Tool Executors
// Provides type-safe dispatch to all 37 Prisma models with audit logging
// ═══════════════════════════════════════════════════════════════════════

import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";

// ── Model Dispatch Map ─────────────────────────────────────────────────
// Maps user-facing table names to Prisma delegates and safe field lists

interface ModelDef {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delegate: () => any;
  label: string;
  safeFields: string[];
  writable: boolean;
}

function m(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delegate: () => any,
  label: string,
  safeFields: string[],
  writable = true
): ModelDef {
  return { delegate, label, safeFields, writable };
}

export const MODEL_MAP: Record<string, ModelDef> = {
  users: m(() => prisma.user, "User", ["id", "email", "displayName", "role", "isActive", "lastLoginAt", "createdAt"], false),
  accounts: m(() => prisma.account, "Account", ["id", "code", "name", "type", "subtype", "description", "isActive", "createdAt"]),
  journal_entries: m(() => prisma.journalEntry, "JournalEntry", ["id", "date", "reference", "description", "totalDebit", "totalCredit", "status", "sourceType", "sourceId", "createdBy", "approvedBy", "createdAt"]),
  journal_lines: m(() => prisma.journalLine, "JournalLine", ["id", "journalId", "accountCode", "accountName", "debit", "credit", "description"]),
  invoices: m(() => prisma.invoice, "Invoice", ["id", "invoiceNumber", "client", "clientId", "date", "dueDate", "subtotal", "tax", "total", "amountPaid", "status", "notes", "documentType", "principalCode", "policyNumber", "currency", "createdAt"]),
  invoice_items: m(() => prisma.invoiceItem, "InvoiceItem", ["id", "invoiceId", "description", "quantity", "unitPrice", "amount"]),
  payments: m(() => prisma.payment, "Payment", ["id", "date", "reference", "invoiceId", "invoiceNumber", "fromTo", "method", "amount", "status", "notes", "bankCode", "paymentCategory", "currency", "createdAt"]),
  payment_allocations: m(() => prisma.paymentAllocation, "PaymentAllocation", ["id", "paymentId", "invoiceId", "invoiceNumber", "amount"]),
  bills: m(() => prisma.bill, "Bill", ["id", "billNumber", "vendor", "date", "dueDate", "subtotal", "tax", "total", "amountPaid", "status", "notes", "principalCode", "expenseCode", "currency", "createdAt"]),
  bill_items: m(() => prisma.billItem, "BillItem", ["id", "billId", "description", "quantity", "unitPrice", "amount"]),
  submissions: m(() => prisma.submission, "Submission", ["id", "submissionId", "uniqueSubmissionId", "submissionDate", "faAdviserName", "farAdviserName", "aaAdviserName", "sellingAdviserName", "sellingAdviserRank", "clientName", "transactionType", "principalCode", "businessCode", "coverageStartDate", "coverageEndDate", "totalContribution", "totalCommissionReceivable", "commissionYear", "commissionStatus", "createdAt"]),
  submission_lines: m(() => prisma.submissionLine, "SubmissionLine", ["id", "submissionId", "lineType", "productCode", "productName", "productDetails", "lineItemContribution", "productBSC", "commY1", "commY2", "commY3"]),
  commission_schedules: m(() => prisma.commissionSchedule, "CommissionSchedule", ["id", "principalCode", "productCode", "productName", "lineType", "productCategory", "coverageFrequency", "hasBSC", "commY1", "commY2", "commY3", "effectiveFrom"]),
  commission_transfers: m(() => prisma.commissionTransfer, "CommissionTransfer", ["id", "reference", "principalCode", "amount", "date", "bankCode", "notes", "createdAt"]),
  adviser_payments: m(() => prisma.adviserPayment, "AdviserPayment", ["id", "reference", "adviserName", "adviserId", "adviserRole", "date", "bankCode", "method", "totalAmount", "status", "notes", "createdAt"]),
  adviser_payment_items: m(() => prisma.adviserPaymentItem, "AdviserPaymentItem", ["id", "adviserPaymentId", "submissionId", "submissionDate", "principalCode", "commissionAmount"]),
  remittances: m(() => prisma.remittance, "Remittance", ["id", "remittanceNumber", "principalCode", "date", "bankCode", "totalGross", "totalCommissionOffset", "totalStampDuty", "totalNet", "status", "createdAt"]),
  remittance_items: m(() => prisma.remittanceItem, "RemittanceItem", ["id", "remittanceId", "debitNoteId", "policyNumber", "client", "grossPremium", "commissionOffset", "stampDuty", "netAmount"]),
  principals: m(() => prisma.principal, "Principal", ["id", "code", "name", "type", "notes", "bnmLicenseType", "productCategories", "agreementDate", "paymentTermDays", "isActive", "submissionCount", "totalContribution", "createdAt"]),
  branches: m(() => prisma.branch, "Branch", ["id", "principalCode", "branchName", "branchCode", "address", "city", "state", "postcode"]),
  business_codes: m(() => prisma.businessCode, "BusinessCode", ["id", "businessCode", "principalCode", "createdAt"]),
  products: m(() => prisma.product, "Product", ["productCode", "principalCode", "productName", "transactionType", "productCategory", "basicRiderTpaSstFeeOthers", "productBsc", "commRateY1", "commRateY2", "commRateY3"]),
  clients: m(() => prisma.client, "Client", ["id", "name", "referenceNo", "email", "phone", "category", "principalIds", "address", "notes", "totalPolicies", "totalContribution", "isActive", "adviserId", "createdAt"]),
  advisers: m(() => prisma.adviser, "Adviser", ["id", "name", "email", "phone", "currentRank", "roles", "licenseNumber", "aaLicensed", "farLicensed", "aaCommissionSplitPct", "farCommissionSplitPct", "totalAdviserSplitPct", "totalSales", "isActive", "createdAt"]),
  adviser_rank_history: m(() => prisma.adviserRankHistory, "AdviserRankHistory", ["id", "adviserId", "rank", "effectiveFrom", "effectiveTo"]),
  bsc_holdbacks: m(() => prisma.bSCHoldback, "BSCHoldback", ["id", "submissionRef", "submissionDate", "clientName", "principalCode", "productCode", "productName", "holdbackAmount", "holdStartDate", "expectedReleaseDate", "status", "createdAt"]),
  holdback_releases: m(() => prisma.holdbackRelease, "HoldbackRelease", ["id", "submissionId", "releaseDate", "aaReleaseAmount", "farReleaseAmount", "totalReleaseAmount", "notes"]),
  bank_statements: m(() => prisma.bankStatementLine, "BankStatementLine", ["id", "bank", "date", "transactionType", "amount", "balance", "payee", "description", "reference", "deposit", "withdrawal", "matched"]),
  bank_statement_documents: m(() => prisma.bankStatementDocument, "BankStatementDocument", ["id", "bank", "year", "month", "fileName", "contentType", "sizeBytes", "uploadedAt"]),
  accounting_periods: m(() => prisma.accountingPeriod, "AccountingPeriod", ["id", "year", "month", "status", "closedAt", "closedBy", "mbbReconciled", "rhbReconciled"]),
  reconciliations: m(() => prisma.reconciliation, "Reconciliation", ["id", "bankCode", "periodYear", "periodMonth", "glBalance", "bankBalance", "difference", "status", "preparedBy"]),
  sst_returns: m(() => prisma.sSTReturn, "SSTReturn", ["id", "periodFrom", "periodTo", "outputTax", "inputTax", "netPayable", "status", "filedDate"]),
  budgets: m(() => prisma.budget, "Budget", ["id", "accountCode", "year", "month", "amount", "notes"]),
  audit_log: m(() => prisma.auditLog, "AuditLog", ["id", "collection", "documentId", "action", "userId", "userEmail", "timestamp"], false),
  journal_templates: m(() => prisma.journalTemplate, "JournalTemplate", ["id", "name", "description", "lines", "frequency", "isActive"]),
  gl_mappings: m(() => prisma.gLMapping, "GLMapping", ["id", "key", "accountCode", "description"]),
  attachments: m(() => prisma.attachment, "Attachment", ["id", "entityType", "entityId", "fileName", "storagePath", "contentType", "size", "uploadedBy", "uploadedAt"]),
};

export const TABLE_NAMES = Object.keys(MODEL_MAP);

// ── Query Tool ─────────────────────────────────────────────────────────

export interface QueryOptions {
  table: string;
  where?: Record<string, unknown>;
  orderBy?: Record<string, "asc" | "desc">;
  take?: number;
  skip?: number;
}

export async function executeQuery(opts: QueryOptions) {
  const model = MODEL_MAP[opts.table];
  if (!model) return { error: `Unknown table "${opts.table}". Available: ${TABLE_NAMES.join(", ")}` };

  const delegate = model.delegate();
  const take = Math.min(opts.take ?? 50, 200); // Cap at 200 rows
  const args: Record<string, unknown> = { take };
  if (opts.where && Object.keys(opts.where).length > 0) args.where = sanitizeWhere(opts.where);
  if (opts.orderBy) args.orderBy = opts.orderBy;
  if (opts.skip) args.skip = opts.skip;

  const rows = serialize(await delegate.findMany(args));
  const total = await delegate.count(args.where ? { where: args.where } : undefined);

  return {
    text: `Found **${total}** ${model.label} records${total > take ? ` (showing first ${take})` : ""}.`,
    data: rows,
    total,
    table: formatAsTable(rows, model.safeFields, model.label),
  };
}

// ── Count Tool ─────────────────────────────────────────────────────────

export async function executeCount(table: string, where?: Record<string, unknown>) {
  const model = MODEL_MAP[table];
  if (!model) return { error: `Unknown table "${table}".` };

  const delegate = model.delegate();
  const args = where && Object.keys(where).length > 0 ? { where: sanitizeWhere(where) } : undefined;
  const count = await delegate.count(args);

  return { text: `**${model.label}** has **${count}** records.`, count };
}

// ── Create Tool ────────────────────────────────────────────────────────

export async function executeCreate(table: string, data: Record<string, unknown>, userId: string) {
  const model = MODEL_MAP[table];
  if (!model) return { error: `Unknown table "${table}".` };
  if (!model.writable) return { error: `Table "${table}" is read-only.` };

  const delegate = model.delegate();
  const record = serialize(await delegate.create({ data }));

  // Audit log
  await prisma.auditLog.create({
    data: {
      collection: table,
      documentId: String(record.id ?? "unknown"),
      action: "create",
      after: record as object,
      userId,
    },
  });

  return { text: `Created new **${model.label}** record.`, data: record };
}

// ── Update Tool ────────────────────────────────────────────────────────

export async function executeUpdate(
  table: string,
  id: string,
  data: Record<string, unknown>,
  userId: string
) {
  const model = MODEL_MAP[table];
  if (!model) return { error: `Unknown table "${table}".` };
  if (!model.writable) return { error: `Table "${table}" is read-only.` };

  const delegate = model.delegate();

  // Get before state
  const before = serialize(await delegate.findUnique({ where: { id } }));
  if (!before) return { error: `Record with id "${id}" not found in ${table}.` };

  const record = serialize(await delegate.update({ where: { id }, data }));

  // Audit log
  await prisma.auditLog.create({
    data: {
      collection: table,
      documentId: id,
      action: "update",
      before: before as object,
      after: record as object,
      userId,
    },
  });

  return { text: `Updated **${model.label}** record \`${id}\`.`, data: record };
}

// ── Aggregate Tool ─────────────────────────────────────────────────────

export async function executeAggregate(
  table: string,
  field: string,
  operation: "sum" | "avg" | "min" | "max" | "count",
  where?: Record<string, unknown>
) {
  const model = MODEL_MAP[table];
  if (!model) return { error: `Unknown table "${table}".` };

  const delegate = model.delegate();
  const args: Record<string, unknown> = {};
  if (where && Object.keys(where).length > 0) args.where = sanitizeWhere(where);

  if (operation === "count") {
    const count = await delegate.count(args.where ? { where: args.where } : undefined);
    return { text: `Count of **${model.label}**: **${count}**`, value: count };
  }

  const aggArgs = { ...args, _sum: {}, _avg: {}, _min: {}, _max: {} };
  const opKey = `_${operation}` as "_sum" | "_avg" | "_min" | "_max";
  (aggArgs[opKey] as Record<string, boolean>)[field] = true;

  const result = await delegate.aggregate(aggArgs);
  const value = result[opKey]?.[field];

  return {
    text: `${operation.toUpperCase()} of **${field}** in **${model.label}**: **${value ?? "N/A"}**`,
    value,
  };
}

// ── Health Check ───────────────────────────────────────────────────────

export async function executeHealth() {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    const dbMs = Date.now() - start;
    const [users, principals, clients, submissions, invoices, payments, accounts] = await Promise.all([
      prisma.user.count(),
      prisma.principal.count(),
      prisma.client.count(),
      prisma.submission.count(),
      prisma.invoice.count(),
      prisma.payment.count(),
      prisma.account.count(),
    ]);
    return {
      text: [
        "**System Health**",
        `- Database: **connected** (${dbMs}ms)`,
        `- Users: **${users}** | Principals: **${principals}** | Clients: **${clients}**`,
        `- Submissions: **${submissions}** | Invoices: **${invoices}** | Payments: **${payments}**`,
        `- GL Accounts: **${accounts}**`,
        `- Timestamp: ${new Date().toISOString()}`,
      ].join("\n"),
    };
  } catch (err) {
    return { text: `Database connection **FAILED**: ${err instanceof Error ? err.message : String(err)}` };
  }
}

// ── Overview ───────────────────────────────────────────────────────────

export async function executeOverview() {
  const counts = await Promise.all([
    prisma.principal.count(), prisma.client.count(), prisma.submission.count(),
    prisma.submissionLine.count(), prisma.adviser.count(), prisma.account.count(),
    prisma.invoice.count(), prisma.payment.count(), prisma.journalEntry.count(),
    prisma.user.count(), prisma.product.count(), prisma.branch.count(),
    prisma.businessCode.count(), prisma.bill.count(), prisma.remittance.count(),
    prisma.commissionSchedule.count(), prisma.bSCHoldback.count(),
  ]);
  const labels = [
    "Principals", "Clients", "Submissions", "Submission Lines", "Advisers",
    "GL Accounts", "Invoices", "Payments", "Journal Entries", "Users",
    "Products", "Branches", "Business Codes", "Bills", "Remittances",
    "Commission Schedules", "BSC Holdbacks",
  ];
  return {
    text: "**Database Overview** — all table row counts:",
    table: {
      headers: ["Table", "Rows"],
      rows: labels.map((l, i) => [l, counts[i]]),
    },
  };
}

// ── Raw SQL (admin only, read-only) ────────────────────────────────────

const BLOCKED_KEYWORDS = /\b(DROP|DELETE|UPDATE|INSERT|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY|EXEC|EXECUTE|INTO|LOAD|REPLACE|MERGE|CALL|SET|DECLARE|PREPARE|DEALLOCATE|LOCK|UNLOCK|IMPORT|EXPORT|lo_import|lo_export)\b/i;
const BLOCKED_PATTERNS = /--|\/\*|;|\bdatabase\(\)|pg_read_file|pg_ls_dir|pg_stat_file|current_setting\b.*password/i;

export async function executeRawQuery(sql: string) {
  const trimmed = sql.trim();

  // Must start with SELECT
  if (!/^SELECT\s/i.test(trimmed)) {
    return { error: "Only SELECT queries are allowed for safety." };
  }
  // Block semicolons (no multi-statement), comments, and dangerous keywords
  if (BLOCKED_KEYWORDS.test(trimmed)) {
    return { error: "Query contains disallowed keywords." };
  }
  if (BLOCKED_PATTERNS.test(trimmed)) {
    return { error: "Query contains disallowed patterns." };
  }

  // Enforce row limit to prevent memory exhaustion
  const limited = /\bLIMIT\s+\d+/i.test(trimmed) ? trimmed : `${trimmed} LIMIT 200`;

  // Use Prisma.$queryRaw with tagged template to ensure it's a single expression
  // We use Prisma.raw() since the query is AI-generated and already validated above
  const { Prisma } = await import("@prisma/client");
  const results = serialize(await prisma.$queryRaw(Prisma.raw(limited)));
  const rows = results as Record<string, unknown>[];
  if (!rows.length) return { text: "Query returned 0 rows.", data: [] };

  // Strip any sensitive column names from results
  const sensitiveColumns = /password|secret|token|apikey|api_key|hash/i;
  const headers = Object.keys(rows[0]).filter((h) => !sensitiveColumns.test(h));
  return {
    text: `Query returned **${rows.length}** rows.`,
    data: rows.map((r) => {
      const safe: Record<string, unknown> = {};
      for (const h of headers) safe[h] = r[h];
      return safe;
    }),
    table: {
      headers,
      rows: rows.slice(0, 100).map((r) => headers.map((h) => {
        const v = r[h];
        if (v === null || v === undefined) return "";
        if (typeof v === "number") return v;
        return String(v);
      })),
    },
  };
}

// ── Helpers ─────────────────────────────────────────────────────────────

function sanitizeWhere(where: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(where)) {
    // Only allow simple field names (no prototype pollution)
    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) {
      safe[key] = value;
    }
  }
  return safe;
}

function formatAsTable(
  rows: Record<string, unknown>[],
  safeFields: string[],
  _label: string
): { headers: string[]; rows: (string | number)[][] } | undefined {
  if (!rows.length) return undefined;
  // Use available fields from first row, filtered by safe list
  const available = Object.keys(rows[0]).filter((f) => safeFields.includes(f));
  const headers = available.slice(0, 10); // Max 10 columns for readability
  return {
    headers,
    rows: rows.slice(0, 100).map((r) =>
      headers.map((h) => {
        const v = r[h];
        if (v === null || v === undefined) return "";
        if (typeof v === "number") return v;
        if (typeof v === "boolean") return v ? "Yes" : "No";
        const s = String(v);
        return s.length > 60 ? s.slice(0, 57) + "..." : s;
      })
    ),
  };
}
