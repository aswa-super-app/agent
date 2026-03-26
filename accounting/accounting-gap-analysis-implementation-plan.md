
## Gap Analysis: ASWA Accounting App vs Accounting Standards & Best Practices

### Reference Standards
- **MFRS** (Malaysian Financial Reporting Standards) / IFRS
- **Malaysian FSA 2013 s84-86** (Trust Fund Segregation)
- **BNM Guidelines** for Insurance/Takaful Intermediaries
- **ISA** (International Standards on Auditing) — internal controls
- **OWASP Top 10** — application security

---

## What's Already Solid

| Area | Status |
|------|--------|
| Double-entry GL with auto-posting from 9 source document types | **Done** |
| Trust fund separation (MBB operating / RHB trust) per FSA 2013 | **Done** |
| SST posting on invoices/bills (GL 2100/2200) | **Done** |
| Period close enforcement — all 15+ posting routes check period status | **Done** |
| 3-stage commission lifecycle: Import (Draft) → Confirm (Posted) → Clawback/Reverse | **Done** |
| Credit Note / Debit Note with distinct GL posting logic per documentType | **Done** |
| Remittance workflow settling trust liability (DR 2300 / CR 1050) | **Done** |
| BSC holdback release/forfeit with GL posting | **Done** |
| Reconciliation persistence + period gate (recon must be Approved before period close) | **Done** |
| Maker-checker on manual journals (creator ≠ approver) | **Done** |
| Comprehensive audit logging (11 collections, before/after snapshots) | **Done** |
| Cash flow statement — indirect method, properly classified | **Done** |
| AR/AP aging with 5 buckets + partial payments + multi-stream | **Done** |
| Fiscal year close with Revenue/Expense → Retained Earnings automation | **Done** |
| Document immutability — Posted JEs can only be Reversed, never edited | **Done** |

---

## Gap Matrix

### CATEGORY A — CRITICAL (Compliance / Data Integrity)

