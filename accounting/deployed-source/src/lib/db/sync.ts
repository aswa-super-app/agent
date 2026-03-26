// ─── Bidirectional Sync Engine ────────────────────────────────────────
// Synchronises data between cloud and local PostgreSQL using updatedAt
// change detection. Syncs parent models directly and cascades children
// through parent relationships.
// ─────────────────────────────────────────────────────────────────────

import { PrismaClient, Prisma } from "@prisma/client";
import { getDbConfig, type DbTarget } from "./config";

// ── Types ────────────────────────────────────────────────────────────

export type SyncDirection = "cloud-to-local" | "local-to-cloud";
export type SyncStatus = "idle" | "syncing" | "error";

export interface SyncResult {
  direction: SyncDirection;
  startedAt: string;
  completedAt: string;
  tablesProcessed: number;
  rowsSynced: number;
  errors: string[];
}

export interface SyncState {
  status: SyncStatus;
  lastSync: Record<SyncDirection, string | null>;
  lastResult: SyncResult | null;
}

// ── Sync metadata ────────────────────────────────────────────────────

// Models that have updatedAt and can be independently synced.
// Order matters: parents before children to satisfy FK constraints.
const SYNCABLE_MODELS = [
  "user",
  "branch",
  "principal",
  "businessCode",
  "product",
  "client",
  "adviser",
  "account",
  "glMapping",
  "journalTemplate",
  "journalEntry",
  "invoice",
  "payment",
  "bill",
  "submission",
  "commissionSchedule",
  "commissionTransfer",
  "adviserPayment",
  "remittance",
  "bSCHoldback",
  "holdbackRelease",
  "bankStatementLine",
  "sSTReturn",
  "budget",
] as const;

// Child models synced through their parent (no updatedAt).
// Each entry: [childModel, parentModel, parentFk]
const CASCADE_MODELS: [string, string, string][] = [
  ["journalLine", "journalEntry", "entryId"],
  ["invoiceItem", "invoice", "invoiceId"],
  ["paymentAllocation", "payment", "paymentId"],
  ["billItem", "bill", "billId"],
  ["submissionLine", "submission", "submissionId"],
  ["adviserPaymentItem", "adviserPayment", "adviserPaymentId"],
  ["remittanceItem", "remittance", "remittanceId"],
  ["adviserRankHistory", "adviser", "adviserId"],
];

// ── Sync state ───────────────────────────────────────────────────────

const state: SyncState = {
  status: "idle",
  lastSync: { "cloud-to-local": null, "local-to-cloud": null },
  lastResult: null,
};

export function getSyncState(): SyncState {
  return { ...state, lastSync: { ...state.lastSync } };
}

// ── Client factory ───────────────────────────────────────────────────

function createClient(target: DbTarget): PrismaClient {
  const cfg = getDbConfig();
  const url = target === "cloud" ? cfg.cloudUrl : cfg.localUrl;
  return new PrismaClient({
    datasources: { db: { url } },
    log: [],
  });
}

// ── Core sync logic ──────────────────────────────────────────────────

/**
 * Sync changed records from `source` to `dest` for a single model.
 * Returns the number of rows upserted.
 */
async function syncModel(
  source: PrismaClient,
  dest: PrismaClient,
  modelName: string,
  since: Date | null,
): Promise<number> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const srcDelegate = (source as any)[modelName];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const destDelegate = (dest as any)[modelName];
  if (!srcDelegate || !destDelegate) return 0;

  const where = since ? { updatedAt: { gte: since } } : {};
  const rows = await srcDelegate.findMany({ where });

  for (const row of rows) {
    const { id, ...data } = row;
    await destDelegate.upsert({
      where: { id },
      create: row,
      update: data,
    });
  }

  return rows.length;
}

/**
 * Sync cascade (child) records whose parents were touched.
 */
async function syncCascade(
  source: PrismaClient,
  dest: PrismaClient,
  childModel: string,
  parentModel: string,
  parentFk: string,
  since: Date | null,
): Promise<number> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const parentDelegate = (source as any)[parentModel];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const childSrc = (source as any)[childModel];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const childDest = (dest as any)[childModel];
  if (!parentDelegate || !childSrc || !childDest) return 0;

  // Find parent IDs that changed
  const where = since ? { updatedAt: { gte: since } } : {};
  const parents: { id: string }[] = await parentDelegate.findMany({
    where,
    select: { id: true },
  });
  if (parents.length === 0) return 0;

  const parentIds = parents.map((p) => p.id);

  // Pull all children belonging to changed parents
  const rows = await childSrc.findMany({
    where: { [parentFk]: { in: parentIds } },
  });

  for (const row of rows) {
    const { id, ...data } = row;
    await childDest.upsert({
      where: { id },
      create: row,
      update: data,
    });
  }

  return rows.length;
}

