import { NextRequest, NextResponse } from "next/server";
import { requireRole, isAuthError } from "@/lib/auth";
import { runSync, getSyncState, type SyncDirection } from "@/lib/db/sync";

/**
 * GET /api/db/sync — Return current sync state
 * POST /api/db/sync — Trigger a sync operation
 *   Body: { "direction": "cloud-to-local" | "local-to-cloud" }
 */

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  return NextResponse.json(getSyncState());
}

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  try {
    const body = await request.json();
    const direction = body.direction as SyncDirection;

    if (direction !== "cloud-to-local" && direction !== "local-to-cloud") {
      return NextResponse.json(
        { error: 'Invalid direction. Use "cloud-to-local" or "local-to-cloud".' },
        { status: 400 },
      );
    }

    const result = await runSync(direction);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sync failed" },
      { status: 500 },
    );
  }
}
