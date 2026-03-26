// Date helpers for PostgreSQL DateTime fields

/** Today as YYYY-MM-DD — replaces `new Date().toISOString().split("T")[0]`. */
export function getTodayISO(): string {
  return new Date().toISOString().split("T")[0];
}

/**
 * Convert a Date object or ISO string to YYYY-MM-DD string.
 */
export function toDateStr(date: Date | string): string {
  if (typeof date === "string") return date.slice(0, 10);
  return date.toISOString().slice(0, 10);
}

/**
 * Build a { gte, lt } date range for Prisma where clauses.
 * If month is provided, returns that month's range.
 * If only year, returns the full fiscal year range.
 */
export function dateRange(
  year: number,
  month?: number
): { gte: Date; lt: Date } {
  if (month !== undefined) {
    return {
      gte: new Date(Date.UTC(year, month - 1, 1)),
      lt: new Date(Date.UTC(year, month, 1)),
    };
  }
  return {
    gte: new Date(Date.UTC(year, 0, 1)),
    lt: new Date(Date.UTC(year + 1, 0, 1)),
  };
}
