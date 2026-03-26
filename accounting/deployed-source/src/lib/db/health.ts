// ─── Connection Health Monitor ───────────────────────────────────────
// Periodically probes cloud and local PostgreSQL to drive automatic
// failover and fail-back decisions.
// ─────────────────────────────────────────────────────────────────────

import { PrismaClient } from "@prisma/client";
import {
  type DbTarget,
  getDbConfig,
  getActiveTarget,
  setActiveTarget,
} from "./config";

export interface HealthStatus {
  cloud: { reachable: boolean; latencyMs: number; lastChecked: string };
  local: { reachable: boolean; latencyMs: number; lastChecked: string };
  activeTarget: DbTarget;
  fallbackEnabled: boolean;
}

interface ProbeResult {
  reachable: boolean;
  latencyMs: number;
}

// Track consecutive failures per target
const failures: Record<DbTarget, number> = { cloud: 0, local: 0 };
const lastStatus: Record<
  DbTarget,
  { reachable: boolean; latencyMs: number; lastChecked: string }
> = {
  cloud: { reachable: false, latencyMs: -1, lastChecked: "" },
  local: { reachable: false, latencyMs: -1, lastChecked: "" },
};

let healthInterval: ReturnType<typeof setInterval> | null = null;

/** Probe a single database URL with SELECT 1 */
async function probe(url: string): Promise<ProbeResult> {
  if (!url) return { reachable: false, latencyMs: -1 };

  const client = new PrismaClient({
    datasources: { db: { url } },
    log: [],
  });

  const start = Date.now();
  try {
    await client.$queryRaw`SELECT 1`;
    return { reachable: true, latencyMs: Date.now() - start };
  } catch {
    return { reachable: false, latencyMs: Date.now() - start };
  } finally {
    await client.$disconnect().catch(() => {});
  }
}

/** Run health check against both targets and manage failover/failback */
export async function checkHealth(): Promise<HealthStatus> {
  const cfg = getDbConfig();

  const [cloudResult, localResult] = await Promise.allSettled([
    probe(cfg.cloudUrl),
    cfg.fallbackEnabled ? probe(cfg.localUrl) : Promise.resolve({ reachable: false, latencyMs: -1 }),
  ]);

  const cloud =
    cloudResult.status === "fulfilled"
      ? cloudResult.value
      : { reachable: false, latencyMs: -1 };
  const local =
    localResult.status === "fulfilled"
      ? localResult.value
      : { reachable: false, latencyMs: -1 };

  const now = new Date().toISOString();
  lastStatus.cloud = { ...cloud, lastChecked: now };
  lastStatus.local = { ...local, lastChecked: now };

  // Failover logic
  const active = getActiveTarget();

  if (active === "cloud" && !cloud.reachable && cfg.fallbackEnabled) {
    failures.cloud++;
    if (failures.cloud >= cfg.failureThreshold && local.reachable) {
      setActiveTarget("local");
      failures.cloud = 0;
      console.warn("[db-health] Switched to LOCAL database (cloud unreachable)");
    }
  } else if (active === "cloud" && cloud.reachable) {
    failures.cloud = 0;
  }

  // Fail-back: return to cloud when it recovers
  if (active === "local" && cloud.reachable) {
    setActiveTarget("cloud");
    failures.local = 0;
    console.info("[db-health] Restored to CLOUD database");
  } else if (active === "local" && !local.reachable) {
    failures.local++;
    // Both down — stay on local, it was the last working target
  }

  return {
    cloud: lastStatus.cloud,
    local: lastStatus.local,
    activeTarget: getActiveTarget(),
    fallbackEnabled: cfg.fallbackEnabled,
  };
}

/** Get cached health status without running a new probe */
export function getCachedHealth(): HealthStatus {
  return {
    cloud: { ...lastStatus.cloud },
    local: { ...lastStatus.local },
    activeTarget: getActiveTarget(),
    fallbackEnabled: getDbConfig().fallbackEnabled,
  };
}

/** Start periodic health monitoring */
export function startHealthMonitor(): void {
  if (healthInterval) return;
  const cfg = getDbConfig();
  if (!cfg.fallbackEnabled) return;

  // Run an initial check
  checkHealth().catch(console.error);

  healthInterval = setInterval(() => {
    checkHealth().catch(console.error);
  }, cfg.healthCheckIntervalMs);
}

/** Stop periodic monitoring */
export function stopHealthMonitor(): void {
  if (healthInterval) {
    clearInterval(healthInterval);
    healthInterval = null;
  }
}
