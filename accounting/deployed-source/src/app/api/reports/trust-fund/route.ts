import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, isAuthError } from "@/lib/auth";
import { serialize } from "@/lib/serialize";
import { getGL } from "@/lib/gl";

// Trust Fund Summary: movements and balances for RHB Client Trust (1050) and Client Trust Creditors (2300)
// Supports ?from=YYYY-MM-DD&to=YYYY-MM-DD (default current month)
export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (isAuthError(auth)) return auth;

  const [glRHBClientTrust, glClientTrustCreditors] = await Promise.all([
    getGL("RHB_CLIENT_TRUST"),
    getGL("CLIENT_TRUST_CREDITORS"),
  ]);

  const { searchParams } = new URL(req.url);
  const now = new Date();
  const fromParam = searchParams.get("from") || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  const toParam = searchParams.get("to") || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-31`;

  const trustAccounts = [glRHBClientTrust, glClientTrustCreditors];

  // Opening balances: all posted JE lines before fromParam
  const openingLines = serialize(await prisma.journalLine.findMany({
    where: {
      accountCode: { in: trustAccounts },
      journal: { date: { lt: fromParam }, status: "Posted" },
    },
  }));

  const openingBalance: Record<string, number> = {
    [glRHBClientTrust]: 0,
    [glClientTrustCreditors]: 0,
  };

  for (const line of openingLines) {
    openingBalance[line.accountCode] += line.debit - line.credit;
  }

  // Period movements
  const periodLines = serialize(await prisma.journalLine.findMany({
    where: {
      accountCode: { in: trustAccounts },
      journal: { date: { gte: fromParam, lte: toParam }, status: "Posted" },
    },
    include: {
      journal: { select: { date: true, reference: true, description: true, sourceType: true } },
    },
    orderBy: { journal: { date: "asc" } },
  }));

  // Build movement detail rows
  interface MovementRow {
    date: string;
    reference: string;
    description: string;
    sourceType: string;
    trustDebit: number;  // Cash in (DR 1050)
    trustCredit: number; // Cash out (CR 1050)
    creditorDebit: number;  // Obligations reduced (DR 2300)
    creditorCredit: number; // Obligations increased (CR 2300)
  }

  const movements: MovementRow[] = [];
  const periodMovement: Record<string, number> = {
    [glRHBClientTrust]: 0,
    [glClientTrustCreditors]: 0,
  };

  // Group by JE reference to consolidate
  const jeGroups = new Map<string, typeof periodLines>();
  for (const line of periodLines) {
    const ref = line.journal.reference;
    if (!jeGroups.has(ref)) jeGroups.set(ref, []);
    jeGroups.get(ref)!.push(line);
  }

  for (const [, lines] of jeGroups) {
    const je = lines[0].journal;
    const row: MovementRow = {
      date: je.date,
      reference: je.reference,
      description: je.description,
      sourceType: je.sourceType || "",
      trustDebit: 0,
      trustCredit: 0,
      creditorDebit: 0,
      creditorCredit: 0,
    };

    for (const line of lines) {
      if (line.accountCode === glRHBClientTrust) {
        row.trustDebit += line.debit;
        row.trustCredit += line.credit;
        periodMovement[glRHBClientTrust] += line.debit - line.credit;
      } else if (line.accountCode === glClientTrustCreditors) {
        row.creditorDebit += line.debit;
        row.creditorCredit += line.credit;
        periodMovement[glClientTrustCreditors] += line.debit - line.credit;
      }
    }

    movements.push(row);
  }

  const round2 = (n: number) => Math.round(n * 100) / 100;

  const trustOpening = round2(openingBalance[glRHBClientTrust]);
  const trustMovement = round2(periodMovement[glRHBClientTrust]);
  const trustClosing = round2(trustOpening + trustMovement);

  const creditorOpening = round2(openingBalance[glClientTrustCreditors]);
  const creditorMovement = round2(periodMovement[glClientTrustCreditors]);
  const creditorClosing = round2(creditorOpening + creditorMovement);

  // Trust surplus = Trust Asset (1050) + Trust Creditors (2300, normally negative as liability)
  // 1050 is asset (DR normal), 2300 is liability (CR normal, so DR-CR gives negative)
  const trustSurplus = round2(trustClosing + creditorClosing);

  return NextResponse.json({
    from: fromParam,
    to: toParam,
    trustAccount: {
      code: glRHBClientTrust,
      name: "Cash at Bank - RHB Client Trust",
      opening: trustOpening,
      movement: trustMovement,
      closing: trustClosing,
    },
    creditorAccount: {
      code: glClientTrustCreditors,
      name: "Client Trust Creditors",
      opening: creditorOpening,
      movement: creditorMovement,
      closing: creditorClosing,
    },
    trustSurplus,
    movements,
  });
}
