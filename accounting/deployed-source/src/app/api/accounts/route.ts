import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { parseBody, createAccountSchema } from "@/lib/schemas";

// Default MPERS Chart of Accounts seed
const DEFAULT_ACCOUNTS: { code: string; name: string; type: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense"; subtype: string; isActive: boolean; description?: string }[] = [
  { code: "1000", name: "Cash at Bank - MBB Operations", type: "Asset", subtype: "Current Asset", isActive: true },
  { code: "1050", name: "Cash at Bank - RHB Client Trust", type: "Asset", subtype: "Current Asset", isActive: true },
  { code: "1100", name: "Accounts Receivable", type: "Asset", subtype: "Current Asset", isActive: true },
  { code: "1110", name: "Commission Receivable", type: "Asset", subtype: "Current Asset", description: "Commission due from Takaful Principals", isActive: true },
  { code: "1200", name: "Prepaid Expenses", type: "Asset", subtype: "Current Asset", isActive: true },
  { code: "1300", name: "SST Recoverable (Input Tax)", type: "Asset", subtype: "Current Asset", description: "Input tax on purchases — claimable against SST Payable", isActive: true },
  { code: "1500", name: "Property, Plant & Equipment", type: "Asset", subtype: "Non-Current Asset", isActive: true },
  { code: "1510", name: "Accumulated Depreciation", type: "Asset", subtype: "Non-Current Asset", isActive: true },
  { code: "2000", name: "Accounts Payable", type: "Liability", subtype: "Current Liability", isActive: true },
  { code: "2010", name: "Commission Payable - AA", type: "Liability", subtype: "Current Liability", description: "Commission payable to Authorized Advisers", isActive: true },
  { code: "2020", name: "Commission Payable - FAR", type: "Liability", subtype: "Current Liability", description: "Commission payable to Financial Adviser Representatives", isActive: true },
  { code: "2030", name: "BSC Payable", type: "Liability", subtype: "Current Liability", description: "Basic Service Commission held 1 year before release to adviser", isActive: true },
  { code: "2100", name: "Accrued Expenses", type: "Liability", subtype: "Current Liability", isActive: true },
  { code: "2200", name: "SST Payable", type: "Liability", subtype: "Current Liability", isActive: true },
  { code: "2300", name: "Client Trust Creditors", type: "Liability", subtype: "Current Liability", description: "FSA 2013 s84-86 — premiums/claims held in trust for clients", isActive: true },
  { code: "2500", name: "Long-term Borrowings", type: "Liability", subtype: "Non-Current Liability", isActive: true },
  { code: "3000", name: "Share Capital", type: "Equity", subtype: "Equity", isActive: true },
  { code: "3100", name: "Retained Earnings", type: "Equity", subtype: "Equity", isActive: true },
  { code: "4000", name: "Advisory Fee Income", type: "Revenue", subtype: "Operating Revenue", isActive: true },
  { code: "4100", name: "Commission Income", type: "Revenue", subtype: "Operating Revenue", isActive: true },
  { code: "4200", name: "Other Income", type: "Revenue", subtype: "Non-Operating Revenue", isActive: true },
  { code: "5000", name: "Salaries & Wages", type: "Expense", subtype: "Operating Expense", isActive: true },
  { code: "5010", name: "Commission Expense - AA", type: "Expense", subtype: "Cost of Revenue", description: "Commission paid to Authorized Advisers (COGS)", isActive: true },
  { code: "5020", name: "Commission Expense - FAR", type: "Expense", subtype: "Cost of Revenue", description: "Commission paid to Financial Adviser Representatives (COGS)", isActive: true },
  { code: "5100", name: "Rent Expense", type: "Expense", subtype: "Operating Expense", isActive: true },
  { code: "5200", name: "Utilities Expense", type: "Expense", subtype: "Operating Expense", isActive: true },
  { code: "5300", name: "Depreciation Expense", type: "Expense", subtype: "Operating Expense", isActive: true },
  { code: "5400", name: "Professional Fees", type: "Expense", subtype: "Operating Expense", isActive: true },
  { code: "5500", name: "Marketing & Advertising", type: "Expense", subtype: "Operating Expense", isActive: true },
  { code: "5600", name: "Travel & Entertainment", type: "Expense", subtype: "Operating Expense", isActive: true },
  { code: "5700", name: "Insurance Expense", type: "Expense", subtype: "Operating Expense", isActive: true },
  { code: "5800", name: "Office Supplies", type: "Expense", subtype: "Operating Expense", isActive: true },
  { code: "5900", name: "Bank Charges", type: "Expense", subtype: "Operating Expense", isActive: true },
  { code: "6000", name: "Tax Expense", type: "Expense", subtype: "Tax", isActive: true },
];

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  let accounts = await prisma.account.findMany({ orderBy: { code: "asc" } });

  // Auto-seed if empty
  if (accounts.length === 0) {
    await prisma.account.createMany({ data: DEFAULT_ACCOUNTS });
    accounts = await prisma.account.findMany({ orderBy: { code: "asc" } });
  }

  return NextResponse.json(serialize(accounts));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const parsed = parseBody(createAccountSchema, body);
  if (!parsed.success) return parsed.response;
  const { code, name, type, subtype, description } = parsed.data;

  // Check duplicate code
  const existing = await prisma.account.findUnique({ where: { code } });
  if (existing) {
    return NextResponse.json({ error: `Account code ${code} already exists` }, { status: 409 });
  }

  const account = await prisma.account.create({
    data: { code, name, type, subtype, description: description || "" },
  });

  await logAudit("accounts", account.id, "create", undefined, account as unknown as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json(serialize(account), { status: 201 });
}
