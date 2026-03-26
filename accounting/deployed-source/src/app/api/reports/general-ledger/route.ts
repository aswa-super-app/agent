import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";

// General Ledger: all posted journal lines grouped by account, with running balance
// Supports ?account=, ?from=YYYY-MM-DD, ?to=YYYY-MM-DD
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const accountCode = searchParams.get("account");
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  const where: Record<string, unknown> = { status: "Posted" };
  if (from || to) {
    where.date = {};
    if (from) (where.date as Record<string, string>).gte = from;
    if (to) (where.date as Record<string, string>).lte = to;
  }

  const entries = serialize(await prisma.journalEntry.findMany({
    where: where as any,
    include: { lines: true },
    orderBy: { date: "asc" },
  }));

  // Collect all lines with their journal context
  interface GLLine {
    date: string;
    reference: string;
    description: string;
    accountCode: string;
    accountName: string;
    debit: number;
    credit: number;
  }

  const lines: GLLine[] = [];

  for (const je of entries) {
    for (const line of je.lines) {
      if (accountCode && line.accountCode !== accountCode) continue;
      lines.push({
        date: je.date,
        reference: je.reference,
        description: je.description,
        accountCode: line.accountCode,
        accountName: line.accountName,
        debit: line.debit || 0,
        credit: line.credit || 0,
      });
    }
  }

  // Group by account code
  const grouped: Record<string, { accountCode: string; accountName: string; lines: GLLine[]; totalDebit: number; totalCredit: number }> = {};

  for (const line of lines) {
    if (!grouped[line.accountCode]) {
      grouped[line.accountCode] = {
        accountCode: line.accountCode,
        accountName: line.accountName,
        lines: [],
        totalDebit: 0,
        totalCredit: 0,
      };
    }
    grouped[line.accountCode].lines.push(line);
    grouped[line.accountCode].totalDebit += line.debit;
    grouped[line.accountCode].totalCredit += line.credit;
  }

  // Sort accounts by code
  const accounts = Object.values(grouped).sort((a, b) => a.accountCode.localeCompare(b.accountCode));

  // Get account list for filter dropdown
  const accountList = await prisma.account.findMany({
    orderBy: { code: "asc" },
    select: { code: true, name: true },
  });

  return NextResponse.json({ accounts, accountList });
}
