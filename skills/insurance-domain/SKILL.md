---
name: insurance-domain
description: Comprehensive insurance domain knowledge covering general insurance, life insurance, takaful, and reinsurance. Malaysian market focus (BNM-regulated) with global principles. Product specifications, premium calculations, claims procedures, regulatory frameworks, and takaful models.
allowed-tools: Read, Glob, Grep
---

# Insurance Domain - Reference Knowledge Base

> Complete reference for insurance operations: general, life, takaful, and reinsurance with Malaysian regulatory context.

---

## Part 1: General Insurance Products

### Motor Insurance (Malaysia)

**Product Types:**

| Type | Coverage | Premium Basis |
|------|----------|---------------|
| **Comprehensive** | Own damage + third-party injury/property + theft + fire | Sum insured + engine cc |
| **Third Party, Fire & Theft** | Third-party + fire + theft (no own damage) | Lower premium |
| **Third Party Only** | Third-party bodily injury + property damage only | Lowest premium, statutory minimum |

**Key Features:**
- **No-Claim Discount (NCD):** 25% → 30% → 38.33% → 45% → 55% (5 tiers, claim-free years)
- **Agreed Value vs. Market Value:** Agreed = fixed payout at total loss; Market = current market value at time of loss
- **Excess/Deductible:** First RM400 (standard) borne by policyholder; young/inexperienced driver excess additional
- **Named Driver:** Only listed drivers covered; unnamed driver = breach of warranty
- **Extensions:** Windscreen, flood/storm/tempest, special perils, legal liability to passengers, strike/riot

**Motor Claims Process:**
```
1. Accident occurs → Police report within 24 hours (if injury/death/third-party)
2. Lodge claim with insurer within 7 days
3. Insurer inspects vehicle (panel workshop or independent adjuster)
4. Repair authorized (panel workshop = cashless; non-panel = reimbursement)
5. Betterment deduction (if old parts replaced with new)
6. NCD impact: Claim made = NCD reset to 0% at next renewal
7. Knock-for-knock (KFK): Each insurer pays own insured's claim, settle inter-insurer later
```

### Fire Insurance

**Product Types:**

| Type | Coverage | Scope |
|------|----------|-------|
| **Standard Fire** | Fire, lightning, domestic explosion | Named perils only |
| **Industrial All Risks (IAR)** | All risks except specifically excluded | Broader, "all risks" basis |
| **Houseowner** | Building structure | Residential |
| **Householder** | Contents inside building | Residential |
| **Business Interruption (BI)** | Loss of profit due to insured peril | Add-on to fire policy |

**Sum Insured Determination:**
```
Building: Replacement/Reinstatement Value
  = Cost to rebuild the same building at today's prices
  ≠ Market value (which includes land)
  
Contents: Replacement Value
  = Cost to replace with similar kind and quality

Average Clause (Co-insurance):
  If sum insured < actual value → policyholder bears proportional share
  
  Example:
    Actual value: RM1,000,000
    Sum insured: RM600,000 (60% of value)
    Loss: RM200,000
    
    Claim paid = Loss × (Sum Insured ÷ Value)
    = RM200,000 × (600,000 ÷ 1,000,000)
    = RM120,000 (policyholder bears RM80,000)
    
  Lesson: Always insure to full replacement value
```

### Marine Insurance

**Types:**

| Type | Covers | Basis |
|------|--------|-------|
| **Marine Cargo** | Goods in transit (sea/air/land) | Per shipment or annual (open cover) |
| **Marine Hull** | Vessel/ship itself | Annual, per vessel |
| **Freight** | Loss of freight earnings | Per voyage |
| **Marine Liability** | P&I Club (Protection & Indemnity) | Mutual, annual |

**Institute Cargo Clauses:**

| Clause | Coverage Level | Covers |
|--------|---------------|--------|
| **ICC (A)** | All risks | All perils except exclusions (broadest) |
| **ICC (B)** | Named perils (broad) | Fire, explosion, vessel sinking, earthquake, washing overboard |
| **ICC (C)** | Named perils (basic) | Fire, explosion, vessel sinking, collision, jettison |

### Liability Insurance

**Types:**

