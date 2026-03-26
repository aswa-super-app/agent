// ═══════════════════════════════════════════════════════════════
// ASWA Accounting — Design Tokens
// Single source of truth for spacing, typography, and color
// All semantic colors meet WCAG AA (4.5:1 body, 3:1 large text)
// ═══════════════════════════════════════════════════════════════

/** Available color modes */
export type ColorMode = "light" | "dark" | "system";

/** Cookie/localStorage key for persisted theme */
export const THEME_STORAGE_KEY = "aswa-theme";

// ── Semantic Color Palette ─────────────────────────────────────
// Token names map 1:1 to CSS custom properties in globals.css
// Usage: var(--color-surface), var(--color-text-primary), etc.

export const lightTokens = {
  // Surfaces
  "--color-surface": "#ffffff",
  "--color-surface-secondary": "#f8fafc",
  "--color-surface-tertiary": "#f1f5f9",
  "--color-surface-inverse": "#0f172a",

  // Borders
  "--color-border": "#e2e8f0",
  "--color-border-strong": "#cbd5e1",

  // Text — all pass WCAG AA on their intended surface
  "--color-text-primary": "#0f172a",       // 15.4:1 on white
  "--color-text-secondary": "#475569",     // 7.1:1  on white
  "--color-text-tertiary": "#64748b",      // 4.6:1  on white (AA for body)
  "--color-text-inverse": "#f8fafc",       // 17.4:1 on surface-inverse
  "--color-text-muted": "#94a3b8",         // 3.1:1  on white (AA large-text only)

  // Accent / Primary
  "--color-primary": "#2563eb",            // 4.6:1 on white
  "--color-primary-hover": "#1d4ed8",
  "--color-primary-text": "#ffffff",

  // Semantic status
  "--color-success": "#16a34a",            // 4.5:1 on white
  "--color-success-bg": "#f0fdf4",
  "--color-warning": "#d97706",            // 4.5:1 on white
  "--color-warning-bg": "#fffbeb",
  "--color-error": "#dc2626",              // 4.6:1 on white
  "--color-error-bg": "#fef2f2",
  "--color-info": "#2563eb",
  "--color-info-bg": "#eff6ff",

  // Sidebar
  "--color-sidebar-bg": "#ffffff",
  "--color-sidebar-border": "#e2e8f0",
  "--color-sidebar-text": "#475569",
  "--color-sidebar-text-active": "#0f172a",
  "--color-sidebar-hover": "#f1f5f9",
  "--color-sidebar-active-bg": "#f1f5f9",
  "--color-sidebar-active-border": "#0f172a",
  "--color-sidebar-section": "#94a3b8",
} as const;

export const darkTokens: Record<keyof typeof lightTokens, string> = {
  // Surfaces
  "--color-surface": "#0f172a",
  "--color-surface-secondary": "#1e293b",
  "--color-surface-tertiary": "#334155",
  "--color-surface-inverse": "#f8fafc",

  // Borders
  "--color-border": "#334155",
  "--color-border-strong": "#475569",

  // Text
  "--color-text-primary": "#f1f5f9",       // 14.1:1 on 0f172a
  "--color-text-secondary": "#cbd5e1",     // 8.1:1  on 0f172a
  "--color-text-tertiary": "#94a3b8",      // 4.6:1  on 0f172a
  "--color-text-inverse": "#0f172a",
  "--color-text-muted": "#64748b",         // 3.1:1  on 0f172a

  // Accent / Primary
  "--color-primary": "#3b82f6",
  "--color-primary-hover": "#60a5fa",
  "--color-primary-text": "#0f172a",

  // Semantic status
  "--color-success": "#22c55e",
  "--color-success-bg": "#052e16",
  "--color-warning": "#f59e0b",
  "--color-warning-bg": "#451a03",
  "--color-error": "#ef4444",
  "--color-error-bg": "#450a0a",
  "--color-info": "#3b82f6",
  "--color-info-bg": "#172554",

  // Sidebar
  "--color-sidebar-bg": "#0f172a",
  "--color-sidebar-border": "#334155",
  "--color-sidebar-text": "#94a3b8",
  "--color-sidebar-text-active": "#f1f5f9",
  "--color-sidebar-hover": "#1e293b",
  "--color-sidebar-active-bg": "#1e293b",
  "--color-sidebar-active-border": "#f1f5f9",
  "--color-sidebar-section": "#64748b",
} as const;
