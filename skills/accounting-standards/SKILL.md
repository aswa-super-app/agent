---
name: accounting-standards
description: Detailed MFRS and IFRS accounting standards reference with principles, GL posting patterns, reconciliation procedures, tax compliance, and financial statement disclosures. Use alongside accounting-expert agent.
allowed-tools: Read, Glob, Grep
---

# Accounting Standards - MFRS & IFRS Reference

> Complete reference guide for Malaysian Financial Reporting Standards (MFRS) and International Financial Reporting Standards (IFRS).

---

## Part 1: Foundational Principles

### Accrual Accounting Basis

**Definition:**
- Recognize revenue when **earned** (not when cash received)
- Recognize expenses when **incurred** (not when cash paid)
- Matches revenue & expenses to the **same period**

**Example:**
```
December: Provide consulting service (value RM5,000)
Payment received: January (next year)

Accrual Accounting (IFRS/MFRS):
  December: Dr. AR — 5,000
            Cr. Revenue — 5,000
  January:  Dr. Cash — 5,000
            Cr. AR — 5,000

Incorrect Cash Accounting (not compliant):
  December: No entry (cash not received)
  January:  Dr. Cash — 5,000
            Cr. Revenue — 5,000  ❌ WRONG PERIOD
```

### Double-Entry Principle

**Rule:** Every transaction affects **at least 2 accounts** with equal debits & credits.

**Debit/Credit Mechanics:**

| Account Type | Increases | Decreases |
|--------------|-----------|-----------|
| **Assets** | Debit | Credit |
| **Liabilities** | Credit | Debit |
| **Equity** | Credit | Debit |
| **Revenue** | Credit | Debit |
| **Expenses** | Debit | Credit |

**Verification:** Debits = Credits in every journal entry.

---

## Part 2: Revenue Recognition (IFRS 15 / MFRS 15)

### 5-Step Framework

**Step 1: Identify the Contract**
- Agreement between entity and customer
- Payment terms, obligations, enforceable

**Step 2: Identify Performance Obligations**
- What goods/services does the entity transfer?
- Is each good/service a **separate** obligation?
- Example: Software + installation + ongoing support = 3 obligations

**Step 3: Determine Transaction Price**
- What will customer pay?
- Include variable consideration (discounts, rebates, penalties)
- Adjust for time value of money if significant

**Step 4: Allocate Price to Obligations**
- Standalone selling price method (preferred)
- Adjusted market assessment method
- Expected cost + margin method

**Step 5: Recognize Revenue**
- When control of good/service transfers to customer
- Point-in-time (discrete moment) OR Over-time (continuous)

### Revenue Recognition Timing

**Point-in-Time Control Transfer:**
- Manufacturing: When goods **shipped** to customer
- Retail: When goods **delivered** to customer
- Services: When **service completed**

**Over-Time Control Transfer:**
- SaaS: Revenue recognized **monthly** (customer receives & consumes simultaneously)
- Construction: Revenue recognized as **% of completion**
- Retainer services: Revenue recognized **as services provided**

### Example: SaaS Subscription (IFRS 15)

```
Scenario: Annual SaaS subscription RM12,000, paid upfront, 12-month term

Contract terms:
- Customer pays RM12,000 on Jan 1
- Receives access to software for 12 months
- Can cancel with 30-day notice but no refund (non-cancellable subscription)

Analysis:
- Performance obligation: Monthly software access
- Revenue recognition: Over-time (customer receives & consumes simultaneously)
- Transaction price: RM12,000
- Method: Time-elapsed (12 months = straightforward allocation)

GL Entries:

Jan 1 (Contract inception):
  Dr. Cash — 12,000
    Cr. Contract Liability (Deferred Revenue) — 12,000
  Note: Not recognized as revenue yet; it's a liability

Jan (each month):
  Dr. Contract Liability — 1,000
    Cr. Revenue (IFRS 15 over-time) — 1,000

December (final month):
  Dr. Contract Liability — 1,000
    Cr. Revenue — 1,000

Dec 31 Balance Sheet:
  Contract Liability = 0 (fully recognized)
  
Year 1 Income Statement:
  Revenue = 12,000
```

### Example: Manufacturing with Warranty (IFRS 15)

