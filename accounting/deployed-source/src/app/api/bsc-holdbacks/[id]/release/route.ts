import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireRole, isAuthError } from "@/lib/auth";
import { getGL } from "@/lib/gl";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const { id } = await params;
  const body = await request.json();
  const bankCode = body.bankCode || "MBB";
  const now = new Date().toISOString();

  const bsc = serialize(await prisma.bSCHoldback.findUnique({ where: { id } }));

  if (!bsc) {
    return NextResponse.json({ error: "BSC holdback not found" }, { status: 404 });
  }

  if (bsc.status !== "Held") {
    return NextResponse.json({ error: `Cannot release: status is ${bsc.status}` }, { status: 400 });
  }

  // Period close enforcement
  const periodId = now.substring(0, 7);
  const period = await prisma.accountingPeriod.findUnique({ where: { id: periodId } });
  if (period && (period.status === "Closed" || period.status === "Locked")) {
    return NextResponse.json(
      { error: `Cannot post to ${period.status.toLowerCase()} period ${periodId}` },
      { status: 400 }
    );
  }

  // Resolve GL codes
  const [glBSCPayable, glRHBClientTrust, glMBBOperations] = await Promise.all([
    getGL("BSC_PAYABLE"),
    getGL("RHB_CLIENT_TRUST"),
    getGL("MBB_OPERATIONS"),
  ]);

  const amount = bsc.holdbackAmount;
  const cashGL = bankCode === "RHB" ? glRHBClientTrust : glMBBOperations;
  const cashName = bankCode === "RHB" ? "Cash at Bank - RHB Client Trust" : "Cash at Bank - MBB Operations";

  await prisma.bSCHoldback.update({
    where: { id },
    data: { status: "Released", releasedDate: now.substring(0, 10), releasedAmount: amount },
  });

  const dateStr = now.substring(0, 10).replace(/-/g, "");
  const jeRef = `BSC-REL-${dateStr}-${bsc.submissionRef.replace("SUB-", "")}`;
  const je = await prisma.journalEntry.create({
    data: {
      date: now.substring(0, 10),
      reference: jeRef,
      description: `BSC release: ${bsc.submissionRef} — ${bsc.sellingAdviserName} (${bsc.productName})`,
      totalDebit: amount,
      totalCredit: amount,
      status: "Posted",
      sourceType: "bsc_holdback",
      sourceId: id,
      lines: {
        create: [
          { accountCode: glBSCPayable, accountName: "BSC Payable", debit: amount, credit: 0 },
          { accountCode: cashGL, accountName: cashName, debit: 0, credit: amount },
        ],
      },
    },
  });

  await logAudit("bsc_holdbacks", id, "statusChange",
    { status: "Held" },
    { status: "Released", releasedDate: now.substring(0, 10), releasedAmount: amount }
  );
  await logAudit("journals", je.id, "create", undefined, { reference: je.reference, sourceType: "bsc_holdback", sourceId: id } as Record<string, unknown>);

  return NextResponse.json({ id, status: "Released", releasedAmount: amount, journalRef: jeRef });
}
