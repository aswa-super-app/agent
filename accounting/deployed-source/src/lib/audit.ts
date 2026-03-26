import { prisma } from "@/lib/prisma";
import type { AuditAction } from "@/lib/types";

export async function logAudit(
  collection: string,
  documentId: string,
  action: AuditAction,
  before?: Record<string, unknown>,
  after?: Record<string, unknown>,
  userId = "system",
  userEmail?: string
) {
  await prisma.auditLog.create({
    data: {
      collection,
      documentId,
      action,
      before: (before ?? undefined) as any,
      after: (after ?? undefined) as any,
      userId,
      userEmail: userEmail ?? undefined,
    },
  });
}