```
Scenario: Sell machinery RM50,000 with 12-month warranty

Performance Obligations:
1. Transfer of machinery (point-in-time)
2. Warranty service (over 12 months)

Price Allocation:
- Machinery: RM45,000 (standalone selling price)
- Warranty: RM5,000 (standalone selling price)
- Total: RM50,000

GL Entries:

Order date (revenue point-in-time at shipment):
  Dr. AR / Cash — 50,000
    Cr. Revenue - Machinery — 45,000
    Cr. Contract Liability (Warranty) — 5,000

Each month (warranty over-time):
  Dr. Contract Liability — 417 (5,000 ÷ 12)
    Cr. Revenue - Warranty Service — 417

Year 1 Income Statement:
  Revenue = 45,000 (machinery) + 5,000 (warranty) = 50,000
```

---

## Part 3: Lease Accounting (IFRS 16 / MFRS 16)

### Classification: ROU Asset vs. Operating Expense

**Old Model (Pre-IFRS 16):** Lease type determined by risks/rewards → Operating vs. Finance lease

**New Model (IFRS 16):** Every lease is **like a purchase** → Recognize ROU asset + liability

### Lease GL Recognition

```
Scenario: 3-year equipment lease
- Monthly payment: RM1,000
- Lease term: 36 months
- Discount rate: 5% per annum
- PV of payments: RM32,500

Initial GL Entry (Lease Commencement):
  Dr. ROU Asset (Property, Plant & Equipment) — 32,500
    Cr. Lease Liability — 32,500

Monthly GL Entry:
  Interest Expense = Lease Liability × 5% ÷ 12
  Principal Repayment = Payment - Interest
  
  Month 1:
    Dr. Lease Finance Cost (Interest) — 135
    Dr. ROU Depreciation Expense — 903 (32,500 ÷ 36)
    Dr. Lease Liability (principal) — 865
      Cr. Cash — 1,000
      Cr. Accumulated Depreciation (ROU) — 903
  
  Balance Sheet (end of Month 1):
    ROU Asset = 32,500 - 903 = 31,597
    Lease Liability = 32,500 - 865 = 31,635

Income Statement (Month 1):
    Interest Expense = 135
    Depreciation Expense = 903
    Total lease cost = 1,038 (vs. operating expense of 1,000 under old model)
```

### Disclosure Requirements (IFRS 16 / MFRS 16)

- [ ] ROU asset cost, accumulated depreciation
- [ ] Lease liability (current + non-current split)
- [ ] Lease payments by maturity
- [ ] Weighted average discount rate used
- [ ] ROU asset additions / terminations
- [ ] Lease modifications and impact

---

## Part 4: Impairment & Expected Credit Loss (IFRS 9 / MFRS 9)

### Expected Credit Loss (ECL) Model

**Objective:** Recognize losses for receivables that may not be collected.

**Stages:**
- **Stage 1:** No significant increase in credit risk → 12-month ECL
- **Stage 2:** Significant increase in credit risk → Lifetime ECL
- **Stage 3:** Evidence of impairment → Specific provision

### AR ECL Calculation

```
Scenario: Aging analysis of RM100,000 AR

Customer Aging:
- Current (0-30 days): RM60,000
- 30-60 days: RM25,000
- 60-90 days: RM10,000
- 90+ days: RM5,000
Total: RM100,000

ECL Rates (historical loss data):
- Current: 1% (low risk, paid recently)
- 30-60 days: 3% (moderate risk, slightly overdue)
- 60-90 days: 8% (elevated risk, overdue)
- 90+ days: 20% (high risk, very overdue)

ECL Calculation:
- RM60,000 × 1% = RM600
- RM25,000 × 3% = RM750
- RM10,000 × 8% = RM800
- RM5,000 × 20% = RM1,000
Total ECL = RM3,150

GL Entry (if prior ECL allowance was RM2,000):
  Dr. Credit Loss Expense — 1,150 (3,150 - 2,000)
    Cr. Allowance for Doubtful Debts — 1,150

Balance Sheet Presentation:
  Trade Receivables: RM100,000
  Less: Allowance for ED — (3,150)
  Net AR: RM96,850

Income Statement:
  Credit Loss Expense: RM1,150
```

### Multiple Measurement (IFRS 9)

**Amortized Cost (most receivables):**
- Measure at amortized cost
- Apply ECL immediately

**Fair Value (some investments):**
- Measure at fair value through OCI (FVOCI)
- No impairment loss; fair value changes go to OCI

---

## Part 5: Tax Accounting (MFRS 112 / IFRS 12)

### Deferred Tax Calculation

