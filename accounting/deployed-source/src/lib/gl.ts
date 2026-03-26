import { prisma } from "@/lib/prisma";
import { TRUST_GL, COMMISSION_GL } from "@/lib/types";

// Unified GL key → default account code mapping (fallback when DB has no row)
const DEFAULT_GL: Record<string, string> = {
  // Trust / core accounts
  MBB_OPERATIONS: TRUST_GL.MBB_OPERATIONS,
  RHB_CLIENT_TRUST: TRUST_GL.RHB_CLIENT_TRUST,
  ACCOUNTS_RECEIVABLE: TRUST_GL.ACCOUNTS_RECEIVABLE,
  SST_RECOVERABLE: TRUST_GL.SST_RECOVERABLE,
  ACCOUNTS_PAYABLE: TRUST_GL.ACCOUNTS_PAYABLE,
  SST_PAYABLE: TRUST_GL.SST_PAYABLE,
  CLIENT_TRUST_CREDITORS: TRUST_GL.CLIENT_TRUST_CREDITORS,
  ADVISORY_FEE_INCOME: TRUST_GL.ADVISORY_FEE_INCOME,
  OTHER_INCOME: TRUST_GL.OTHER_INCOME,
  FX_GAIN: TRUST_GL.FX_GAIN,
  FX_LOSS: TRUST_GL.FX_LOSS,
  // Commission accounts
  COMMISSION_RECEIVABLE: COMMISSION_GL.COMMISSION_RECEIVABLE,
  COMMISSION_REVENUE: COMMISSION_GL.COMMISSION_REVENUE,
  COMMISSION_EXPENSE_AA: COMMISSION_GL.COMMISSION_EXPENSE_AA,
  COMMISSION_EXPENSE_FAR: COMMISSION_GL.COMMISSION_EXPENSE_FAR,
  COMMISSION_PAYABLE_AA: COMMISSION_GL.COMMISSION_PAYABLE_AA,
  COMMISSION_PAYABLE_FAR: COMMISSION_GL.COMMISSION_PAYABLE_FAR,
  BSC_PAYABLE: COMMISSION_GL.BSC_PAYABLE,
};

export type GLKey = keyof typeof DEFAULT_GL;

// In-memory cache — loaded once per process, refreshed on demand
let cache: Record<string, string> | null = null;

async function loadMappings(): Promise<Record<string, string>> {
  try {
    const rows = await prisma.gLMapping.findMany();
    const map: Record<string, string> = { ...DEFAULT_GL };
    for (const row of rows) {
      map[row.key] = row.accountCode;
    }
    return map;
  } catch {
    // DB not available or table doesn't exist yet — use hardcoded defaults
    return { ...DEFAULT_GL };
  }
}

/**
 * Resolve a GL key to its account code.
 * Loads from DB on first call (with in-memory cache), falls back to hardcoded defaults.
 */
export async function getGL(key: GLKey): Promise<string> {
  if (!cache) {
    cache = await loadMappings();
  }
  return cache[key] ?? DEFAULT_GL[key as string] ?? key;
}

/** Force-refresh the cache (call after admin updates a mapping). */
export function invalidateGLCache(): void {
  cache = null;
}

/** Get all current mappings (for admin API). */
export async function getAllGLMappings(): Promise<Record<string, string>> {
  if (!cache) {
    cache = await loadMappings();
  }
  return { ...cache };
}

export { DEFAULT_GL };