| Product | Covers | Typical Insured |
|---------|--------|----------------|
| **Public Liability** | Third-party bodily injury/property damage from business operations | Retail, F&B, construction |
| **Product Liability** | Injury/damage caused by defective products | Manufacturers, distributors |
| **Professional Indemnity (PI)** | Negligent advice/service causing financial loss | Doctors, lawyers, accountants, engineers |
| **Directors & Officers (D&O)** | Personal liability of directors for management decisions | Listed companies, large corporations |
| **Employers Liability** | Employee injury beyond SOCSO coverage | All employers |
| **Cyber Liability** | Data breach, cyber attack, business interruption | Tech companies, any business with data |

### Engineering Insurance

| Product | Covers | When Used |
|---------|--------|-----------|
| **Contractors All Risks (CAR)** | Construction works, materials, third-party damage | During construction period |
| **Erection All Risks (EAR)** | Machinery/plant erection and installation | Installation projects |
| **Machinery Breakdown** | Sudden mechanical/electrical failure | Operating plant/machinery |
| **Boiler & Pressure Vessel** | Explosion of boilers/pressure equipment | Industrial operations |
| **Electronic Equipment** | IT/electronic equipment damage | Offices, data centers |

---

## Part 2: Life Insurance Products

### Term Life Insurance

```
Structure:
  - Pure protection (no cash value)
  - Pays sum assured on death within term
  - Cheapest form of life coverage
  - Renewable or convertible options

Premium Factors:
  - Age (primary factor — mortality increases with age)
  - Gender (females live longer → lower premiums)
  - Smoking status (smoker rates 50-100% higher)
  - Occupation (hazardous = higher rates)
  - Health (medical underwriting required for large sums)
  - Sum assured (higher = higher premium)
  - Term length (longer = higher annual premium)
```

### Whole Life Insurance

```
Structure:
  - Lifetime coverage (to age 99/100)
  - Cash value accumulates over time
  - Participating (with bonus) or non-participating
  - Higher premium than term life
  
Components:
  Mortality cost + savings + expense loading = premium
  Cash value = accumulated savings - surrender charges
  
  Bonuses (participating policies):
  - Reversionary bonus: Declared annually, added to sum assured
  - Terminal bonus: Declared at claim/maturity, not guaranteed
```

### Endowment

```
Structure:
  - Fixed term (10/15/20/25 years)
  - Pays sum assured at death OR maturity (whichever first)
  - Savings + protection combined
  - Higher premium than whole life
  
Maturity Value:
  = Sum Assured + Accumulated Bonuses + Terminal Bonus (if any)
  
Example:
  Sum Assured: RM100,000
  Term: 20 years
  Annual Premium: RM4,500
  
  If survive to maturity:
    Payout = RM100,000 + RM45,000 (bonuses) = RM145,000
  
  If death during term:
    Payout = RM100,000 + Accrued bonuses to date
```

### Investment-Linked Plan (ILP)

```
Structure:
  - Premium split into protection + investment
  - Protection: Mortality charges deducted from units
  - Investment: Units allocated to chosen funds
  - Fund value fluctuates with market performance
  
Unit Allocation:
  Gross Premium → Less: Deductions → Net Investment
  
  Deductions:
  - Fund management charge: 1.5% p.a. of fund value
  - Mortality charges: Increases with age (deducted monthly)
  - Policy fee: Fixed monthly amount
  - Top-up charges: % of additional investment
  
Fund Options:
  - Equity fund (higher risk/return)
  - Bond fund (moderate risk/return)
  - Money market fund (low risk/return)
  - Balanced fund (mixed)
  - Shariah-compliant funds (for takaful ILP)
  
BNM Requirement:
  - Benefit Illustration (BI) must show projections at 5% and 8% assumed returns
  - Must disclose all charges clearly
  - Free-look period: 15 days to cancel with full refund
```

### Common Life Insurance Riders

| Rider | Benefit | Trigger |
|-------|---------|---------|
| **Critical Illness (CI)** | Lump sum on diagnosis of listed CI (36 conditions per LIAM standard) | Diagnosis + survival period |
| **Total & Permanent Disability (TPD)** | Lump sum if permanently disabled | Cannot perform any occupation |
| **Waiver of Premium** | Premiums waived if disabled/CI | Disability or CI diagnosis |
| **Hospital Income** | Daily cash benefit during hospitalization | Hospital admission |
| **Accidental Death & Dismemberment (AD&D)** | Additional payout for accidental death/loss of limb | Accident |
| **Payor Benefit** | Waives premium if payor (parent) dies/disabled | For child policies |

---

## Part 3: Takaful

### Principles of Takaful

