import { NextRequest, NextResponse } from "next/server";
import { requireRole, isAuthError } from "@/lib/auth";
import { checkHealth, getCachedHealth } from "@/lib/db/health";
import { getDbConfig, getActiveTarget } from "@/lib/db/config";
import { getSyncState } from "@/lib/db/sync";

/**
 * GET /api/db/status — Database connectivity and fallback status
 *   ?probe=true — Run a live health check (default: return cached)
 */
export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  const probe = request.nextUrl.searchParams.get("probe") === "true";
  const health = probe ? await checkHealth() : getCachedHealth();
  const config = getDbConfig();
  const syncState = getSyncState();

  return NextResponse.json({
    activeTarget: getActiveTarget(),
    fallbackEnabled: config.fallbackEnabled,
    healthCheckIntervalMs: config.healthCheckIntervalMs,
    failureThreshold: config.failureThreshold,
    health,
    sync: {
      status: syncState.status,
      lastSync: syncState.lastSync,
    },
  });
}