| # | Gap | Standard | Current State | Risk |
|---|-----|----------|---------------|------|
| **A1** | Unauthenticated API endpoints | ISA / OWASP | GET on invoices, payments, accounts, clients, advisers, ALL reports/* have **NO auth** | Public financial data exposure |
| **A2** | No role differentiation on writes | ISA: Segregation of duties | POST invoices/payments/bills/journals accessible to ANY authenticated user including "viewer" | Unauthorized GL posting |
| **A3** | Opening balance carry-forward | MFRS 101 | Year-end close creates closing entry but **no opening entry** in next year; GL 3100 not carried forward | Balance sheet breaks multi-year |
| **A4** | No comparative financial statements | MFRS 101.38 | No prior-period comparison on Balance Sheet, P&L, or Trial Balance | Non-compliant statements |
| **A5** | Retained Earnings missing from Balance Sheet | MFRS 101 | RE calculated in Equity Changes report but **not shown** in Balance Sheet equity section | Incomplete equity disclosure |
| **A6** | Submission CSV import not audit-logged | ISA 315 | Bulk import creates hundreds of records with zero audit trail | Untraceable data origin |
| **A7** | Invoice number collision risk | GAAP | Date-based sequential counter (INV-YYYYMMDD-NNN) without global uniqueness under concurrency | Duplicate document numbers |

### CATEGORY B — HIGH (Operational / Accounting Accuracy)

| # | Gap | Standard | Current State | Risk |
|---|-----|----------|---------------|------|
| **B1** | No multi-currency | MFRS 121 | All calculations hardcoded MYR; no currency/rate fields | Can't handle USD/SGD principals |
| **B2** | Hardcoded GL account codes | GAAP | Routes reference "1000", "1050", "2300" etc. inline | CoA restructuring breaks everything |
| **B3** | Commission split incomplete | Industry | AP aging shows 65% AA + 5% FAR = 70%; remaining 30% margin untracked | Commission leakage invisible |
| **B4** | No GST/SST filing workflow | SST Act 2018 | GL 2100/2200 posted but no filing period, input/output reconciliation | SST compliance risk |
| **B5** | No budget vs actual | MFRS 8 / ISA | No budget model, forecast, or variance analysis | No financial planning |
| **B6** | Reconciliation not bank-verified | ISA 500 | Manual entry snapshot; not auto-matched to imported bank statement lines | Unverified reconciliation |
| **B7** | No auto BSC release timer | Industry | Manual release only; no scheduled or reminder mechanism | Missed release dates |
| **B8** | Payment to non-existent invoice | GAAP | Payment route silently ignores invalid invoiceId | Orphaned cash allocations |
| **B9** | No PDF/Excel export | ISA / Audit | CSV only, client-side only | Audit report distribution blocked |

### CATEGORY C — MEDIUM (UX / Operational Efficiency)

| # | Gap | Standard | Current State | Risk |
|---|-----|----------|---------------|------|
| **C1** | Maker-checker only on journals | ISA | Invoices, payments, bills all Posted immediately with no approval | Unauthorized material transactions |
| **C2** | No approaching-due-date alerts | Best practice | Alerts only when invoice is ALREADY overdue | Late collection follow-up |
| **C3** | No Zod validation on clients/advisers | ISA | POST /api/clients, /api/advisers accept raw body | Bad data injection |
| **C4** | Weak frontend pre-submit validation | UX | Invoice/payment forms don't validate before API call | Poor user experience |
| **C5** | No document attachments on transactions | Best practice | Bank statements have GCS uploads; invoices/bills don't | Missing audit evidence |
| **C6** | No negative/absurd amount prevention | GAAP | Schema allows ≥ 0 with no upper bound | Data quality risk |
| **C7** | No dashboard cash position | Best practice | No alert for negative cash or low trust balance | Liquidity blindspot |
| **C8** | Period reopen unlimited | ISA | Any authenticated user can reopen a closed period | Post-close manipulation |
| **C9** | Journal template changes unlogged | ISA | Template creation/execution not audit-logged | Untracked recurring entries |
| **C10** | Bank statement import unlogged | ISA | Bank lines created without audit log | Untraceable bank data import |

### CATEGORY D — LOW (Future Enhancement)

| # | Gap | Note |
|---|-----|------|
| **D1** | No depreciation schedule automation | MFRS 116 — manual entries required |
| **D2** | No loan/lease amortization | MFRS 16 — manual entries required |
| **D3** | No bank feed integration | Manual CSV upload only |
| **D4** | No multi-entity consolidation | Single-entity only — N/A currently |

---

## Implementation Plan

### Phase 1: Security & Access Control [BLOCKING]
*Fixes: A1, A2, C8 — Must be first; all other work depends on secure endpoints*

**Steps:**
1. Add `requireAuth` to ALL unprotected GET endpoints (~20 route files)
2. Add role-based write protection:
   - `viewer` → GET only
   - `clerk` → GET + POST transactions
   - `accountant` → GET + POST + PATCH (posting, approval, period actions)
   - `admin` → Full access (users, settings, period reopen)
3. Restrict period reopen to admin only + audit log
4. Add audit logging to: submissions/import, bank-statements, journal-templates (fixes A6, C9, C10)

**Files:** Every route.ts under `src/app/api/`, `src/lib/auth.ts`

### Phase 2: Opening Balances & Comparatives [CRITICAL]
*Fixes: A3, A4, A5*

**Steps:**
1. Auto-generate opening balance JE on fiscal year close (carry forward Asset/Liability/Equity balances to Jan 1 of new year)
2. Add `?compareTo=` param to Balance Sheet report → return `{ current, prior }` structure
3. Add comparative column to P&L report
4. Show Retained Earnings (GL 3100) + Current Year P&L explicitly in Balance Sheet equity section
5. Add comparative Trial Balance

**Files:** `src/app/api/periods/route.ts`, `src/app/api/reports/route.ts`

### Phase 3: Document Integrity & Validation [HIGH]
*Fixes: A7, B8, C3, C6*

**Steps:**
1. Global unique document numbering using database sequence or atomic counter with retry on Prisma P2002
2. Validate payment invoice references — reject if invoiceId doesn't exist or status is Cancelled/Paid
3. Add Zod schemas for clients (`createClientSchema`) and advisers (`createAdviserSchema`)
4. Add sensible amount bounds (`.max(999_999_999)`) and reject zero-amount transactions

**Files:** `src/app/api/invoices/route.ts`, `src/app/api/payments/route.ts`, `src/lib/schemas.ts`, `src/app/api/clients/route.ts`, `src/app/api/advisers/route.ts`

### Phase 4: GST/SST Compliance [HIGH]
*Fixes: B4*

**Steps:**
1. New Prisma model: `SSTReturn` { periodFrom, periodTo, outputTax, inputTax, netPayable, status, filedDate }
2. New API: `src/app/api/sst-returns/route.ts` — CRUD + status transitions
3. Enhance existing SST Register report to cross-reference SSTReturn; show filed vs unfiled periods
4. Auto-calculate from posted GL 1300 (input) and GL 2200 (output) within filing period

**Files:** `prisma/schema.prisma`, new `src/app/api/sst-returns/route.ts`, `src/app/api/reports/sst-register/route.ts`

### Phase 5: Reporting Enhancements [HIGH]
*Fixes: B5, B9, C2, C7*

**Steps:**
1. Budget model + API: `Budget` { accountCode, year, month, amount } → budget vs actual variance report
2. PDF export using `pdf-lib` or `@react-pdf/renderer` for: Trial Balance, P&L, Balance Sheet, AR/AP Aging, Bank Reconciliation
3. Excel export using `xlsx` package for all tabular data
4. Dashboard cash position widget: query GL 1000 + 1050 balances; alert when below threshold
5. Add approaching-due-date alerts: invoices due within 7 days, BSC holdbacks within 30 days of release

**Files:** `prisma/schema.prisma`, new `src/app/api/budgets/route.ts`, `src/lib/export.ts`, `src/app/api/dashboard/alerts/route.ts`, new report pages

### Phase 6: Operational Controls [MEDIUM]
*Fixes: C1, B3, B6, B7*

**Steps:**
1. Extend maker-checker to invoices/payments above RM 50,000 threshold (configurable)
2. Commission split transparency: show full AA% + FAR% + Company Margin% = 100% in production report
3. Bank reconciliation auto-matching: match imported bank lines to JE lines by reference + amount proximity
4. BSC release reminder alert on dashboard for holdbacks approaching `expectedReleaseDate`

**Files:** `src/app/api/invoices/route.ts`, `src/app/api/payments/route.ts`, `src/app/api/reports/production/route.ts`, `src/app/api/reconciliations/route.ts`, `src/app/api/dashboard/alerts/route.ts`

### Phase 7: Multi-Currency Foundation [MEDIUM]
*Fixes: B1*

**Steps:**
1. Add `currency` (default "MYR") and `exchangeRate` (default 1.0) to Invoice, Payment, Bill models
2. Calculate realized FX gain/loss on payment when currencies differ → post to GL 7200/7300
3. Period-end revaluation of open foreign-currency AR/AP

**Files:** `prisma/schema.prisma`, `src/app/api/invoices/route.ts`, `src/app/api/payments/route.ts`

### Phase 8: GL Configuration [MEDIUM]
*Fixes: B2*

**Steps:**
1. New model: `GLMapping` { key, accountCode, description } — seed with all current hardcoded values
2. Migrate all routes to reference GLMapping by key instead of inline "1000", "1050", etc.

**Files:** `prisma/schema.prisma`, ALL posting route files

### Phase 9: Document Attachments [LOW]
*Fixes: C5*

**Steps:**
1. New model: `Attachment` { entityType, entityId, fileName, gcsPath, contentType }
2. Upload to existing GCS bucket; link to invoices, bills, payments, journals
3. Frontend upload/preview UI on transaction detail views

### Phase 10: Frontend Hardening [LOW]
*Fixes: C4*

**Steps:**
1. Client-side Zod validation (reuse server schemas) with field-level error display before submit
2. Account code autocomplete/typeahead on journal line entry

---

## Dependency Map

```
Phase 1 (Security) ──────► ALL OTHER PHASES
   │
   ├──► Phase 2 (Opening Balances) ──► Phase 5 (Reporting)
   │
   ├──► Phase 3 (Data Integrity) ────► Phase 4 (SST)
   │
   ├──► Phase 6 (Controls) ──┐
   │                          ├──► Phase 7 (Multi-Currency)
   ├──► Phase 8 (GL Config) ──┘
   │
   ├──► Phase 9 (Attachments)
   │
   └──► Phase 10 (Frontend)
```

Phases 2, 3, 5, 6, 8, 9, 10 can run **in parallel** after Phase 1.

--