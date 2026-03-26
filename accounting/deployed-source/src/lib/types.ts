// Canonical data types for the ASWA accounting system
// Aligned with MPERS / IFRS standards

export type AccountType = "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";

export interface Account {
  id?: string;
  code: string;
  name: string;
  type: AccountType;
  subtype: string;
  description?: string;
  isActive: boolean;
  createdAt: string;
}

export interface JournalLine {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  description?: string;
}

export type JournalStatus = "Draft" | "PendingApproval" | "Posted" | "Reversed";

export interface JournalEntry {
  id?: string;
  date: string; // ISO date
  reference: string; // auto: JE-YYYYMMDD-NNN
  description: string;
  lines: JournalLine[];
  totalDebit: number;
  totalCredit: number;
  status: JournalStatus;
  reversalOf?: string;       // reference of the JE this reverses
  reversedByRef?: string;    // reference of the JE that reversed this
  version?: number;
  createdAt: string;
}

export type InvoiceStatus = "Outstanding" | "Overdue" | "Partial" | "Paid" | "Cancelled";

// --- Insurance Document Types ---
export type DocumentType = "Invoice" | "DebitNote" | "CreditNote";
export type RemittanceStatusType = "PendingRemit" | "PartialRemit" | "Remitted";

export interface InvoiceItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface Invoice {
  id?: string;
  invoiceNumber: string; // auto: INV-YYYYMMDD-NNN / DN-YYYYMMDD-NNN / CN-YYYYMMDD-NNN
  client: string;
  date: string;
  dueDate: string;
  items: InvoiceItem[];
  subtotal: number;
  tax: number;
  total: number;
  amountPaid: number;
  status: InvoiceStatus;
  notes?: string;
  // Insurance document model (Gap 2)
  documentType?: DocumentType;        // default "Invoice" for backward compat
  principalId?: PrincipalId;
  policyNumber?: string;
  classOfBusiness?: string;
  inceptionDate?: string;
  expiryDate?: string;
  sumInsured?: number;
  stampDuty?: number;
  // Remittance tracking (Gap 3)
  remittanceStatus?: RemittanceStatusType;
  remittedDate?: string;
  remittedAmount?: number;
  // Credit note linkage (Gap 2C)
  originalDocumentId?: string;
  originalDocumentNumber?: string;
  version?: number;
  createdAt: string;
}

export type PaymentMethod = "BankTransfer" | "Cash" | "Cheque" | "Online";
export type PaymentStatus = "Completed" | "Pending" | "Failed";

export interface Payment {
  id?: string;
  date: string;
  reference: string; // auto: PAY-YYYYMMDD-NNN
  invoiceId?: string;
  invoiceNumber?: string;
  fromTo: string;
  method: PaymentMethod;
  amount: number;
  status: PaymentStatus;
  notes?: string;
  // Trust routing (Gap 1)
  bankCode?: BankCode;                // default "MBB"
  paymentCategory?: "operating" | "premium" | "claims";
  // Multi-invoice allocation (Gap 16)
  invoiceAllocations?: { invoiceId: string; invoiceNumber: string; amount: number }[];
  version?: number;
  createdAt: string;
}

// --- Accounts Payable (Bills) ---
export type BillStatus = "Outstanding" | "Overdue" | "Partial" | "Paid" | "Cancelled";

export interface BillItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface Bill {
  id?: string;
  billNumber: string; // auto: BILL-YYYYMMDD-NNN
  vendor: string;
  date: string;
  dueDate: string;
  items: BillItem[];
  subtotal: number;
  tax: number;
  total: number;
  amountPaid: number;
  status: BillStatus;
  notes?: string;
  // Insurance bill linkage (Gap F1)
  principalId?: PrincipalId;
  expenseCode?: string;     // default "5400"
  version?: number;
  createdAt: string;
}

// --- Bank Accounts ---
export type BankCode = "MBB" | "RHB";

export interface BankAccount {
  code: BankCode;
  name: string;
  fullName: string;
  type: "Operations" | "Client Trust";
  glCode: string; // 1000 = MBB Operations, 1050 = RHB Client Trust
}

