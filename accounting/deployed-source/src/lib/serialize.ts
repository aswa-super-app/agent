// Prisma serialization utility
// Converts Prisma Decimal → number and Date → ISO string recursively
// so existing arithmetic and JSON responses work unchanged after schema migration.

import { Decimal } from "@prisma/client/runtime/library";

/** Recursively maps Prisma types to their serialized (JSON-safe) equivalents. */
export type Serialized<T> =
  T extends Decimal ? number :
  T extends Date ? string :
  T extends Array<infer U> ? Serialized<U>[] :
  T extends object ? { [K in keyof T]: Serialized<T[K]> } :
  T;

/**
 * Recursively converts Prisma result objects to plain JSON-safe values:
 * - Decimal  → number
 * - Date     → ISO string (YYYY-MM-DD for dates, full ISO for timestamps)
 * - Arrays   → mapped recursively
 * - Objects  → cloned with values converted
 * - Primitives pass through unchanged
 */
export function serialize<T>(obj: T): Serialized<T> {
  if (obj === null || obj === undefined) return obj as Serialized<T>;

  // Prisma Decimal → number
  if (obj instanceof Decimal) {
    return obj.toNumber() as Serialized<T>;
  }

  // Date → ISO string
  if (obj instanceof Date) {
    return obj.toISOString() as Serialized<T>;
  }

  // Array
  if (Array.isArray(obj)) {
    return obj.map((item) => serialize(item)) as Serialized<T>;
  }

  // Plain object (not a class instance other than Object)
  if (typeof obj === "object" && obj.constructor === Object) {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = serialize(value);
    }
    return result as Serialized<T>;
  }

  // Primitive (string, number, boolean, bigint)
  return obj as Serialized<T>;
}
