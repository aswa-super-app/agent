import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireRole, isAuthError } from "@/lib/auth";

// Valid status transitions
const TRANSITIONS: Record<string, string[]> = {
  Draft: ["PendingApproval", "Posted"],
  PendingApproval: ["Posted", "Draft"],   // approve → Posted, reject → Draft
  Posted: ["Reversed"],
};

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const { id } = await params;
  const body = await request.json();
  const { status } = body;

  if (!["Draft", "PendingApproval", "Posted", "Reversed"].includes(status)) {
    return NextResponse.json({ error: "Invalid status value" }, { status: 400 });
  }

  let result: { before: Record<string, unknown>; after: Record<string, unknown> };
  try {
    result = await prisma.$transaction(async (tx) => {
      const existing = await tx.journalEntry.findUnique({ where: { id } });
      if (!existing) throw new Error("NOT_FOUND");

      // Validate transition
      const allowed = TRANSITIONS[existing.status] || [];
      if (!allowed.includes(status)) {
        throw new Error(`Cannot transition from '${existing.status}' to '${status}'`);
      }

      // Maker-checker: approval (PendingApproval → Posted) must be by different user
      if (existing.status === "PendingApproval" && status === "Posted") {
        if (existing.createdBy === auth.uid) {
          throw new Error("MAKER_CHECKER: Approver must be different from creator");
        }
      }

      const before = { status: existing.status, version: existing.version };

      await tx.journalEntry.update({
        where: { id },
        data: {
          status,
          version: existing.version + 1,
          ...(status === "Posted" && existing.status === "PendingApproval"
            ? { approvedBy: auth.email || auth.uid, approvedAt: new Date().toISOString() }
            : {}),
        },
      });

      return { before, after: { status, version: existing.version + 1 } };
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Transaction failed";
    if (msg === "NOT_FOUND") return NextResponse.json({ error: "Journal entry not found" }, { status: 404 });
    if (msg.startsWith("MAKER_CHECKER")) return NextResponse.json({ error: msg }, { status: 403 });
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  await logAudit("journals", id, "statusChange",
    result.before as Record<string, unknown>,
    result.after as Record<string, unknown>,
    auth.uid, auth.email
  );

  return NextResponse.json({ id, status });
}