// --- Bank Reconciliation ---
export interface BankStatementLine {
  id?: string;
  bank: BankCode;
  date: string;
  transactionType: "CREDIT" | "DEBIT";
  amount: number;
  balance: number;
  payee: string;
  description: string;
  reference: string;
  deposit: number;
  withdrawal: number;
  matched: boolean;
  matchedJournalRef?: string;
  createdAt: string;
}

// --- Bank Statement PDF Documents ---
export interface BankStatementDocument {
  id?: string;
  bank: BankCode;
  year: number;
  month: number;
  fileName: string;
  gcsPath: string;        // gs://bucket/path
  contentType: string;
  sizeBytes: number;
  sha256Hash: string;
  uploadedAt: string;
  uploadedBy: string;
}

// --- Submissions & Commission ---
export type PrincipalId =
  | "EGTB" | "TIGB" | "HLMT" | "STMAB" | "ZGTB"
  | "GETB" | "AIA" | "ASWA" | "EFTB" | "PruBSN" | "ZFTB";

export type LineType = "Basic" | "Rider" | "SST" | "Road Tax" | "Fee" | "ART0";
export type CoverageFrequency = "Monthly" | "Quarterly" | "HalfYearly" | "Yearly" | "OneTime";
export type AdviserRank = "FAR" | "AA";

export interface SubmissionLine {
  lineType: LineType;
  productCode: string;
  productName: string;
  productDetails: string;
  lineItemContribution: number; // RM per line
  productBSC: boolean;          // Basic Service Commission holdback applies
  commY1: number;               // Commission rate Year 1 (decimal, e.g. 0.65)
  commY2: number;
  commY3: number;
  commY4: number;
  commY5: number;
  commY6: number;
}

export interface Submission {
  id?: string;
  submissionId: string;           // SUB-0000000001
  uniqueSubmissionId: string;     // Unique across system
  submissionDate: string;         // ISO YYYY-MM-DD
  // Advisers
  faAdviserName: string;
  farAdviserName: string;
  aaAdviserName: string;
  sellingAdviserName: string;
  sellingAdviserRank: AdviserRank;
  // Client
  referenceOrCertificateNo: string;
  clientContactCategory: string;
  clientName: string;
  // Product
  transactionType: string;       // General Takaful, Family Takaful, etc.
  principalId: string;
  businessCode: string;
  coverageStartDate: string;     // ISO YYYY-MM-DD
  coverageEndDate: string;
  coveragePeriod: string;
  coverageFrequency: CoverageFrequency;
  productCategory: string;
  // Financials
  lines: SubmissionLine[];
  totalContribution: number;     // Sum of all line contributions
  // Computed commission for current FY
  totalCommissionReceivable: number;  // Sum(commYn × lineItemContribution) for applicable year
  commissionYear: number;             // Which CommYn applies (1-6) for the FY of import
  // Metadata
  createdAt: string;
  journalRef?: string;           // Reference to auto-generated JE
  // Two-stage commission recognition (Gap 4)
  commissionStatus?: "Accrued" | "Confirmed" | "Reversed";
  confirmedDate?: string;
}

// Commission sharing constants
export const COMMISSION_SHARING = {
  ASWA_RATE: 0.30,        // 30% retained by ASWA (but full amount is Revenue per gross method)
  FAR_RATE: 0.05,         // 5% to FAR adviser
  AA_RATE: 0.65,          // 65% to AA adviser
  // BSC variant (ProductBSC = Yes, 25% of adviser share held 1 year)
  BSC_FAR_RATE: 0.0375,   // 3.75% to FAR
  BSC_AA_RATE: 0.4875,    // 48.75% to AA
  BSC_HOLD_RATE: 0.175,   // 17.5% held as BSC Payable
} as const;

// GL codes for commission accounting (gross revenue recognition)
export const COMMISSION_GL = {
  COMMISSION_RECEIVABLE: "1110",   // DR: Commission Receivable (from Principal)
  COMMISSION_REVENUE: "4100",      // CR: Commission Income (gross)
  COMMISSION_EXPENSE_AA: "5010",   // DR: Commission Expense - AA
  COMMISSION_EXPENSE_FAR: "5020",  // DR: Commission Expense - FAR
  COMMISSION_PAYABLE_AA: "2010",   // CR: Commission Payable - AA
  COMMISSION_PAYABLE_FAR: "2020",  // CR: Commission Payable - FAR
  BSC_PAYABLE: "2030",             // CR: BSC Payable (held 1 year)
} as const;

