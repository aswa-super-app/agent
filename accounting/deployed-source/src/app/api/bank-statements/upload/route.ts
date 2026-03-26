import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth";
import { bucket, getBankStatementPath } from "@/lib/storage";
import { createHash } from "crypto";

// GET: list all uploaded PDF documents
export async function GET(request: NextRequest) {
  const bankFilter = request.nextUrl.searchParams.get("bank");
  const yearFilter = request.nextUrl.searchParams.get("year");

  const where: Record<string, unknown> = {};
  if (bankFilter) where.bank = bankFilter.toUpperCase() as "MBB" | "RHB";
  if (yearFilter) where.year = parseInt(yearFilter);

  const docs = await prisma.bankStatementDocument.findMany({
    where: where as any,
    orderBy: [{ bank: "asc" }, { month: "asc" }],
  });
  return NextResponse.json(serialize(docs));
}

// POST: upload a PDF bank statement to GCS
export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const bank = ((formData.get("bank") as string)?.toUpperCase() || "") as "MBB" | "RHB";
  const year = parseInt(formData.get("year") as string) || new Date().getFullYear();
  const month = parseInt(formData.get("month") as string) || 0;

  if (!file || !bank || !month) {
    return NextResponse.json(
      { error: "file, bank (MBB/RHB), and month (1-12) are required" },
      { status: 400 }
    );
  }

  if (!["MBB", "RHB"].includes(bank)) {
    return NextResponse.json(
      { error: "bank must be MBB or RHB" },
      { status: 400 }
    );
  }

  if (!file.name.toLowerCase().endsWith(".pdf")) {
    return NextResponse.json(
      { error: "Only PDF files are accepted" },
      { status: 400 }
    );
  }

  // 10MB limit
  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json(
      { error: "File size must be under 10MB" },
      { status: 400 }
    );
  }

  const monthStr = String(month).padStart(2, "0");
  const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const gcsPath = getBankStatementPath(bank, year, monthStr, sanitizedName);

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  // Compute SHA-256 hash for integrity verification
  const sha256 = createHash("sha256").update(buffer).digest("hex");

  // Check for duplicate
  const existing = await prisma.bankStatementDocument.findUnique({
    where: { sha256Hash: sha256 },
  });
  if (existing) {
    return NextResponse.json(
      { error: "This file has already been uploaded (duplicate SHA-256)" },
      { status: 409 }
    );
  }

  // Upload to GCS
  const gcsFile = bucket.file(gcsPath);
  await gcsFile.save(buffer, {
    contentType: "application/pdf",
    metadata: {
      metadata: {
        bank,
        year: String(year),
        month: String(month),
        originalName: file.name,
        sha256Hash: sha256,
      },
    },
  });

  // Save metadata to PostgreSQL
  const doc = await prisma.bankStatementDocument.create({
    data: {
      bank,
      year,
      month,
      fileName: file.name,
      gcsPath: `gs://aswa-accounting-documents/${gcsPath}`,
      contentType: "application/pdf",
      sizeBytes: file.size,
      sha256Hash: sha256,
      uploadedBy: "system",
    },
  });
  await logAudit("bankStatements", doc.id, "create", undefined, doc as unknown as Record<string, unknown>, auth.uid, auth.email);

  return NextResponse.json(serialize(doc), { status: 201 });
}
