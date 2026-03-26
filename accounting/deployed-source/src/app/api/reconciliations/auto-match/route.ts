import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { requireRole, isAuthError } from "@/lib/auth";
import { getGL } from "@/lib/gl";

// POST /api/reconciliations/auto-match — auto-match bank statement lines to journal lines
// Body: { bank: "MBB"|"RHB", year: number, month: number }
export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await req.json();
  const { bank, year, month } = body as { bank: string; year: number; month: number };

  if (!bank || !year || !month) {
    return NextResponse.json({ error: "bank, year, month required" }, { status: 400 });
  }
  if (!["MBB", "RHB"].includes(bank)) {
    return NextResponse.json({ error: "bank must be MBB or RHB" }, { status: 400 });
  }

  const [glRHBClientTrust, glMBBOperations] = await Promise.all([
    getGL("RHB_CLIENT_TRUST"),
    getGL("MBB_OPERATIONS"),
  ]);

  const periodStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const nextMonth = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;

  const cashGL = bank === "RHB" ? glRHBClientTrust : glMBBOperations;

  // Get unmatched bank statement lines for this bank and period
  const bankLines = serialize(await prisma.bankStatementLine.findMany({
    where: {
      bank: bank as any,
      matched: false,
      date: { gte: periodStart, lt: nextMonth },
    },
  }));

  // Get posted journal lines for the cash GL in this period
  const journalLines = serialize(await prisma.journalLine.findMany({
    where: {
      accountCode: cashGL,
      journal: {
        status: "Posted",
        date: { gte: periodStart, lt: nextMonth },
      },
    },
    include: { journal: { select: { reference: true, date: true } } },
  }));

  // Build lookup structures for journal lines
  const usedJournalLineIds = new Set<string>();

  interface MatchResult {
    bankLineId: string;
    journalLineId: string;
    journalRef: string;
    matchType: "reference" | "amount_date";
    bankAmount: number;
    journalAmount: number;
  }
  const matches: MatchResult[] = [];
  const unmatched: typeof bankLines = [];

  for (const bl of bankLines) {
    let matched = false;

    // Pass 1: exact reference match
    if (bl.reference) {
      for (const jl of journalLines) {
        if (usedJournalLineIds.has(jl.id)) continue;
        if (jl.journal.reference === bl.reference || jl.journal.reference.includes(bl.reference)) {
          const jeAmount = jl.debit - jl.credit;
          const bankAmount = bl.deposit - bl.withdrawal;
          // Amounts should be in the same direction (both positive or both negative within tolerance)
          if (Math.abs(Math.abs(jeAmount) - Math.abs(bankAmount)) < 0.01) {
            matches.push({
              bankLineId: bl.id,
              journalLineId: jl.id,
              journalRef: jl.journal.reference,
              matchType: "reference",
              bankAmount,
              journalAmount: jeAmount,
            });
            usedJournalLineIds.add(jl.id);
            matched = true;
            break;
          }
        }
      }
    }

    // Pass 2: amount + date proximity (±2 days)
    if (!matched) {
      const bankAmount = bl.deposit - bl.withdrawal;
      const blDate = new Date(bl.date).getTime();
      for (const jl of journalLines) {
        if (usedJournalLineIds.has(jl.id)) continue;
        const jeAmount = jl.debit - jl.credit;
        if (Math.abs(Math.abs(jeAmount) - Math.abs(bankAmount)) < 0.01) {
          const jlDate = new Date(jl.journal.date).getTime();
          const daysDiff = Math.abs(blDate - jlDate) / 86400000;
          if (daysDiff <= 2) {
            matches.push({
              bankLineId: bl.id,
              journalLineId: jl.id,
              journalRef: jl.journal.reference,
              matchType: "amount_date",
              bankAmount,
              journalAmount: jeAmount,
            });
            usedJournalLineIds.add(jl.id);
            matched = true;
            break;
          }
        }
      }
    }

    if (!matched) {
      unmatched.push(bl);
    }
  }

  // Persist matches: update bank statement lines
  if (matches.length > 0) {
    await prisma.$transaction(
      matches.map((m) =>
        prisma.bankStatementLine.update({
          where: { id: m.bankLineId },
          data: { matched: true, matchedJournalRef: m.journalRef },
        })
      )
    );
  }

  return NextResponse.json({
    matched: matches.length,
    unmatched: unmatched.length,
    matches: matches.map((m) => ({
      bankLineId: m.bankLineId,
      journalRef: m.journalRef,
      matchType: m.matchType,
      amount: m.bankAmount,
    })),
    unmatchedItems: unmatched.map((bl) => ({
      id: bl.id,
      date: bl.date,
      description: bl.description,
      reference: bl.reference,
      deposit: bl.deposit,
      withdrawal: bl.withdrawal,
    })),
  });
}
