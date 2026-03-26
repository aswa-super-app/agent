import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";

const VALID_ENTITY_TYPES = ["invoice", "bill", "payment", "journal", "remittance", "submission"] as const;
type EntityType = (typeof VALID_ENTITY_TYPES)[number];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_CONTENT_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
];

// GET /api/attachments?entityType=invoice&entityId=xxx
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const entityType = searchParams.get("entityType") as EntityType | null;
  const entityId = searchParams.get("entityId");

  if (!entityType || !entityId) {
    return NextResponse.json({ error: "entityType and entityId required" }, { status: 400 });
  }

  if (!VALID_ENTITY_TYPES.includes(entityType)) {
    return NextResponse.json({ error: `Invalid entityType: ${entityType}` }, { status: 400 });
  }

  const attachments = await prisma.attachment.findMany({
    where: { entityType, entityId },
    orderBy: { uploadedAt: "desc" },
  });

  return NextResponse.json(serialize(attachments));
}

// POST /api/attachments — upload attachment metadata (multipart form data)
// form fields: entityType, entityId, file (binary)
export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant", "clerk"]);
  if (isAuthError(auth)) return auth;

  const formData = await request.formData();
  const entityType = formData.get("entityType") as string | null;
  const entityId = formData.get("entityId") as string | null;
  const file = formData.get("file") as File | null;

  if (!entityType || !entityId || !file) {
    return NextResponse.json({ error: "entityType, entityId, file required" }, { status: 400 });
  }

  if (!VALID_ENTITY_TYPES.includes(entityType as EntityType)) {
    return NextResponse.json({ error: `Invalid entityType: ${entityType}` }, { status: 400 });
  }

  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: `File too large (max ${MAX_FILE_SIZE / 1024 / 1024}MB)` }, { status: 400 });
  }

  if (!ALLOWED_CONTENT_TYPES.includes(file.type)) {
    return NextResponse.json({ error: `File type not allowed: ${file.type}` }, { status: 400 });
  }

  // Sanitize filename
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").substring(0, 200);
  const storagePath = `attachments/${entityType}/${entityId}/${Date.now()}-${safeName}`;

  // Store file bytes to local filesystem (swap to GCS in production)
  const { writeFile, mkdir } = await import("fs/promises");
  const { join, dirname } = await import("path");

  const uploadDir = join(process.cwd(), "uploads", entityType, entityId);
  await mkdir(uploadDir, { recursive: true });

  const buffer = Buffer.from(await file.arrayBuffer());
  const localPath = join(uploadDir, `${Date.now()}-${safeName}`);
  await writeFile(localPath, buffer);

  const attachment = await prisma.attachment.create({
    data: {
      entityType,
      entityId,
      fileName: safeName,
      storagePath,
      contentType: file.type,
      size: file.size,
      uploadedBy: auth.uid,
    },
  });

  await logAudit("attachments", attachment.id, "create", undefined, { entityType, entityId, fileName: safeName, size: file.size } as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json(serialize(attachment), { status: 201 });
}

// DELETE /api/attachments?id=xxx
export async function DELETE(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }

  const existing = await prisma.attachment.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }

  await prisma.attachment.delete({ where: { id } });

  // Best-effort local file cleanup
  try {
    const { unlink } = await import("fs/promises");
    const { join } = await import("path");
    const localPath = join(process.cwd(), "uploads", existing.entityType, existing.entityId, existing.fileName);
    await unlink(localPath);
  } catch {
    // File may not exist locally if stored in GCS
  }

  await logAudit("attachments", id, "delete", existing as unknown as Record<string, unknown>, undefined, auth.uid, auth.email);

  return NextResponse.json({ deleted: true });
}
