// ─── Database Fallback Configuration ─────────────────────────────────
// Manages cloud (primary) and local (fallback) PostgreSQL connection
// strings with automatic switching based on connectivity.
// ─────────────────────────────────────────────────────────────────────

export type DbTarget = "cloud" | "local";

export interface DbConfig {
  cloudUrl: string;
  localUrl: string;
  /** Which DB is currently active */
  activeTarget: DbTarget;
  /** Whether fallback is enabled (requires LOCAL_DATABASE_URL) */
  fallbackEnabled: boolean;
  /** How often (ms) to probe the primary DB when on fallback */
  healthCheckIntervalMs: number;
  /** Consecutive failures before switching targets */
  failureThreshold: number;
}

let currentTarget: DbTarget = "cloud";

export function getDbConfig(): DbConfig {
  const cloudUrl = process.env.DATABASE_URL ?? "";
  const localUrl = process.env.LOCAL_DATABASE_URL ?? "";
  const fallbackEnabled = !!localUrl && !!cloudUrl;

  return {
    cloudUrl,
    localUrl,
    activeTarget: currentTarget,
    fallbackEnabled,
    healthCheckIntervalMs: Number(process.env.DB_HEALTH_INTERVAL_MS) || 30_000,
    failureThreshold: Number(process.env.DB_FAILURE_THRESHOLD) || 3,
  };
}

export function getActiveUrl(): string {
  const cfg = getDbConfig();
  if (currentTarget === "local" && cfg.fallbackEnabled) {
    return cfg.localUrl;
  }
  return cfg.cloudUrl;
}

export function setActiveTarget(target: DbTarget): void {
  currentTarget = target;
}

export function getActiveTarget(): DbTarget {
  return currentTarget;
}
