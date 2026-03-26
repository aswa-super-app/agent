// Shared formatting utilities — Malaysian locale (en-MY), MPERS/IFRS conventions

const MY_LOCALE = "en-MY";

/** RM X,XXX.XX — standard display for operational contexts */
export function formatCurrency(n: number | undefined | null): string {
  if (n == null) return "—";
  return `RM ${n.toLocaleString(MY_LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** (RM X,XXX.XX) for negatives — MPERS accounting convention */
export function formatCurrencyAccounting(n: number | undefined | null): string {
  if (n == null) return "—";
  const abs = Math.abs(n);
  const formatted = abs.toLocaleString(MY_LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n < 0 ? `(RM ${formatted})` : `RM ${formatted}`;
}

/** XX% or XX.X% */
export function formatPercentage(n: number | undefined | null, decimals = 0): string {
  if (n == null) return "—";
  return `${n.toFixed(decimals)}%`;
}

/** dd/MM/yyyy — Malaysian standard date */
export function formatDate(iso: string | undefined | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/** dd MMM yyyy — compact tables */
export function formatDateShort(iso: string | undefined | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

/** Locale-aware number with configurable decimals */
export function formatNumber(n: number | undefined | null, dp = 0): string {
  if (n == null) return "—";
  return n.toLocaleString(MY_LOCALE, { minimumFractionDigits: dp, maximumFractionDigits: dp });
}
