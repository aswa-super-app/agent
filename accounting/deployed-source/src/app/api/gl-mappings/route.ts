import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { requireRole, isAuthError } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { invalidateGLCache, DEFAULT_GL } from "@/lib/gl";

// GET — list all GL mappings (current DB values merged with defaults)
export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["admin", "accountant"]);
  if (isAuthError(auth)) return auth;

  const rows = await prisma.gLMapping.findMany({ orderBy: { key: "asc" } });
  const dbMap = new Map(rows.map((r) => [r.key, r]));

  // Merge: show all default keys, override with DB values where present
  const result = Object.entries(DEFAULT_GL).map(([key, defaultCode]) => {
    const dbRow = dbMap.get(key);
    return {
      key,
      accountCode: dbRow?.accountCode ?? defaultCode,
      description: dbRow?.description ?? "",
      defaultCode,
      overridden: !!dbRow && dbRow.accountCode !== defaultCode,
    };
  });

  return NextResponse.json(result);
}

// POST — upsert a GL mapping (admin only)
export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const { key, accountCode, description } = body as {
    key: string;
    accountCode: string;
    description?: string;
  };

  if (!key || !accountCode) {
    return NextResponse.json({ error: "key and accountCode are required" }, { status: 400 });
  }

  if (!(key in DEFAULT_GL)) {
    return NextResponse.json({ error: `Unknown GL key: ${key}` }, { status: 400 });
  }

  // Validate accountCode exists in Chart of Accounts
  const account = await prisma.account.findUnique({ where: { code: accountCode } });
  if (!account) {
    return NextResponse.json({ error: `Account code ${accountCode} not found in Chart of Accounts` }, { status: 400 });
  }

  const existing = await prisma.gLMapping.findUnique({ where: { key } });
  const mapping = await prisma.gLMapping.upsert({
    where: { key },
    create: { key, accountCode, description: description ?? "" },
    update: { accountCode, description: description ?? existing?.description ?? "" },
  });

  invalidateGLCache();
  await logAudit("gl_mappings", mapping.id, existing ? "update" : "create", existing ?? undefined, mapping, auth.uid, auth.email);

  return NextResponse.json(serialize(mapping), { status: existing ? 200 : 201 });
}
