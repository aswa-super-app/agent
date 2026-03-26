import { PrismaClient } from "@prisma/client";
import { getActiveUrl, getDbConfig, setActiveTarget } from "./db/config";
import { startHealthMonitor } from "./db/health";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient;
  prismaUrl: string;
};

function createPrismaClient(): PrismaClient {
  const url = getActiveUrl();
  return new PrismaClient({
    datasources: { db: { url } },
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

/**
 * Get the current PrismaClient, creating or swapping if the active URL changed.
 * When fallback is enabled, the health monitor may switch activeTarget at any time;
 * on the next call the client will be rebuilt pointing at the new database.
 */
function getOrCreatePrisma(): PrismaClient {
  const currentUrl = getActiveUrl();

  if (globalForPrisma.prisma && globalForPrisma.prismaUrl === currentUrl) {
    return globalForPrisma.prisma;
  }

  // URL changed (failover / fail-back) — disconnect old client silently
  if (globalForPrisma.prisma) {
    globalForPrisma.prisma.$disconnect().catch(() => {});
  }

  const client = createPrismaClient();
  globalForPrisma.prisma = client;
  globalForPrisma.prismaUrl = currentUrl;
  return client;
}

export const prisma = getOrCreatePrisma();

// In non-production, cache on global to survive HMR
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaUrl = getActiveUrl();
}

// Start background health monitor when fallback is configured
if (getDbConfig().fallbackEnabled) {
  startHealthMonitor();
}

/**
 * Force-refresh the PrismaClient (e.g. after manual target switch).
 * Returns the new client.
 */
export function refreshPrisma(): PrismaClient {
  const client = getOrCreatePrisma();
  return client;
}
