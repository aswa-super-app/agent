---
name: schema-generator
description: Automated database schema generation from natural language domain descriptions. Outputs complete Prisma, SQL, or Drizzle schemas with relationships, indexes, audit trails, and industry-specific patterns. Triggers on generate schema, create schema, database model, data model, ERD, entity relationship, prisma schema, sql schema.
allowed-tools: Read, Write, Edit, Glob, Grep, Bash
---

# Schema Generator

> Generate production-ready database schemas from domain descriptions.

---

## How It Works

**Input:** Natural language domain description or entity list
**Output:** Complete schema in Prisma, raw SQL, or Drizzle ORM format

---

## Generation Process

### Step 1: Identify Entities

Extract all nouns that represent **persistent data objects:**

```
Domain: "Insurance brokerage managing policies, clients, claims, and commissions"

Entities found:
  → Client
  → Policy
  → Claim
  → Commission
  → Agent/Broker (implied)
```

**Rules:**
- Each entity = 1 table
- Skip transient/computed concepts (they're queries, not tables)
- Ask user if entity boundary is unclear

### Step 2: Define Relationships

For every pair of entities, determine:

| Question | Result |
|----------|--------|
| Can A exist without B? | If no → required relation |
| Can A have many B? | One-to-many |
| Can B have many A? | Many-to-many (needs junction table) |
| Is B an extension of A? | One-to-one |
| Does A own B? | Cascade delete |
| Does A reference B? | Set null or restrict |

**Relationship Notation:**
```
Client 1──* Policy        (one client has many policies)
Policy 1──* Claim          (one policy has many claims)
Policy *──1 Agent          (many policies sold by one agent)
Policy *──* Coverage       (many-to-many via junction)
```

### Step 3: Define Fields Per Entity

**Every entity gets these baseline fields:**

```prisma
id          String   @id @default(cuid())   // or uuid()
createdAt   DateTime @default(now())
updatedAt   DateTime @updatedAt
```

**Then add domain-specific fields using this type mapping:**

| Domain Concept | Database Type | Prisma Type | Notes |
|----------------|--------------|-------------|-------|
| Name, title, label | VARCHAR(255) | String | |
| Description, notes | TEXT | String | |
| Email | VARCHAR(255) | String | Add @unique if login identifier |
| Phone | VARCHAR(20) | String | Store with country code |
| Money/currency | DECIMAL(15,2) | Decimal | Never use Float for money |
| Percentage | DECIMAL(5,4) | Decimal | Store as 0.0000–1.0000 |
| Date only | DATE | DateTime @db.Date | No time component |
| Date + time | TIMESTAMPTZ | DateTime | Always with timezone |
| Boolean flag | BOOLEAN | Boolean | Default false unless specified |
| Status/enum | ENUM | enum | Define explicit values |
| JSON/flexible | JSONB | Json | Use sparingly; prefer typed fields |
| File reference | VARCHAR(500) | String | Store URL/path, not binary |
| Count/quantity | INTEGER | Int | |
| Large number | BIGINT | BigInt | For IDs from external systems |

### Step 4: Apply Standard Patterns

#### Pattern: Soft Delete
```prisma
model Entity {
  // ... fields
  deletedAt  DateTime?
  isActive   Boolean   @default(true)
}
```

#### Pattern: Audit Trail
```prisma
model AuditLog {
  id         String   @id @default(cuid())
  entityType String   // "Policy", "Claim", etc.
  entityId   String
  action     String   // "CREATE", "UPDATE", "DELETE"
  changes    Json     // { field: { old: x, new: y } }
  userId     String
  user       User     @relation(fields: [userId], references: [id])
  ipAddress  String?
  createdAt  DateTime @default(now())

  @@index([entityType, entityId])
  @@index([userId])
  @@index([createdAt])
}
```

#### Pattern: Multi-Tenancy
```prisma
model Entity {
  // ... fields
  tenantId   String
  tenant     Tenant  @relation(fields: [tenantId], references: [id])

  @@index([tenantId])
}
```

#### Pattern: Status Machine
```prisma
enum PolicyStatus {
  DRAFT
  PENDING_APPROVAL
  ACTIVE
  SUSPENDED
  CANCELLED
  EXPIRED
  LAPSED
}

model Policy {
  // ... fields
  status     PolicyStatus @default(DRAFT)
  
  @@index([status])
}
```

#### Pattern: Address (Reusable Embedded)
```prisma
// Option A: Separate table (normalized)
model Address {
  id         String  @id @default(cuid())
  line1      String
  line2      String?
  city       String
  state      String
  postcode   String
  country    String  @default("MY")
  
  // Polymorphic: can belong to Client, Agent, Company
  entityType String
  entityId   String
  
  @@index([entityType, entityId])
}

// Option B: Inline fields (denormalized, simpler)
model Client {
  // ... other fields
  addressLine1  String?
  addressLine2  String?
  addressCity   String?
  addressState  String?
  addressPostcode String?
  addressCountry  String  @default("MY")
}
```

#### Pattern: Document/File Attachment
```prisma
model Document {
  id          String   @id @default(cuid())
  fileName    String
  fileUrl     String
  fileSize    Int
  mimeType    String
  entityType  String   // "Policy", "Claim"
  entityId    String
  uploadedBy  String
  createdAt   DateTime @default(now())

  @@index([entityType, entityId])
}
```

#### Pattern: Versioned Records
```prisma
model PolicyVersion {
  id          String   @id @default(cuid())
  policyId    String
  policy      Policy   @relation(fields: [policyId], references: [id])
  version     Int
  data        Json     // Snapshot of policy at this version
  changedBy   String
  createdAt   DateTime @default(now())

  @@unique([policyId, version])
  @@index([policyId])
}
```

#### Pattern: Tags/Labels
```prisma
model Tag {
  id       String    @id @default(cuid())
  name     String    @unique
  color    String?
  entities EntityTag[]
}

model EntityTag {
  id         String @id @default(cuid())
  tagId      String
  tag        Tag    @relation(fields: [tagId], references: [id])
  entityType String
  entityId   String

  @@unique([tagId, entityType, entityId])
  @@index([entityType, entityId])
}
```

#### Pattern: Comments/Notes
```prisma
model Comment {
  id         String   @id @default(cuid())
  content    String
  entityType String
  entityId   String
  authorId   String
  author     User     @relation(fields: [authorId], references: [id])
  parentId   String?  // For threaded replies
  parent     Comment? @relation("Replies", fields: [parentId], references: [id])
  replies    Comment[] @relation("Replies")
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  @@index([entityType, entityId])
  @@index([authorId])
}
```

### Step 5: Add Indexes

**Index every:**
- Foreign key (Prisma does this automatically for @relation fields)
- Field used in WHERE clauses
- Field used in ORDER BY
- Field used in GROUP BY or aggregation
- Status/enum fields (for filtered queries)
- Date fields used for range queries

**Composite indexes for common query patterns:**
```prisma
model Policy {
  // ... fields

  // "Find active policies for a client"
  @@index([clientId, status])
  
  // "Find policies expiring this month"
  @@index([expiryDate, status])
  
  // "Search policies by number"
  @@index([policyNumber])
}
```

### Step 6: Output Format

Generate the complete schema in the requested format.

---

## Industry Templates

### Insurance Brokerage

```prisma
// ─── ENUMS ──────────────────────────────────────────────

enum ClientType {
  INDIVIDUAL
  CORPORATE
}

enum PolicyStatus {
  DRAFT
  QUOTATION
  PENDING_UW
  ACTIVE
  ENDORSED
  CANCELLED
  EXPIRED
  LAPSED
}

enum ClaimStatus {
  NOTIFIED
  REGISTERED
  UNDER_INVESTIGATION
  ASSESSED
  APPROVED
  PARTIAL_APPROVED
  DECLINED
  SETTLED
  CLOSED
  REOPENED
}

enum PaymentStatus {
  PENDING
  PAID
  PARTIAL
  OVERDUE
  REFUNDED
  WRITTEN_OFF
}

enum CommissionStatus {
  ACCRUED
  RECEIVABLE
  RECEIVED
  REVERSED
}

// ─── CORE ENTITIES ──────────────────────────────────────

model Client {
  id              String     @id @default(cuid())
  clientType      ClientType
  name            String
  idNumber        String?    // IC/Passport/Company Reg
  email           String?
  phone           String?
  dateOfBirth     DateTime?  @db.Date
  addressLine1    String?
  addressLine2    String?
  city            String?
  state           String?
  postcode        String?
  country         String     @default("MY")
  
  policies        Policy[]
  claims          Claim[]
  invoices        Invoice[]
  
  createdAt       DateTime   @default(now())
  updatedAt       DateTime   @updatedAt
  deletedAt       DateTime?

  @@index([name])
  @@index([email])
  @@index([idNumber])
}

model Insurer {
  id              String   @id @default(cuid())
  name            String
  code            String   @unique
  licenseNumber   String?
  contactEmail    String?
  contactPhone    String?
  isActive        Boolean  @default(true)
  
  policies        Policy[]
  products        Product[]
  
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
}

model Product {
  id              String   @id @default(cuid())
  name            String
  code            String
  lineOfBusiness  String   // MOTOR, FIRE, MARINE, LIFE, etc.
  insurerId       String
  insurer         Insurer  @relation(fields: [insurerId], references: [id])
  commissionRate  Decimal  @db.Decimal(5, 4) // e.g., 0.1500 = 15%
  isActive        Boolean  @default(true)
  
  policies        Policy[]
  
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  @@unique([insurerId, code])
  @@index([lineOfBusiness])
}

model Agent {
  id              String   @id @default(cuid())
  name            String
  licenseNumber   String?
  email           String?
  phone           String?
  commissionSplit Decimal  @db.Decimal(5, 4) // Agent's share of commission
  isActive        Boolean  @default(true)
  
  policies        Policy[]
  commissions     Commission[]
  
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  @@index([licenseNumber])
}

model Policy {
  id              String       @id @default(cuid())
  policyNumber    String       @unique
  status          PolicyStatus @default(DRAFT)
  
  clientId        String
  client          Client       @relation(fields: [clientId], references: [id])
  insurerId       String
  insurer         Insurer      @relation(fields: [insurerId], references: [id])
  productId       String
  product         Product      @relation(fields: [productId], references: [id])
  agentId         String?
  agent           Agent?       @relation(fields: [agentId], references: [id])
  
  inceptionDate   DateTime     @db.Date
  expiryDate      DateTime     @db.Date
  sumInsured      Decimal      @db.Decimal(15, 2)
  grossPremium    Decimal      @db.Decimal(15, 2)
  netPremium      Decimal      @db.Decimal(15, 2)
  stampDuty       Decimal      @db.Decimal(10, 2) @default(0)
  serviceTax      Decimal      @db.Decimal(10, 2) @default(0)
  totalPremium    Decimal      @db.Decimal(15, 2)
  
  riskDetails     Json?        // Flexible risk-specific fields
  specialTerms    String?
  
  claims          Claim[]
  endorsements    Endorsement[]
  commissions     Commission[]
  invoices        Invoice[]
  
  createdAt       DateTime     @default(now())
  updatedAt       DateTime     @updatedAt
  deletedAt       DateTime?

  @@index([clientId, status])
  @@index([insurerId])
  @@index([agentId])
  @@index([expiryDate, status])
  @@index([policyNumber])
}

model Endorsement {
  id              String   @id @default(cuid())
  endorsementNo   String   @unique
  policyId        String
  policy          Policy   @relation(fields: [policyId], references: [id])
  effectiveDate   DateTime @db.Date
  description     String
  premiumChange   Decimal  @db.Decimal(15, 2) // Positive = additional, negative = return
  
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  @@index([policyId])
}

model Claim {
  id              String      @id @default(cuid())
  claimNumber     String      @unique
  status          ClaimStatus @default(NOTIFIED)
  
  policyId        String
  policy          Policy      @relation(fields: [policyId], references: [id])
  clientId        String
  client          Client      @relation(fields: [clientId], references: [id])
  
  dateOfLoss      DateTime    @db.Date
  dateNotified    DateTime    @db.Date
  causeOfLoss     String
  description     String
  estimatedAmount Decimal     @db.Decimal(15, 2)
  reserveAmount   Decimal     @db.Decimal(15, 2) @default(0)
  settledAmount   Decimal?    @db.Decimal(15, 2)
  deductible      Decimal     @db.Decimal(15, 2) @default(0)
  
  adjusterName    String?
  adjusterReport  String?
  declineReason   String?
  
  payments        ClaimPayment[]
  
  createdAt       DateTime    @default(now())
  updatedAt       DateTime    @updatedAt

  @@index([policyId])
  @@index([clientId])
  @@index([status])
  @@index([dateOfLoss])
}

model ClaimPayment {
  id              String   @id @default(cuid())
  claimId         String
  claim           Claim    @relation(fields: [claimId], references: [id])
  amount          Decimal  @db.Decimal(15, 2)
  payee           String
  paymentDate     DateTime @db.Date
  paymentMethod   String
  reference       String?
  
  createdAt       DateTime @default(now())

  @@index([claimId])
}

model Commission {
  id              String           @id @default(cuid())
  status          CommissionStatus @default(ACCRUED)
  policyId        String
  policy          Policy           @relation(fields: [policyId], references: [id])
  agentId         String
  agent           Agent            @relation(fields: [agentId], references: [id])
  
  grossCommission Decimal          @db.Decimal(15, 2)
  agentShare      Decimal          @db.Decimal(15, 2)
  brokerShare     Decimal          @db.Decimal(15, 2)
  receivedDate    DateTime?        @db.Date
  
  createdAt       DateTime         @default(now())
  updatedAt       DateTime         @updatedAt

  @@index([policyId])
  @@index([agentId])
  @@index([status])
}

model Invoice {
  id              String        @id @default(cuid())
  invoiceNumber   String        @unique
  status          PaymentStatus @default(PENDING)
  
  clientId        String
  client          Client        @relation(fields: [clientId], references: [id])
  policyId        String?
  policy          Policy?       @relation(fields: [policyId], references: [id])
  
  issueDate       DateTime      @db.Date
  dueDate         DateTime      @db.Date
  subtotal        Decimal       @db.Decimal(15, 2)
  tax             Decimal       @db.Decimal(10, 2) @default(0)
  total           Decimal       @db.Decimal(15, 2)
  paidAmount      Decimal       @db.Decimal(15, 2) @default(0)
  balanceDue      Decimal       @db.Decimal(15, 2)
  
  items           InvoiceItem[]
  payments        Payment[]
  
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  @@index([clientId])
  @@index([policyId])
  @@index([status])
  @@index([dueDate, status])
}

model InvoiceItem {
  id              String  @id @default(cuid())
  invoiceId       String
  invoice         Invoice @relation(fields: [invoiceId], references: [id], onDelete: Cascade)
  description     String
  quantity        Int     @default(1)
  unitPrice       Decimal @db.Decimal(15, 2)
  amount          Decimal @db.Decimal(15, 2)

  @@index([invoiceId])
}

model Payment {
  id              String   @id @default(cuid())
  invoiceId       String
  invoice         Invoice  @relation(fields: [invoiceId], references: [id])
  amount          Decimal  @db.Decimal(15, 2)
  paymentDate     DateTime @db.Date
  paymentMethod   String   // BANK_TRANSFER, CHEQUE, CASH, CARD
  reference       String?
  
  createdAt       DateTime @default(now())

  @@index([invoiceId])
}
```

### SaaS Application

```prisma
enum SubscriptionStatus {
  TRIAL
  ACTIVE
  PAST_DUE
  CANCELLED
  EXPIRED
}

enum PlanInterval {
  MONTHLY
  YEARLY
}

model Tenant {
  id              String   @id @default(cuid())
  name            String
  slug            String   @unique
  domain          String?  @unique
  
  ownerId         String
  owner           User     @relation("TenantOwner", fields: [ownerId], references: [id])
  
  subscription    Subscription?
  members         TenantMember[]
  
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  @@index([slug])
}

model User {
  id              String         @id @default(cuid())
  email           String         @unique
  name            String
  avatarUrl       String?
  passwordHash    String
  emailVerified   Boolean        @default(false)
  
  ownedTenants    Tenant[]       @relation("TenantOwner")
  memberships     TenantMember[]
  sessions        Session[]
  
  createdAt       DateTime       @default(now())
  updatedAt       DateTime       @updatedAt
  deletedAt       DateTime?
}

model TenantMember {
  id         String   @id @default(cuid())
  tenantId   String
  tenant     Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  userId     String
  user       User     @relation(fields: [userId], references: [id])
  role       String   @default("member") // owner, admin, member, viewer
  
  createdAt  DateTime @default(now())

  @@unique([tenantId, userId])
}

model Plan {
  id              String         @id @default(cuid())
  name            String
  stripePriceId   String?
  interval        PlanInterval
  price           Decimal        @db.Decimal(10, 2)
  features        Json
  maxUsers        Int            @default(5)
  isActive        Boolean        @default(true)
  
  subscriptions   Subscription[]
}

model Subscription {
  id                  String             @id @default(cuid())
  tenantId            String             @unique
  tenant              Tenant             @relation(fields: [tenantId], references: [id])
  planId              String
  plan                Plan               @relation(fields: [planId], references: [id])
  status              SubscriptionStatus @default(TRIAL)
  stripeSubscriptionId String?
  currentPeriodStart  DateTime
  currentPeriodEnd    DateTime
  trialEndsAt         DateTime?
  cancelledAt         DateTime?
  
  createdAt           DateTime           @default(now())
  updatedAt           DateTime           @updatedAt

  @@index([status])
}

model Session {
  id           String   @id @default(cuid())
  userId       String
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  token        String   @unique
  ipAddress    String?
  userAgent    String?
  expiresAt    DateTime
  
  createdAt    DateTime @default(now())

  @@index([userId])
  @@index([token])
  @@index([expiresAt])
}
```

### E-Commerce

```prisma
enum OrderStatus {
  PENDING
  CONFIRMED
  PROCESSING
  SHIPPED
  DELIVERED
  CANCELLED
  REFUNDED
}

model Category {
  id         String     @id @default(cuid())
  name       String
  slug       String     @unique
  parentId   String?
  parent     Category?  @relation("CategoryTree", fields: [parentId], references: [id])
  children   Category[] @relation("CategoryTree")
  products   Product[]
  
  createdAt  DateTime   @default(now())
  updatedAt  DateTime   @updatedAt
}

model Product {
  id              String        @id @default(cuid())
  name            String
  slug            String        @unique
  description     String
  sku             String        @unique
  price           Decimal       @db.Decimal(15, 2)
  compareAtPrice  Decimal?      @db.Decimal(15, 2)
  cost            Decimal?      @db.Decimal(15, 2)
  quantity        Int           @default(0)
  isActive        Boolean       @default(true)
  
  categoryId      String?
  category        Category?     @relation(fields: [categoryId], references: [id])
  
  images          ProductImage[]
  variants        ProductVariant[]
  orderItems      OrderItem[]
  
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  @@index([categoryId])
  @@index([sku])
  @@index([slug])
  @@index([isActive])
}

model ProductImage {
  id         String  @id @default(cuid())
  productId  String
  product    Product @relation(fields: [productId], references: [id], onDelete: Cascade)
  url        String
  altText    String?
  position   Int     @default(0)

  @@index([productId])
}

model ProductVariant {
  id         String  @id @default(cuid())
  productId  String
  product    Product @relation(fields: [productId], references: [id], onDelete: Cascade)
  name       String  // "Red / Large"
  sku        String  @unique
  price      Decimal @db.Decimal(15, 2)
  quantity   Int     @default(0)

  @@index([productId])
}

model Customer {
  id         String   @id @default(cuid())
  email      String   @unique
  name       String
  phone      String?
  
  orders     Order[]
  addresses  CustomerAddress[]
  
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
}

model CustomerAddress {
  id         String   @id @default(cuid())
  customerId String
  customer   Customer @relation(fields: [customerId], references: [id], onDelete: Cascade)
  label      String   @default("Home")
  line1      String
  line2      String?
  city       String
  state      String
  postcode   String
  country    String   @default("MY")
  isDefault  Boolean  @default(false)

  @@index([customerId])
}

model Order {
  id              String      @id @default(cuid())
  orderNumber     String      @unique
  status          OrderStatus @default(PENDING)
  
  customerId      String
  customer        Customer    @relation(fields: [customerId], references: [id])
  
  subtotal        Decimal     @db.Decimal(15, 2)
  shippingCost    Decimal     @db.Decimal(10, 2) @default(0)
  tax             Decimal     @db.Decimal(10, 2) @default(0)
  discount        Decimal     @db.Decimal(10, 2) @default(0)
  total           Decimal     @db.Decimal(15, 2)
  
  shippingAddress Json
  billingAddress  Json?
  
  items           OrderItem[]
  
  createdAt       DateTime    @default(now())
  updatedAt       DateTime    @updatedAt

  @@index([customerId])
  @@index([status])
  @@index([orderNumber])
}

model OrderItem {
  id         String  @id @default(cuid())
  orderId    String
  order      Order   @relation(fields: [orderId], references: [id], onDelete: Cascade)
  productId  String
  product    Product @relation(fields: [productId], references: [id])
  name       String  // Snapshot at time of order
  sku        String
  quantity   Int
  unitPrice  Decimal @db.Decimal(15, 2)
  total      Decimal @db.Decimal(15, 2)

  @@index([orderId])
  @@index([productId])
}
```

### Accounting / GL

```prisma
enum AccountType {
  ASSET
  LIABILITY
  EQUITY
  REVENUE
  EXPENSE
}

enum JournalStatus {
  DRAFT
  POSTED
  REVERSED
}

model ChartOfAccount {
  id           String      @id @default(cuid())
  code         String      @unique  // "11100"
  name         String               // "Cash in Hand"
  accountType  AccountType
  parentId     String?
  parent       ChartOfAccount?  @relation("AccountTree", fields: [parentId], references: [id])
  children     ChartOfAccount[] @relation("AccountTree")
  isActive     Boolean     @default(true)
  isPostable   Boolean     @default(true) // false = header account only
  normalBalance String     @default("DEBIT") // DEBIT or CREDIT
  
  journalLines JournalLine[]
  
  createdAt    DateTime    @default(now())
  updatedAt    DateTime    @updatedAt

  @@index([code])
  @@index([accountType])
  @@index([parentId])
}

model FiscalPeriod {
  id           String   @id @default(cuid())
  name         String   // "January 2026"
  startDate    DateTime @db.Date
  endDate      DateTime @db.Date
  isClosed     Boolean  @default(false)
  closedBy     String?
  closedAt     DateTime?
  
  journals     JournalEntry[]
  
  createdAt    DateTime @default(now())

  @@unique([startDate, endDate])
  @@index([isClosed])
}

model JournalEntry {
  id              String        @id @default(cuid())
  journalNumber   String        @unique
  status          JournalStatus @default(DRAFT)
  periodId        String
  period          FiscalPeriod  @relation(fields: [periodId], references: [id])
  transactionDate DateTime      @db.Date
  description     String
  reference       String?       // Source document ref
  sourceType      String?       // "INVOICE", "PAYMENT", "MANUAL"
  sourceId        String?       // Link to originating document
  
  reversalOf      String?       // If this reverses another journal
  reversedBy      String?       // If another journal reversed this
  
  postedBy        String?
  postedAt        DateTime?
  
  lines           JournalLine[]
  
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  @@index([periodId])
  @@index([transactionDate])
  @@index([status])
  @@index([sourceType, sourceId])
}

model JournalLine {
  id           String         @id @default(cuid())
  journalId    String
  journal      JournalEntry   @relation(fields: [journalId], references: [id], onDelete: Cascade)
  accountId    String
  account      ChartOfAccount @relation(fields: [accountId], references: [id])
  description  String?
  debit        Decimal        @db.Decimal(15, 2) @default(0)
  credit       Decimal        @db.Decimal(15, 2) @default(0)
  
  @@index([journalId])
  @@index([accountId])
}
```

---

## Generation Checklist

Before finalizing any generated schema, verify:

- [ ] **Every entity has id, createdAt, updatedAt**
- [ ] **Money fields use Decimal(15,2)**, never Float
- [ ] **Percentage fields use Decimal(5,4)**, stored as 0.0000–1.0000
- [ ] **All foreign keys have @relation and @@index**
- [ ] **Unique constraints on natural keys** (email, policyNumber, orderNumber, sku)
- [ ] **Enums for status fields** with explicit values
- [ ] **Soft delete** (deletedAt) on entities that should not be hard-deleted
- [ ] **Composite indexes** for common query patterns
- [ ] **Cascade delete** only on true child entities (items of an order)
- [ ] **No circular required relations** (at least one side must be optional)
- [ ] **Date fields use @db.Date** when time is not needed
- [ ] **TIMESTAMPTZ** (DateTime) for all timestamp fields
- [ ] **Naming convention consistent**: camelCase fields, PascalCase models, SCREAMING_SNAKE enums

---

## SQL Output Option

When SQL output is requested instead of Prisma, translate using:

| Prisma | PostgreSQL |
|--------|-----------|
| `String` | `VARCHAR(255)` or `TEXT` |
| `Int` | `INTEGER` |
| `BigInt` | `BIGINT` |
| `Decimal @db.Decimal(15,2)` | `NUMERIC(15,2)` |
| `Boolean` | `BOOLEAN` |
| `DateTime` | `TIMESTAMPTZ` |
| `DateTime @db.Date` | `DATE` |
| `Json` | `JSONB` |
| `@id @default(cuid())` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `@default(now())` | `DEFAULT NOW()` |
| `@unique` | `UNIQUE` |
| `@@index([a, b])` | `CREATE INDEX idx_table_a_b ON table(a, b)` |
| `enum` | `CREATE TYPE enum_name AS ENUM (...)` |
| `@relation onDelete: Cascade` | `REFERENCES table(id) ON DELETE CASCADE` |