/**
 * Sync append-only models (AuditLog, Attachment, etc.) by createdAt/timestamp.
 */
async function syncAppendOnly(
  source: PrismaClient,
  dest: PrismaClient,
  since: Date | null,
): Promise<number> {
  let count = 0;

  // AuditLog — uses `timestamp`
  try {
    const where = since ? { timestamp: { gte: since } } : {};
    const logs = await source.auditLog.findMany({ where });
    for (const log of logs) {
      await dest.auditLog.upsert({
        where: { id: log.id },
        create: {
          ...log,
          before: log.before === null ? Prisma.JsonNull : (log.before as Prisma.InputJsonValue),
          after: log.after === null ? Prisma.JsonNull : (log.after as Prisma.InputJsonValue),
        },
        update: {},
      });
    }
    count += logs.length;
  } catch {
    // Model may not exist on target yet
  }

  // Attachments — uses `uploadedAt`
  try {
    const where = since ? { uploadedAt: { gte: since } } : {};
    const atts = await source.attachment.findMany({ where });
    for (const att of atts) {
      await dest.attachment.upsert({
        where: { id: att.id },
        create: att,
        update: {},
      });
    }
    count += atts.length;
  } catch {
    // Model may not exist on target yet
  }

  return count;
}

// ── Public API ───────────────────────────────────────────────────────

/**
 * Run a full or incremental sync in the given direction.
 * - "cloud-to-local": pulls cloud data into local PG
 * - "local-to-cloud": pushes local changes back to cloud
 */
export async function runSync(direction: SyncDirection): Promise<SyncResult> {
  const cfg = getDbConfig();
  if (!cfg.fallbackEnabled) {
    return {
      direction,
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      tablesProcessed: 0,
      rowsSynced: 0,
      errors: ["Fallback not enabled — LOCAL_DATABASE_URL is missing"],
    };
  }

  if (state.status === "syncing") {
    return {
      direction,
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      tablesProcessed: 0,
      rowsSynced: 0,
      errors: ["Sync already in progress"],
    };
  }

  state.status = "syncing";
  const startedAt = new Date().toISOString();
  const errors: string[] = [];
  let tablesProcessed = 0;
  let rowsSynced = 0;

  const sourceTarget: DbTarget =
    direction === "cloud-to-local" ? "cloud" : "local";
  const destTarget: DbTarget =
    direction === "cloud-to-local" ? "local" : "cloud";

  const source = createClient(sourceTarget);
  const dest = createClient(destTarget);

  const since = state.lastSync[direction]
    ? new Date(state.lastSync[direction]!)
    : null;

  try {
    // 1. Sync parent models (FK-ordered)
    for (const model of SYNCABLE_MODELS) {
      try {
        const count = await syncModel(source, dest, model, since);
        if (count > 0) tablesProcessed++;
        rowsSynced += count;
      } catch (err) {
        errors.push(`${model}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    // 2. Sync cascade children
    for (const [child, parent, fk] of CASCADE_MODELS) {
      try {
        const count = await syncCascade(source, dest, child, parent, fk, since);
        if (count > 0) tablesProcessed++;
        rowsSynced += count;
      } catch (err) {
        errors.push(`${child}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    // 3. Sync append-only
    try {
      const count = await syncAppendOnly(source, dest, since);
      if (count > 0) tablesProcessed++;
      rowsSynced += count;
    } catch (err) {
      errors.push(`append-only: ${err instanceof Error ? err.message : String(err)}`);
    }

    state.lastSync[direction] = startedAt;
  } finally {
    await source.$disconnect().catch(() => {});
    await dest.$disconnect().catch(() => {});
    state.status = errors.length > 0 ? "error" : "idle";
  }

  const result: SyncResult = {
    direction,
    startedAt,
    completedAt: new Date().toISOString(),
    tablesProcessed,
    rowsSynced,
    errors,
  };

  state.lastResult = result;
  return result;
}