**Concept:**
- **Book income** (per financial statements) ≠ **Tax income** (per tax return)
- Difference = create deferred tax asset/liability

**Example: Depreciation Timing Difference**

```
Scenario:
- Fixed asset cost: RM100,000
- Book life (straight-line): 10 years = RM10,000/year
- Tax life (accelerated): 5 years = RM20,000/year
- Tax rate: 24%

Year 1:

Book Entry:
  Dr. Depreciation Expense — 10,000
    Cr. Accumulated Depreciation — 10,000

Tax Return:
  Claimed depreciation: RM20,000 (tax life)
  
Temporary difference:
  Book depreciation: RM10,000
  Tax depreciation: RM20,000
  Difference: RM10,000 (tax > book)
  Effect: Tax income LOWER than book income

Deferred Tax Calculation:
  Future reversal: Years 2-5, book will have RM30,000 more depreciation
  Deferred tax liability = RM10,000 × 24% = RM2,400
  (Liability because will owe more tax in future)

GL Entry (Year 1):
  Dr. Tax Expense — [income tax + deferred]
    Cr. Income Tax Payable — [current year tax]
    Cr. Deferred Tax Liability — 2,400

GL Entry (Year 2):
  Difference narrows by RM10,000
  Deferred tax liability reduces by RM2,400 (10,000 × 24%)
  
  Dr. Deferred Tax Liability — 2,400
    Cr. Tax Benefit (reduces expense) — 2,400
```

---

## Part 6: Period-Close Reconciliation Procedures

### Month-End Reconciliation Checklist

```
Timing: 3-5 business days after month-end

1. CASH RECONCILIATION (1-2 days)
   □ Obtain bank statement
   □ List outstanding deposits (in-transit)
   □ List outstanding checks (not yet cleared)
   □ Reconcile book cash to bank balance
   □ Investigate items > RM1,000 variance
   □ Document and approve by CFO

2. AR RECONCILIATION (1 day)
   □ Extract AR subledger (detail by customer)
   □ Sum to AR control account
   □ Reconcile invoices posted post-month-end
   □ Analyze aging (current, 30, 60, 90+ days)
   □ Calculate ECL allowance per IFRS 9
   □ GL entry for allowance adjustment (if needed)

3. AP RECONCILIATION (1 day)
   □ Extract AP subledger (detail by vendor)
   □ Sum to AP control account
   □ Reconcile invoices received but not yet paid
   □ Match payments to invoices
   □ Accruals (utilities, payroll, taxes) documented
   □ Cutoff check: Month-3-31 invoice → Month 4 payment

4. INVENTORY RECONCILIATION (2-3 days)
   □ Perpetual system: Count → compare to GL
   □ Periodic system: Physical count
   □ Investigate variances > RM500 (or 5%)
   □ Obsolescence review (IFRS 2 lower of cost/NRV)
   □ GL adjustments with documentation

5. FIXED ASSET REGISTER (1 day)
   □ Reconcile FA register to GL
   □ Depreciation accuracy (rate × period)
   □ Disposals properly documented
   □ Capital vs. repairs threshold applied consistently

6. ACCRUALS VERIFICATION (1 day)
   □ Payroll accrual: Support from timesheets
   □ Utility accrual: Estimated based on usage
   □ Tax accrual: Documented calculation
   □ Service accruals: Contract/PO support

7. GL VARIANCE ANALYSIS (1 day)
   □ Compare month to prior month (trends)
   □ Compare month to budget (variances)
   □ Investigate > RM5,000 variance
   □ Root cause analysis documented
   □ GL adjustment or approval obtained

8. REVIEW & SIGN-OFF (0.5 day)
   □ All reconciliations reviewed by manager
   □ Variance memos approved
   □ Journal entries approved
   □ Financial statements prepared
   □ CFO sign-off on month-end close
```

---

## Part 7: Financial Statement Disclosures (MFRS/IFRS)

### Statement of Comprehensive Income

