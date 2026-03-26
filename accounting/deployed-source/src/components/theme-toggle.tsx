"use client";

import { useTheme } from "@/components/theme-provider";
import type { ColorMode } from "@/lib/design-tokens";

const icons: Record<"light" | "dark" | "system", string> = {
  light: "☀️",
  dark: "🌙",
  system: "💻",
};

const cycle: ColorMode[] = ["light", "dark", "system"];

export function ThemeToggle() {
  const { mode, setMode } = useTheme();

  const next = () => {
    const idx = cycle.indexOf(mode);
    setMode(cycle[(idx + 1) % cycle.length]);
  };

  return (
    <button
      onClick={next}
      aria-label={`Theme: ${mode}. Click to switch.`}
      title={`Theme: ${mode}`}
      className="p-1.5 rounded transition-colors hover:bg-[var(--color-surface-tertiary)] text-sm"
    >
      {icons[mode]}
    </button>
  );
}
