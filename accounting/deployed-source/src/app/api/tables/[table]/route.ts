import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/auth";
import { MODEL_MAP } from "@/lib/chat-tools";
import { serialize } from "@/lib/serialize";
import { getTableConfig } from "@/lib/table-configs";

const MAX_PAGE_SIZE = 200;
const DEFAULT_PAGE_SIZE = 50;

// Allowed Prisma string filter operators
const ALLOWED_STRING_OPS = new Set(["contains", "startsWith", "endsWith", "equals"]);
const ALLOWED_SCALAR_OPS = new Set(["equals", "gt", "gte", "lt", "lte", "not"]);

/**
 * GET /api/tables/[table]?page=1&pageSize=50&sort=name&dir=asc&search=keyword&filter_status=Active
 *
 * Generic table query endpoint. Uses MODEL_MAP from chat-tools.ts for Prisma
 * delegate access and table-configs.ts for column/search metadata.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ table: string }> }
) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const { table } = await params;

  // Validate table exists
  const model = MODEL_MAP[table];
  if (!model) {
    return NextResponse.json(
      { error: `Unknown table "${table}"` },
      { status: 400 }
    );
  }

  const config = getTableConfig(table);
  const safeFieldSet = new Set(model.safeFields);

  // Parse query parameters
  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, parseInt(searchParams.get("pageSize") || String(DEFAULT_PAGE_SIZE), 10))
  );
  const sortField = searchParams.get("sort") || config?.defaultSort.field || "id";
  const sortDir = searchParams.get("dir") === "asc" ? "asc" : "desc";
  const search = searchParams.get("search")?.trim() || "";

  // Build where clause
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const where: Record<string, any> = {};

  // Text search across searchable fields
  if (search && config?.searchableFields.length) {
    where.OR = config.searchableFields
      .filter((f) => safeFieldSet.has(f))
      .map((field) => ({
        [field]: { contains: search, mode: "insensitive" },
      }));
  }

  // Filter parameters (filter_fieldName=value)
  for (const [key, value] of searchParams.entries()) {
    if (!key.startsWith("filter_") || !value) continue;
    const field = key.slice(7); // strip "filter_"
    if (!safeFieldSet.has(field)) continue;

    // Boolean filter
    if (value === "true" || value === "false") {
      where[field] = value === "true";
    } else {
      where[field] = value;
    }
  }

  // Validate sort field is safe
  const orderField = safeFieldSet.has(sortField) ? sortField : (config?.defaultSort.field || model.safeFields[0]);

  const delegate = model.delegate();
  const skip = (page - 1) * pageSize;

  // Execute parallel query + count
  const [rows, total] = await Promise.all([
    delegate.findMany({
      where: Object.keys(where).length > 0 ? where : undefined,
      orderBy: { [orderField]: sortDir },
      take: pageSize,
      skip,
    }),
    delegate.count(
      Object.keys(where).length > 0 ? { where } : undefined
    ),
  ]);

  return NextResponse.json({
    data: serialize(rows),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  });
}
