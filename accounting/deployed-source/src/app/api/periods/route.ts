import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { parseBody, periodActionSchema } from "@/lib/schemas";
import type { AccountingPeriod } from "@/lib/types";

// GET /api/periods — list all accounting periods
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const periods = await prisma.accountingPeriod.findMany({
    orderBy: [{ year: "desc" }, { month: "desc" }],
  });
  return NextResponse.json(serialize(periods));
}

// POST /api/periods — create or update period status
export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await req.json();
  const parsed = parseBody(periodActionSchema, body);
  if (!parsed.success) return parsed.response;
  const { year, month, action } = parsed.data;

  // ── Fiscal Year Close ────────────────────────────────────────────────
  if (action === "fiscal-year-close") {
    try {
      const result = await prisma.$transaction(async (tx) => {
        // 1. Verify all 12 months are Closed or Locked
        const periods = await tx.accountingPeriod.findMany({
          where: { year },
          orderBy: { month: "asc" },
        });
        const closedOrLocked = periods.filter((p) => p.status === "Closed" || p.status === "Locked");
        if (closedOrLocked.length < 12) {
          const openMonths = [];
          for (let m = 1; m <= 12; m++) {
            const p = periods.find((pp) => pp.month === m);
            if (!p || (p.status !== "Closed" && p.status !== "Locked")) openMonths.push(m);
          }
          throw new Error(`Cannot close FY${year}: months ${openMonths.join(", ")} are not closed/locked`);
        }

        // 2. Compute per-account balances for all Revenue & Expense accounts
        const lines = serialize(await tx.journalLine.findMany({
          where: {
            journal: { date: { gte: `${year}-01-01`, lte: `${year}-12-31` }, status: "Posted" },
          },
          include: { journal: { select: { status: true } } },
        }));

        // Accumulate net balance per account (Revenue: credit-normal, Expense: debit-normal)
        const accountBalances = new Map<string, { name: string; net: number }>();
        for (const line of lines) {
          const code = line.accountCode;
          const isRevenue = code.startsWith("4") || code.startsWith("8");   // 4xxx Revenue, 8xxx BSC Revenue
          const isExpense = code.startsWith("5") || code.startsWith("6") || code.startsWith("7"); // 5xxx-7xxx Expenses
          if (!isRevenue && !isExpense) continue;

          const existing = accountBalances.get(code) || { name: line.accountName, net: 0 };
          if (isRevenue) {
            existing.net += line.credit - line.debit; // credit-normal
          } else {
            existing.net += line.debit - line.credit; // debit-normal
          }
          accountBalances.set(code, existing);
        }

        let totalRevenue = 0;
        let totalExpense = 0;
        for (const [code, { net }] of accountBalances) {
          if (code.startsWith("4") || code.startsWith("8")) totalRevenue += net;
          else totalExpense += net;
        }
        const netIncome = Math.round((totalRevenue - totalExpense) * 100) / 100;

        // 3. Create closing JE — close each Revenue & Expense account to Retained Earnings (3100)
        const closingRef = `FY-CLOSE-${year}`;
        const nextYearDate = `${year + 1}-01-01`;
        const closingLines: { accountCode: string; accountName: string; debit: number; credit: number; description: string }[] = [];

        // Close each individual revenue/expense account
        for (const [code, { name, net }] of accountBalances) {
          if (Math.abs(net) < 0.005) continue; // skip zero-balance accounts
          const rounded = Math.round(net * 100) / 100;
          const isRevenue = code.startsWith("4") || code.startsWith("8");
          if (isRevenue) {
            // Revenue has credit balance → debit to zero
            closingLines.push({
              accountCode: code,
              accountName: name,
              debit: rounded > 0 ? rounded : 0,
              credit: rounded < 0 ? Math.abs(rounded) : 0,
              description: `Close FY${year} ${name}`,
            });
          } else {
            // Expense has debit balance → credit to zero
            closingLines.push({
              accountCode: code,
              accountName: name,
              debit: rounded < 0 ? Math.abs(rounded) : 0,
              credit: rounded > 0 ? rounded : 0,
              description: `Close FY${year} ${name}`,
            });
          }
        }

        // Transfer net income to Retained Earnings (3100)
        if (netIncome !== 0) {
          closingLines.push({
            accountCode: "3100",
            accountName: "Retained Earnings",
            debit: netIncome < 0 ? Math.abs(netIncome) : 0,
            credit: netIncome > 0 ? netIncome : 0,
            description: `FY${year} net income to retained earnings`,
          });
        }

        const absTotal = closingLines.reduce((s, l) => s + l.debit, 0);

        if (closingLines.length > 0) {
          await tx.journalEntry.create({
            data: {
              date: nextYearDate,
              reference: closingRef,
              description: `Fiscal Year ${year} closing entry`,
              totalDebit: Math.round(absTotal * 100) / 100,
              totalCredit: Math.round(absTotal * 100) / 100,
              status: "Posted",
              sourceType: "fiscal-year-close",
              createdBy: auth.uid,
              lines: { create: closingLines },
            },
          });
        }

        // 4. Generate opening balance JE for new fiscal year
        // Carry forward all balance sheet accounts (Assets, Liabilities, Equity)
        // After the closing entry, recompute balances for permanent accounts
        const allPostedLines = serialize(await tx.journalLine.findMany({
          where: {
            journal: { status: "Posted", date: { lte: `${year}-12-31` } },
          },
        }));

        const bsBalances = new Map<string, { name: string; debit: number; credit: number }>();
        for (const line of allPostedLines) {
          const code = line.accountCode;
          const n = parseInt(code, 10);
          // Only balance sheet accounts: Assets (<2000), Liabilities (2xxx), Equity (3xxx)
          if (n >= 4000) continue;
          const existing = bsBalances.get(code) || { name: line.accountName, debit: 0, credit: 0 };
          existing.debit += line.debit || 0;
          existing.credit += line.credit || 0;
          bsBalances.set(code, existing);
        }

        const openingRef = `FY-OPEN-${year + 1}`;
        const openingLines: { accountCode: string; accountName: string; debit: number; credit: number; description: string }[] = [];

        for (const [code, { name, debit, credit }] of bsBalances) {
          const n = parseInt(code, 10);
          const normalIsDebit = n < 2000; // Assets are debit-normal
          const net = normalIsDebit ? debit - credit : credit - debit;
          if (Math.abs(net) < 0.005) continue;
          const rounded = Math.round(net * 100) / 100;
          openingLines.push({
            accountCode: code,
            accountName: name,
            debit: normalIsDebit ? (rounded > 0 ? rounded : 0) : (rounded < 0 ? Math.abs(rounded) : 0),
            credit: normalIsDebit ? (rounded < 0 ? Math.abs(rounded) : 0) : (rounded > 0 ? rounded : 0),
            description: `Opening balance FY${year + 1}`,
          });
        }

        if (openingLines.length > 0) {
          const openingDebitTotal = Math.round(openingLines.reduce((s, l) => s + l.debit, 0) * 100) / 100;
          const openingCreditTotal = Math.round(openingLines.reduce((s, l) => s + l.credit, 0) * 100) / 100;

          await tx.journalEntry.create({
            data: {
              date: nextYearDate,
              reference: openingRef,
              description: `Opening Balances FY${year + 1}`,
              totalDebit: openingDebitTotal,
              totalCredit: openingCreditTotal,
              status: "Posted",
              sourceType: "year_open",
              createdBy: auth.uid,
              lines: { create: openingLines },
            },
          });
        }

        // 5. Lock all periods for the year
        await tx.accountingPeriod.updateMany({
          where: { year, status: "Closed" },
          data: { status: "Locked" },
        });

        return { year, netIncome, closingRef, openingRef, monthsLocked: closedOrLocked.length };
      });

      await logAudit(
        "periods", `FY-${year}`, "statusChange",
        { action: "fiscal-year-close" },
        result as unknown as Record<string, unknown>,
        auth.uid, auth.email
      );

      return NextResponse.json({ message: `FY${year} closed successfully`, ...result });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Fiscal year close failed";
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  }

  // ── Period-level actions (close / lock / reopen) ─────────────────────
  const periodId = `${year}-${String(month).padStart(2, "0")}`;

  let result: { before: AccountingPeriod; current: AccountingPeriod };
  try {
    result = await prisma.$transaction(async (tx) => {
      let row = await tx.accountingPeriod.findUnique({ where: { id: periodId } });

      let current: AccountingPeriod;
      if (row) {
        current = row as unknown as AccountingPeriod;
      } else {
        current = {
          id: periodId,
          year,
          month,
          status: "Open",
          mbbReconciled: false,
          rhbReconciled: false,
        } as AccountingPeriod;
      }

      const now = new Date().toISOString();
      const before = { ...current };

      switch (action) {
        case "close": {
          if (current.status !== "Open") {
            throw new Error(`Cannot close period in '${current.status}' status`);
          }
          if (!current.mbbReconciled || !current.rhbReconciled) {
            const mbbRecon = await tx.reconciliation.findUnique({
              where: { id: `MBB-${periodId}` },
            });
            const rhbRecon = await tx.reconciliation.findUnique({
              where: { id: `RHB-${periodId}` },
            });
            const mbbApproved = mbbRecon?.status === "Approved";
            const rhbApproved = rhbRecon?.status === "Approved";

            if (!mbbApproved || !rhbApproved) {
              const missing: string[] = [];
              if (!mbbApproved) missing.push("MBB");
              if (!rhbApproved) missing.push("RHB");
              throw new Error(`Cannot close period: ${missing.join(" and ")} reconciliation not approved`);
            }
            current.mbbReconciled = mbbApproved;
            current.rhbReconciled = rhbApproved;
          }
          current.status = "Closed";
          current.closedAt = now;
          current.closedBy = auth.email || "system";

          // Generate auto-reversals for next period's first day
          const nextMonth = month === 12 ? 1 : month + 1;
          const nextYear = month === 12 ? year + 1 : year;
          const nextPeriodFirstDay = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;

          const autoRevJEs = serialize(await tx.journalEntry.findMany({
            where: {
              date: { gte: `${periodId}-01`, lt: `${month === 12 ? year + 1 : year}-${String(month === 12 ? 1 : month + 1).padStart(2, "0")}-01` },
              isAutoReversing: true,
              status: "Posted",
              reversedByRef: null,
            },
            include: { lines: true },
          }));

          for (const je of autoRevJEs) {
            const revRef = `AUTOREV-${je.reference}`;
            await tx.journalEntry.create({
              data: {
                date: nextPeriodFirstDay,
                reference: revRef,
                description: `Auto-reversal of ${je.reference}`,
                totalDebit: je.totalCredit,
                totalCredit: je.totalDebit,
                status: "Posted",
                reversalOf: je.reference,
                lines: {
                  create: je.lines.map((l) => ({
                    accountCode: l.accountCode,
                    accountName: l.accountName,
                    debit: l.credit,
                    credit: l.debit,
                    description: `Auto-reversal: ${l.description || ""}`,
                  })),
                },
              },
            });

            await tx.journalEntry.update({
              where: { id: je.id },
              data: { reversedByRef: revRef },
            });
          }

          break;
        }
        case "lock": {
          if (current.status !== "Closed") {
            throw new Error("Can only lock a Closed period");
          }
          current.status = "Locked";
          break;
        }
        case "reopen": {
          if (auth.role !== "admin") {
            throw new Error("Only admin can reopen a period");
          }
          if (current.status === "Open") {
            throw new Error("Period is already Open");
          }
          current.status = "Open";
          current.reopenedAt = now;
          current.reopenedBy = auth.email || "system";
          break;
        }
      }

      const { id: _id, ...data } = current;
      await tx.accountingPeriod.upsert({
        where: { id: periodId },
        update: data,
        create: { id: periodId, ...data },
      });

      return { before, current };
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Transaction failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  await logAudit(
    "periods", periodId, "statusChange",
    result.before as unknown as Record<string, unknown>,
    result.current as unknown as Record<string, unknown>,
    auth.uid, auth.email
  );

  return NextResponse.json({ id: periodId, ...result.current });
}
