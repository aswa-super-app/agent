"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ColorMode } from "@/lib/design-tokens";
import { THEME_STORAGE_KEY } from "@/lib/design-tokens";

interface ThemeCtx {
  mode: ColorMode;
  resolved: "light" | "dark";
  setMode: (m: ColorMode) => void;
}

const ThemeContext = createContext<ThemeCtx>({
  mode: "system",
  resolved: "light",
  setMode: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

function resolveMode(mode: ColorMode): "light" | "dark" {
  if (mode !== "system") return mode;
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ColorMode>("system");
  const [resolved, setResolved] = useState<"light" | "dark">("light");

  // Initialise from localStorage
  useEffect(() => {
    const stored = localStorage.getItem(THEME_STORAGE_KEY) as ColorMode | null;
    if (stored && ["light", "dark", "system"].includes(stored)) {
      setModeState(stored);
    }
  }, []);

  // Sync resolved value and data-theme attribute
  useEffect(() => {
    const r = resolveMode(mode);
    setResolved(r);
    document.documentElement.setAttribute("data-theme", r);
  }, [mode]);

  // Listen for OS preference changes when mode === "system"
  useEffect(() => {
    if (mode !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => {
      const r = resolveMode("system");
      setResolved(r);
      document.documentElement.setAttribute("data-theme", r);
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [mode]);

  const setMode = useCallback((m: ColorMode) => {
    setModeState(m);
    localStorage.setItem(THEME_STORAGE_KEY, m);
  }, []);

  return (
    <ThemeContext value={{ mode, resolved, setMode }}>
      {children}
    </ThemeContext>
  );
}
