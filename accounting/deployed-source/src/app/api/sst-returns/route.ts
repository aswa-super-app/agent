import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { parseBody, createSSTReturnSchema, updateSSTReturnSchema } from "@/lib/schemas";
import { getGL } from "@/lib/gl";

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const returns = await prisma.sSTReturn.findMany({
    orderBy: { periodFrom: "desc" },
  });
  return NextResponse.json(serialize(returns));
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const parsed = parseBody(createSSTReturnSchema, body);
  if (!parsed.success) return parsed.response;
  const { periodFrom, periodTo, adjustments, reference, notes } = parsed.data;

  const [glSSTPayable, glSSTRecoverable] = await Promise.all([
    getGL("SST_PAYABLE"),
    getGL("SST_RECOVERABLE"),
  ]);

  // Auto-compute SST from posted journal lines
  const journalLines = serialize(await prisma.journalLine.findMany({
    where: {
      accountCode: { in: [glSSTPayable, glSSTRecoverable] },
      journal: {
        date: { gte: `${periodFrom}-01`, lte: `${periodTo}-31` },
        status: "Posted",
      },
    },
    include: { journal: { select: { date: true } } },
  }));

  let outputTax = 0;
  let inputTax = 0;
  for (const line of journalLines) {
    if (line.accountCode === glSSTPayable) {
      outputTax += line.credit - line.debit;
    } else if (line.accountCode === glSSTRecoverable) {
      inputTax += line.debit - line.credit;
    }
  }
  outputTax = Math.round(outputTax * 100) / 100;
  inputTax = Math.round(inputTax * 100) / 100;
  const adj = adjustments || 0;
  const netPayable = Math.round((outputTax - inputTax + adj) * 100) / 100;

  const sstReturn = await prisma.sSTReturn.create({
    data: {
      periodFrom,
      periodTo,
      outputTax,
      inputTax,
      adjustments: adj,
      netPayable,
      reference: reference || undefined,
      notes: notes || undefined,
      createdBy: auth.uid,
    },
  });

  await logAudit("sst_returns", sstReturn.id, "create", undefined, sstReturn as unknown as Record<string, unknown>, auth.uid, auth.email);
  return NextResponse.json(serialize(sstReturn), { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const body = await request.json();
  const parsed = parseBody(updateSSTReturnSchema, body);
  if (!parsed.success) return parsed.response;

  const existing = serialize(await prisma.sSTReturn.findUnique({ where: { id } }));
  if (!existing) return NextResponse.json({ error: "SST Return not found" }, { status: 404 });

  // Enforce status transitions: Draft -> Filed -> Paid
  if (parsed.data.status) {
    const validTransitions: Record<string, string[]> = {
      Draft: ["Filed"],
      Filed: ["Paid", "Draft"],
      Paid: [],
    };
    if (!validTransitions[existing.status]?.includes(parsed.data.status)) {
      return NextResponse.json(
        { error: `Cannot transition from ${existing.status} to ${parsed.data.status}` },
        { status: 400 }
      );
    }
  }

  const updated = await prisma.sSTReturn.update({
    where: { id },
    data: {
      ...(parsed.data.status && { status: parsed.data.status }),
      ...(parsed.data.adjustments !== undefined && {
        adjustments: parsed.data.adjustments,
        netPayable: Math.round((existing.outputTax - existing.inputTax + parsed.data.adjustments) * 100) / 100,
      }),
      ...(parsed.data.reference !== undefined && { reference: parsed.data.reference }),
      ...(parsed.data.filedDate && { filedDate: parsed.data.filedDate }),
      ...(parsed.data.paidDate && { paidDate: parsed.data.paidDate }),
      ...(parsed.data.notes !== undefined && { notes: parsed.data.notes }),
    },
  });

  await logAudit("sst_returns", id, "update", existing as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>, auth.uid, auth.email);
  return NextResponse.json(serialize(updated));
}
