import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";

// POST: import CSV bank statement data
export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const bankParam = (formData.get("bank") as string)?.toUpperCase() || "";

  if (!file) {
    return NextResponse.json({ error: "CSV file is required" }, { status: 400 });
  }

  const text = await file.text();
  const lines = text.split(/\r?\n/).filter((l) => l.trim());

  if (lines.length < 2) {
    return NextResponse.json({ error: "CSV must have a header row and at least one data row" }, { status: 400 });
  }

  // Parse header
  const header = lines[0].split(",").map((h) => h.trim());
  const colIdx: Record<string, number> = {};
  header.forEach((h, i) => {
    colIdx[h] = i;
  });

  // Validate required columns
  const required = ["Transaction Date", "Transaction Type", "Amount", "Balance"];
  for (const col of required) {
    if (colIdx[col] === undefined) {
      return NextResponse.json(
        { error: `Missing required column: ${col}. Found: ${header.join(", ")}` },
        { status: 400 }
      );
    }
  }

  const hasBankCol = colIdx["Bank"] !== undefined;

  // Parse rows
  const rows: Array<{
    bank: "MBB" | "RHB"; date: string; transactionType: "CREDIT" | "DEBIT"; amount: number;
    balance: number; payee: string; description: string; reference: string;
    deposit: number; withdrawal: number; matched: boolean;
  }> = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    if (cols.length < required.length) continue;

    const rawDate = cols[colIdx["Transaction Date"]] || "";
    const txType = (cols[colIdx["Transaction Type"]] || "").toUpperCase() as "CREDIT" | "DEBIT";
    const amount = parseFloat(cols[colIdx["Amount"]] || "0") || 0;
    const balance = parseFloat(cols[colIdx["Balance"]] || "0") || 0;
    const payee = cols[colIdx["Payee"]] || "";
    const description = cols[colIdx["Description"]] || "";
    const reference = cols[colIdx["Reference"]] || "";
    const bank = (hasBankCol
      ? (cols[colIdx["Bank"]] || bankParam).toUpperCase()
      : bankParam) as "MBB" | "RHB";

    const isoDate = parseDDMMYYYY(rawDate);
    if (!isoDate) {
      errors.push(`Row ${i + 1}: invalid date "${rawDate}"`);
      continue;
    }

    if (!bank) {
      errors.push(`Row ${i + 1}: no bank identifier`);
      continue;
    }

    const deposit = txType === "CREDIT" ? Math.round(amount * 100) / 100 : 0;
    const withdrawal = txType === "DEBIT" ? Math.round(amount * 100) / 100 : 0;

    rows.push({
      bank,
      date: isoDate,
      transactionType: txType,
      amount: Math.round(amount * 100) / 100,
      balance: Math.round(balance * 100) / 100,
      payee,
      description,
      reference,
      deposit,
      withdrawal,
      matched: false,
    });
  }

  // Batch write using createMany
  const CHUNK_SIZE = 500;
  let written = 0;

  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    const result = await prisma.bankStatementLine.createMany({ data: chunk });
    written += result.count;
  }

  await logAudit("bankStatements", "bulk-import", "create", undefined, { imported: written, totalCSVRows: lines.length - 1 } as unknown as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json({
    imported: written,
    errors: errors.length,
    errorDetails: errors.slice(0, 20),
    totalCSVRows: lines.length - 1,
  }, { status: 201 });
}

// Parse DD/MM/YYYY to YYYY-MM-DD
function parseDDMMYYYY(s: string): string | null {
  const parts = s.trim().split("/");
  if (parts.length !== 3) return null;
  const [d, m, y] = parts;
  const day = parseInt(d);
  const month = parseInt(m);
  const year = parseInt(y);
  if (!day || !month || !year) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// Simple CSV line parser that handles quoted fields
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}