// --- Master Entities ---

export type TakafulType = "Family Takaful" | "General Takaful" | "Group Takaful" | "Others";

export interface Principal {
  id?: string;
  code: PrincipalId;
  legalName: string;
  bnmLicenseType: TakafulType[];
  productCategories: string[];
  businessCodes: string[];
  agreementDate?: string;
  paymentTermDays: number;
  isActive: boolean;
  submissionCount: number;
  totalContribution: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductCommissionSchedule {
  id?: string;
  principalId: PrincipalId;
  productCode: string;
  productName: string;
  lineType: LineType;
  productCategory: string;
  coverageFrequency: CoverageFrequency;
  hasBSC: boolean;
  commY1: number;
  commY2: number;
  commY3: number;
  commY4: number;
  commY5: number;
  commY6: number;
  effectiveFrom: string;
  effectiveTo?: string;
  submissionCount: number;
  createdAt: string;
  updatedAt: string;
}

export type ClientCategory = "Individual" | "CorporateOrganization" | "RetailOrganization";

export interface Client {
  id?: string;
  name: string;
  referenceNo: string;
  category: ClientCategory;
  principalIds: PrincipalId[];
  totalPolicies: number;
  totalContribution: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AdviserRole = "FA" | "FAR" | "AA" | "Selling";

export interface AdviserRankHistory {
  rank: AdviserRank;
  effectiveFrom: string;
  effectiveTo?: string;
}

export type OverrideRole = "ASWA_DIRECT" | "SELF" | "UNDER";

export interface Adviser {
  id?: string;
  name: string;
  email: string;
  phone: string;
  currentRank: AdviserRank;
  roles: AdviserRole[];
  licenseNumber: string;
  aaLicensed: boolean;
  farLicensed: boolean;
  aaCommissionSplitPct: number;
  farCommissionSplitPct: number;
  totalAdviserSplitPct: number;
  faAswaRetentionPct: number;
  overrideRole: OverrideRole | null;
  introducerId: string | null;
  introducer?: { id: string; name: string } | null;
  supervisorId: string | null;
  aaAppointmentDate: string | null;
  farAppointmentDate: string | null;
  principalIds: PrincipalId[];
  notes: string;
  rankHistory: AdviserRankHistory[];
  totalSales: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type BSCStatus = "Held" | "Released" | "Forfeited";

export interface BSCHoldback {
  id?: string;
  submissionId: string;
  submissionDate: string;
  clientName: string;
  principalId: PrincipalId;
  productCode: string;
  productName: string;
  lineType: LineType;
  lineItemContribution: number;
  commissionRate: number;
  holdbackAmount: number;
  holdStartDate: string;
  expectedReleaseDate: string;
  status: BSCStatus;
  releasedDate?: string;
  releasedAmount?: number;
  forfeitedDate?: string;       // Gap 5: BSC forfeiture
  forfeitedReason?: string;
  sellingAdviserName: string;
  sellingAdviserRank: AdviserRank;
  createdAt: string;
  updatedAt: string;
}

// --- Remittances (Gap 3: Premium forwarding to insurers) ---
export type RemittanceStatus = "Prepared" | "Sent" | "Acknowledged";

export interface RemittanceItem {
  debitNoteId: string;
  policyNumber: string;
  client: string;
  grossPremium: number;
  commissionOffset: number;
  stampDuty: number;
  netAmount: number;
}

export interface Remittance {
  id?: string;
  remittanceNumber: string;      // REM-YYYYMMDD-NNN
  principalId: PrincipalId;
  date: string;
  bankCode: BankCode;            // Always RHB for trust payments
  items: RemittanceItem[];
  totalGross: number;
  totalCommissionOffset: number;
  totalStampDuty: number;
  totalNet: number;
  status: RemittanceStatus;
  paymentReference?: string;     // Bank transfer ref
  notes?: string;
  version?: number;
  createdAt: string;
}

// --- Adviser Payments (Gap 13: Commission payouts) ---
export interface AdviserPaymentItem {
  submissionId: string;
  submissionDate: string;
  principalId: PrincipalId;
  commissionAmount: number;
}

export interface AdviserPayment {
  id?: string;
  reference: string;             // AP-YYYYMMDD-NNN
  adviserName: string;
  adviserRole: AdviserRole;
  date: string;
  bankCode: BankCode;
  method: PaymentMethod;
  items: AdviserPaymentItem[];
  totalAmount: number;
  status: "Completed" | "Pending";
  notes?: string;
  createdAt: string;
}

// --- Accounting Periods (Gap 10: Period close controls) ---
export interface AccountingPeriod {
  id?: string;                   // "YYYY-MM" format
  year: number;
  month: number;
  status: "Open" | "Closed" | "Locked";
  closedAt?: string;
  closedBy?: string;
  reopenedAt?: string;
  reopenedBy?: string;
  mbbReconciled: boolean;
  rhbReconciled: boolean;
}

// --- Saved Reconciliations (Gap 12: Reconciliation persistence) ---
export interface SavedReconciliation {
  id?: string;                   // "MBB-YYYY-MM" format
  bankCode: BankCode;
  periodYear: number;
  periodMonth: number;
  glBalance: number;
  bankBalance: number;
  adjustedGLBalance: number;
  adjustedBankBalance: number;
  difference: number;
  outstandingDeposits: Record<string, unknown>[];
  outstandingWithdrawals: Record<string, unknown>[];
  bankOnlyItems: Record<string, unknown>[];
  glEntryCount: number;
  bankLineCount: number;
  matchedCount: number;
  status: "Draft" | "Approved";
  preparedBy?: string;
  preparedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
}

// --- Journal Templates (Gap 14: Recurring entries) ---
export interface JournalTemplate {
  id?: string;
  name: string;
  description: string;
  lines: JournalLine[];
  frequency: "Monthly" | "Quarterly" | "Yearly" | "Manual";
  isActive: boolean;
  createdAt: string;
}

// --- Audit Trail (Gap 9) ---
export interface AuditFields {
  createdAt: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
}

export type AuditAction = "create" | "update" | "delete" | "statusChange";

export interface AuditLogEntry {
  id?: string;
  collection: string;
  documentId: string;
  action: AuditAction;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  userId: string;
  userEmail?: string;
  timestamp: string;
}

// --- RBAC ---
export type SystemRole = "admin" | "accountant" | "clerk" | "viewer";

export interface SystemUser {
  id: string;
  email: string;
  displayName: string;
  role: SystemRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

// --- Audit Log ---
export interface AuditEntry {
  id: string;
  collection: string;
  documentId: string;
  action: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  userId: string;
  userEmail: string | null;
  timestamp: string;
}

// --- Submission Import ---
export interface SubmissionImportResult {
  imported: number;
  journalsCreated: number;
  totalCSVRows: number;
  uniqueSubmissions: number;
  fiscalYear: number;
  totalCommissionReceivable: number;
  byFrequency?: Record<string, { count: number; comm: number }>;
  byCommYear?: Record<string, { count: number; comm: number }>;
  warnings?: string[];
  errors: number;
  errorDetails: string[];
}

// --- Bank Statement Import ---
export interface BankStatementImportResult {
  imported: number;
  errors: number;
  errorDetails: string[];
  totalCSVRows: number;
}

// --- GL Code Constants for Trust Accounting ---
export const TRUST_GL = {
  MBB_OPERATIONS: "1000",
  RHB_CLIENT_TRUST: "1050",
  ACCOUNTS_RECEIVABLE: "1100",
  SST_RECOVERABLE: "1300",
  ACCOUNTS_PAYABLE: "2000",
  SST_PAYABLE: "2200",
  CLIENT_TRUST_CREDITORS: "2300",
  ADVISORY_FEE_INCOME: "4000",
  OTHER_INCOME: "4200",
  FX_GAIN: "7200",
  FX_LOSS: "7300",
} as const;
