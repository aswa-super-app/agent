import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";

// Bank-to-GL mapping
// MBB Operations → GL 1000 (Cash at Bank - Operations)
// RHB Client Trust → GL 1050 (Cash at Bank - Client Trust)
const BANK_GL_MAP: Record<string, string> = {
  MBB: "1000",
  RHB: "1050",
};

// Bank Reconciliation: compare GL cash account with bank statement lines
// Supports ?bank=MBB or ?bank=RHB (defaults to MBB)
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  try {
    const bankCode = (request.nextUrl.searchParams.get("bank") || "MBB").toUpperCase();
    const glCode = BANK_GL_MAP[bankCode] || "1000";

    // 1. Get all posted journal lines for the target Cash GL account
    const entries = serialize(await prisma.journalEntry.findMany({
      where: { status: "Posted" },
      include: { lines: true },
    }));

    interface GLCashEntry {
      date: string;
      reference: string;
      description: string;
      debit: number;
      credit: number;
    }

    const glEntries: GLCashEntry[] = [];
    let glBalance = 0;

    for (const je of entries) {
      for (const line of je.lines) {
        if (line.accountCode === glCode) {
          glEntries.push({
            date: je.date,
            reference: je.reference,
            description: je.description,
            debit: line.debit || 0,
            credit: line.credit || 0,
          });
          glBalance += (line.debit || 0) - (line.credit || 0);
        }
      }
    }
    glEntries.sort((a, b) => a.date.localeCompare(b.date));

    // 2. Get bank statement lines for the selected bank
    const allBankLines = serialize(await prisma.bankStatementLine.findMany());
    const bankLines = allBankLines
      .filter((d) => !d.bank || d.bank === bankCode)
      .sort((a, b) => (a.date || "").localeCompare(b.date || ""));

    let bankBalance = 0;
    for (const line of bankLines) {
      bankBalance += (line.deposit || 0) - (line.withdrawal || 0);
    }

    // 3. Auto-match by reference + amount
    const matchedGL = new Set<string>();
    const matchedBank = new Set<string>();

    for (const gl of glEntries) {
      for (const bl of bankLines) {
        if (matchedBank.has(bl.id)) continue;
        const bankRef = bl.reference || "";
        const bankAmt = (bl.deposit || 0) - (bl.withdrawal || 0);
        const glAmt = gl.debit - gl.credit;
        if (
          bankRef &&
          gl.reference &&
          bankRef === gl.reference &&
          Math.abs(bankAmt - glAmt) < 0.01
        ) {
          matchedGL.add(gl.reference);
          matchedBank.add(bl.id);
        }
      }
    }

    // 4. Build reconciliation
    const unmatchedGL = glEntries.filter((gl) => !matchedGL.has(gl.reference));
    const unmatchedBank = bankLines.filter((bl) => !matchedBank.has(bl.id));

    const outstandingDeposits = unmatchedGL
      .filter((gl) => gl.debit > 0)
      .map((gl) => ({ ...gl, amount: gl.debit }));

    const outstandingWithdrawals = unmatchedGL
      .filter((gl) => gl.credit > 0)
      .map((gl) => ({ ...gl, amount: gl.credit }));

    const bankOnlyItems = unmatchedBank.map((bl) => {
      return {
        date: bl.date || "",
        description: bl.description || "",
        reference: bl.reference || "",
        deposit: bl.deposit || 0,
        withdrawal: bl.withdrawal || 0,
      };
    });

    const totalOutDeposits = outstandingDeposits.reduce((s, d) => s + d.amount, 0);
    const totalOutWithdrawals = outstandingWithdrawals.reduce((s, d) => s + d.amount, 0);
    const totalBankOnly = bankOnlyItems.reduce((s, b) => s + b.deposit - b.withdrawal, 0);

    const adjustedBankBalance = bankBalance + totalOutDeposits - totalOutWithdrawals;
    const adjustedGLBalance = glBalance + totalBankOnly;

    const r = (n: number) => Math.round(n * 100) / 100;

    return NextResponse.json({
      bank: bankCode,
      glCode,
      glBalance: r(glBalance),
      bankBalance: r(bankBalance),
      adjustedBankBalance: r(adjustedBankBalance),
      adjustedGLBalance: r(adjustedGLBalance),
      difference: r(adjustedBankBalance - adjustedGLBalance),
      outstandingDeposits,
      outstandingWithdrawals,
      bankOnlyItems,
      glEntryCount: glEntries.length,
      bankLineCount: bankLines.length,
      matchedCount: matchedGL.size,
    });
  } catch (err) {
    console.error("Bank reconciliation error:", err);
    return NextResponse.json({ error: "Failed to generate reconciliation" }, { status: 500 });
  }
}