| Principle | Description |
|-----------|-------------|
| **Ta'awun** | Mutual assistance — participants help each other |
| **Tabarru'** | Voluntary donation to shared fund for claims |
| **Gharar** | Excessive uncertainty prohibited (mitigated by tabarru' structure) |
| **Riba** | Interest prohibited (investments must be Shariah-compliant) |
| **Maisir** | Gambling element prohibited (no speculative gains) |

### Takaful Operational Models

**Wakalah Model (Agency):**
```
Participant pays Contribution
  ├─ Wakalah Fee (upfront %) → Takaful Operator (for management services)
  └─ Remainder → Participant's Fund
       ├─ Tabarru' (risk fund) → For claims
       └─ Participant's Account → Savings/investment
       
Surplus in Tabarru' fund:
  → Distributed to participants (proportional to contribution)
  → Operator does NOT share surplus (pure wakalah)
```

**Mudharabah Model (Profit-Sharing):**
```
Participant pays Contribution
  └─ All goes to → Participant's Fund
       ├─ Tabarru' → Claims fund
       └─ Investment → Operator manages
       
Investment Profit:
  → Shared between operator & participants (agreed ratio, e.g., 60:40)
  
Surplus in Tabarru':
  → Shared between operator & participants (agreed ratio)
```

**Hybrid (Wakalah + Mudharabah) — Most Common in Malaysia:**
```
Participant pays Contribution
  ├─ Wakalah Fee → Operator (management services)
  └─ Net Contribution → Participant's Fund
       ├─ Tabarru' → Risk fund
       └─ Savings/Investment → Operator invests
       
Wakalah fee: Covers operator's expenses (agreed %)
Investment profit: Shared per Mudharabah (e.g., 70:30 participant:operator)
Tabarru' surplus: Shared with participants only (operator does not take)
```

### Takaful Products (Malaysia)

| Category | Products |
|----------|----------|
| **Family Takaful** | Term coverage, education plan, retirement plan, mortgage takaful, medical takaful |
| **General Takaful** | Motor takaful, fire takaful, marine takaful, engineering takaful |
| **Group Takaful** | Group term, group medical, group PA |
| **Investment-Linked Takaful** | Similar to ILP but Shariah-compliant funds |

### Shariah Governance

- **Shariah Committee:** Every takaful operator must have Shariah advisory committee (BNM requirement)
- **Product Approval:** All products must obtain Shariah committee approval before launch
- **Investment Screening:** Shariah-compliant securities only (no alcohol, gambling, conventional banking, pork, tobacco beyond threshold)
- **Purification:** Non-compliant investment income must be channeled to charity
- **Surplus Distribution:** Must follow approved model (wakalah, mudharabah, or hybrid)

---

## Part 4: Reinsurance Reference

### Treaty Proportional — Quota Share

```
Agreement: Insurer cedes fixed % of all risks to reinsurer

Example:
  Quota Share: 30% cession
  Policy: Sum Insured RM1,000,000, Premium RM10,000
  
  Insurer retains:
    70% of risk = RM700,000
    70% of premium = RM7,000
    100% of claims handling
  
  Reinsurer receives:
    30% of risk = RM300,000
    30% of premium = RM3,000
    Pays 30% of every claim
  
  Ceding commission: Reinsurer pays insurer ~30-35% of ceded premium
  (Compensates insurer for acquisition costs)
```

### Treaty Proportional — Surplus

```
Agreement: Insurer cedes amount exceeding retention, up to treaty capacity

Example:
  Retention: RM500,000
  Surplus Treaty: 5 lines (5 × RM500,000 = RM2,500,000 capacity)
  
  Policy A: Sum Insured RM500,000
    → 100% retained (within retention)
    → No cession
  
  Policy B: Sum Insured RM2,000,000
    → Insurer retains: RM500,000 (25%)
    → Surplus treaty: RM1,500,000 (75%)
    → Premium split: 25% insurer, 75% reinsurer
    → Claims split: 25:75
  
  Policy C: Sum Insured RM4,000,000
    → Insurer retains: RM500,000 (12.5%)
    → Surplus treaty: RM2,500,000 (62.5%)
    → Excess: RM1,000,000 (25%) → Second surplus or facultative
```

### Treaty Non-Proportional — Excess of Loss (XL)

```
Agreement: Reinsurer pays when loss exceeds deductible (priority)

Per-Risk XL:
  Priority: RM1,000,000
  Limit: RM4,000,000 xs RM1,000,000
  
  Claim: RM3,500,000
    → Insurer pays: RM1,000,000 (priority)
    → Reinsurer pays: RM2,500,000 (within layer)
  
  Claim: RM6,000,000
    → Insurer pays: RM1,000,000 (priority)
    → Reinsurer pays: RM4,000,000 (layer limit)
    → Insurer pays: RM1,000,000 (above layer) → needs higher layer

Catastrophe XL:
  Priority: RM10,000,000 per event
  Limit: RM50,000,000 xs RM10,000,000
  
  Flood event: 500 motor claims totaling RM25,000,000
    → Insurer pays: RM10,000,000 (priority)
    → Cat XL reinsurer pays: RM15,000,000
```

### Retrocession

```
Reinsurer buying reinsurance from another reinsurer:
  Insurer → Reinsurer → Retrocessionaire

Used when:
  - Reinsurer's own retention is exceeded
  - Spreading global catastrophe exposure
  - Capital management
```

---

## Part 5: Malaysian Regulatory Framework

### Key Legislation

| Law | Scope |
|-----|-------|
| **Financial Services Act 2013 (FSA)** | Regulates conventional insurance |
| **Islamic Financial Services Act 2013 (IFSA)** | Regulates takaful |
| **AMLA 2001** | Anti-money laundering & counter-terrorism financing |
| **Motor Vehicles (Third-Party Risks) Act 1959** | Compulsory motor third-party |
| **Employees' Social Security Act 1969** | SOCSO (PERKESO) for employment injury |
| **Workmen's Compensation Act 1952** | For workers not covered by SOCSO |

### BNM Key Guidelines

| Guideline | Requirement |
|-----------|-------------|
| **Risk-Based Capital (RBC)** | Minimum Capital Adequacy Ratio (CAR): Individual = 130%, Supervisory = 100% |
| **Fit and Proper** | Directors, CEO, appointed actuary, Shariah committee must meet BNM criteria |
| **Market Conduct** | Fair treatment, suitability assessment, cooling-off period (15 days life/takaful) |
| **Claims Settlement** | Acknowledge claim within 14 days; settle within 14 days of agreement on quantum |
| **PHEI (Policy Holders' Expectations Index)** | Service quality benchmarks |
| **Investment Limits** | Restrictions on asset allocation (equities, property, overseas) |
| **Detariffication** | Motor and fire rates market-driven (since July 2017); pricing flexibility with BNM oversight |
| **Digital Insurance/Takaful** | Licensed digital insurers allowed (BNM sandbox → full license) |

### PIDM Protection

| Coverage | Limit |
|----------|-------|
| **Life Insurance benefits** | Up to RM500,000 per insured, per member |
| **General Insurance benefits** | Claims under eligible contracts |
| **Takaful benefits** | Up to RM500,000 per participant, per member |
| **Motor third-party** | Full amount (no cap) |

---

## Part 6: IFRS 17 / MFRS 17 — Insurance Contracts

### Measurement Models

**General Measurement Model (Building Block Approach / BBA):**
```
Liability = Best Estimate of Future Cash Flows
          + Risk Adjustment for non-financial risk
          + Contractual Service Margin (CSM)
          
CSM = Unearned profit; released to P&L over coverage period
Risk Adjustment = Compensation for uncertainty (explicit, disclosed)
```

**Premium Allocation Approach (PAA):**
```
Simplified model for short-duration contracts (≤ 12 months)
  = Unearned premium - claims incurred
  
Applicable to: Most general insurance (motor, fire, marine)
Similar to current unearned premium reserve approach
```

**Variable Fee Approach (VFA):**
```
For insurance contracts with direct participation features
  = Policyholder share of underlying items - variable fee to entity
  
Applicable to: Investment-linked, participating life policies
```

### IFRS 17 Key Concepts

| Concept | Description |
|---------|-------------|
| **Contractual Service Margin (CSM)** | Future profit not yet earned; released as services provided |
| **Risk Adjustment** | Entity's required compensation for bearing risk uncertainty |
| **Fulfilment Cash Flows** | PV of expected premiums, claims, expenses, adjusted for risk |
| **Insurance Revenue** | No longer = premiums received; = release of CSM + risk adjustment + expected claims |
| **Annual Cohorts** | Contracts grouped by year of issue (no mixing old and new) |
| **Onerous Contracts** | Loss-making groups recognized immediately in P&L |

---

## Part 7: Key Calculations Reference

### Loss Ratio

```
Loss Ratio = (Claims Incurred ÷ Earned Premium) × 100%

Example:
  Earned Premium: RM10,000,000
  Claims Incurred: RM6,500,000
  Loss Ratio = 65%
  
Benchmark:
  < 60% = Profitable
  60-75% = Acceptable
  > 75% = Underwriting loss likely (after expenses)
```

### Combined Ratio

```
Combined Ratio = Loss Ratio + Expense Ratio

Expense Ratio = (Underwriting Expenses ÷ Net Written Premium) × 100%

Example:
  Loss Ratio: 65%
  Expense Ratio: 30% (commission + management expenses)
  Combined Ratio = 95%
  
  < 100% = Underwriting profit
  > 100% = Underwriting loss (may still profit from investment income)
```

### Capital Adequacy Ratio (CAR) — BNM RBC

```
CAR = Total Capital Available ÷ Total Capital Required × 100%

Capital Required = f(Insurance Risk, Market Risk, Credit Risk, Operational Risk)

BNM Thresholds:
  Individual Target: ≥ 130%
  Supervisory Intervention: < 130%
  Minimum: ≥ 100%
  Below 100% → BNM may revoke license / require recapitalization
```

### Net Retention Ratio

```
Net Retention = (Net Premium ÷ Gross Premium) × 100%

Where:
  Net Premium = Gross Premium - Reinsurance Ceded

Example:
  Gross Premium: RM50,000,000
  Reinsurance Ceded: RM20,000,000
  Net Premium: RM30,000,000
  Retention Ratio: 60%
```

### Unearned Premium Reserve (UPR)

```
UPR = Premium × Unexpired Period ÷ Total Period

Example (monthly basis):
  Annual Premium: RM12,000
  Policy inception: 1 April
  Valuation date: 30 June
  
  Expired: 3 months (Apr, May, Jun)
  Unexpired: 9 months (Jul - Mar)
  
  UPR = RM12,000 × 9/12 = RM9,000

1/24th Method (for more precise UPR):
  Assumes premiums written mid-month
  January policy: 23/24 unearned at Jan 31
  February policy: 21/24 unearned at Jan 31... etc.
```

---

## Part 8: Insurance Terminology Glossary

| Term | Definition |
|------|-----------|
| **Actuary** | Professional who calculates insurance risks, premiums, and reserves using statistics |
| **Adjuster/Loss Adjuster** | Independent professional who investigates and assesses claims |
| **Adverse Selection** | Higher-risk individuals more likely to buy insurance |
| **Average Clause** | Reduces claim if sum insured < actual value (co-insurance penalty) |
| **Bordereaux** | Periodic reporting of ceded premiums/claims to reinsurer |
| **Burning Cost** | Historical loss experience used to rate reinsurance |
| **Cede/Cession** | Transfer portion of risk to reinsurer |
| **Cover Note** | Temporary evidence of insurance (before full policy issued) |
| **Deductible/Excess** | Amount borne by policyholder per claim |
| **Earned Premium** | Portion of premium corresponding to expired coverage period |
| **Ex Gratia** | Payment made without admission of liability |
| **First Loss** | Policy covering only a portion of total value (no average clause) |
| **FNOL** | First Notice of Loss (initial claim report) |
| **Fronting** | Licensed insurer issues policy but cedes most/all risk to reinsurer |
| **IBNR** | Incurred But Not Reported — reserves for claims that occurred but not yet notified |
| **Indemnity** | Principle of restoring insured to pre-loss financial position |
| **Material Fact** | Information that would influence a prudent insurer's decision |
| **Moral Hazard** | Risk from policyholder's character/behavior (fraud, arson) |
| **NCD** | No-Claim Discount — premium reduction for claim-free years |
| **Physical Hazard** | Risk from physical characteristics of insured property/person |
| **Proximate Cause** | The dominant/effective cause of the loss |
| **Retrocession** | Reinsurer buying reinsurance from another reinsurer |
| **Subrogation** | Insurer's right to recover from liable third party after paying claim |
| **Underwriting** | Process of evaluating and selecting risks for insurance |
| **UPR** | Unearned Premium Reserve |
| **Utmost Good Faith** | Both parties must disclose all material facts fully and honestly |
| **Warranty** | Condition in policy that must be strictly complied with |
| **Written Premium** | Total premium from policies issued in a period (earned + unearned) |