```
Company XYZ - Statement of Comprehensive Income
For the year ended 31 December 20XX

Revenue                                     XXX
Cost of Sales                              (XXX)
                                           ------
Gross Profit                                XXX

Operating Expenses:
  Selling & Distribution                   (XXX)
  Administrative                           (XXX)
  Other Op. Expenses                       (XXX)
                                           ------
EBITDA                                      XXX

Depreciation & Amortization                (XXX)
                                           ------
EBIT (Operating Profit)                     XXX

Finance Costs                               (XXX)
Other Income / (Expense)                     XXX
                                           ------
Profit Before Tax                           XXX

Income Tax Expense                          (XXX)
                                           ------
NET PROFIT FOR THE YEAR                     XXX

Other Comprehensive Income:
  Items not to be reclassified:
    Remeasurement of DB pensions            XXX
  Items that may be reclassified:
    Foreign exchange differences             XXX
                                           ------
Other Comprehensive Income                  XXX
                                           ------
TOTAL COMPREHENSIVE INCOME                  XXX

Earnings Per Share (EPS)                    XXX
```

### Key Notes to Financial Statements

**MFRS/IFRS requires:**

1. **Accounting Policies:**
   - Revenue recognition policy (IFRS 15 method)
   - Inventory valuation (FIFO/weighted avg)
   - Depreciation rates & useful lives
   - Lease policy (ROU recognition)
   - Foreign exchange treatment

2. **Critical Judgments & Estimates:**
   - ECL assumptions
   - Depreciation useful lives
   - Lease discount rates
   - Warranty provisions

3. **Financial Risk Disclosures (IFRS 7):**
   - Credit risk (ECL analysis)
   - Liquidity risk (debt maturity analysis)
   - Market risk (interest rate, FX sensitivity)

4. **Related Party Transactions:**
   - Identify related parties
   - Disclose transaction amounts & terms
   - Key management compensation

---

## Part 8: Specific Industry Considerations

### SaaS / Subscription Business

**Revenue Recognition (IFRS 15 - Over Time):**
```
Performance Obligation: Monthly access to software
Method: Time-elapsed allocation
Timing: Revenue each month as service provided

GL Pattern:
  Initial: Dr. Cash, Cr. Deferred Revenue
  Monthly: Dr. Deferred Revenue, Cr. Revenue
```

**Deferred Revenue (Contract Liability):**
- Appears on Balance Sheet as LIABILITY
- Reduces as revenue recognized monthly
- Disclosure: Contract performance obligations remaining

### Manufacturing / Inventory

**Inventory Valuation (IFRS 2 - Lower of Cost or NRV):**
```
Periodic inventory count:
- Cost = purchase cost + freight + labor
- NRV = selling price - completion costs - selling costs
- Obsolete inventory = write down to NRV
```

**Work-in-Progress (WIP) Allocation:**
```
Costs to allocate:
- Direct materials: RM XXX
- Direct labor: RM XXX
- Manufacturing overhead: RM XXX
- Allocation method: Standard costing or actual
```

### Financial Services / Banks

**Loan Portfolio IFRS 9 - ECL:**
```
Stages:
- Stage 1: Low-risk loans → 12-month ECL
- Stage 2: Payment 30+ days late → Lifetime ECL
- Stage 3: Default (90+ days) → Specific provision + loss

Disclosures: Loan aging, default rates, coverage ratio
```

---

## Quick Reference Tables

### IFRS Standards Summary

| Standard | Topic | Key Requirement |
|----------|-------|-----------------|
| **IFRS 15** | Revenue | Recognize when control transfers |
| **IFRS 16** | Leases | ROU asset + liability for all leases |
| **IFRS 9** | Financial Instruments | Fair value or amortized cost; ECL impairment |
| **IFRS 2** | Inventory | Lower of cost or NRV |
| **IAS 16** | Fixed Assets | Depreciation over useful life |
| **MFRS 112** | Taxes | Deferred tax for timing differences |
| **IFRS 7** | Risk Disclosures | Credit, liquidity, market risk |
| **IFRS 8** | Segments | Report revenues by operating segment |

---

## Common GL Mistakes

❌ **Mistake 1:** Post revenue on cash receipt (violates accrual basis)
✅ **Correct:** Post revenue when obligation satisfied (IFRS 15)

❌ **Mistake 2:** Don't calculate ECL allowance (violates IFRS 9)
✅ **Correct:** Calculate and update ECL estimate each period

❌ **Mistake 3:** Capitalize minor repairs as fixed assets
✅ **Correct:** Expense repairs; capitalize only replacements with future benefit

❌ **Mistake 4:** Don't reverse accruals in next period
✅ **Correct:** Reverse accrual, then post actual (better reconciliation)

❌ **Mistake 5:** Post lease payments as operating expense only
✅ **Correct:** ROU depreciation + lease interest + principal (IFRS 16)
