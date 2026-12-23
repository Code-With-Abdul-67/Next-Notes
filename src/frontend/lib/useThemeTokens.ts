"use client";
import { useEffect, useState } from "react";

export interface ThemeTokens {
  accent: string;      // --theme-accent
  bgPrimary: string;   // --theme-bg-primary
  cardBg: string;      // --theme-card-bg
  panelBg: string;     // --theme-glass-panel-bg
  ink: string;         // --theme-text-primary
  border: string;      // --theme-card-border
}

const FALLBACK: ThemeTokens = {
  accent: "#4f46e5", bgPrimary: "#0b0d12", cardBg: "#12141b",
  panelBg: "#111319", ink: "#e7eaf0", border: "rgba(255,255,255,0.07)",
};

const VARS: Record<keyof ThemeTokens, string> = {
  accent: "--theme-accent",
  bgPrimary: "--theme-bg-primary",
  cardBg: "--theme-card-bg",
  panelBg: "--theme-glass-panel-bg",
  ink: "--theme-text-primary",
  border: "--theme-card-border",
};

function read(): ThemeTokens {
  if (typeof window === "undefined") return FALLBACK;
  const cs = getComputedStyle(document.documentElement);
  const out = { ...FALLBACK };
  (Object.keys(VARS) as (keyof ThemeTokens)[]).forEach((k) => {
    const v = cs.getPropertyValue(VARS[k]).trim();
    if (v) out[k] = v;
  });
  return out;
}

/** Reads the live theme CSS variables; re-reads when ThemeContext rewrites them. */
export function useThemeTokens(): ThemeTokens {
  const [tokens, setTokens] = useState<ThemeTokens>(FALLBACK);
  useEffect(() => {
    const sync = () => setTokens(read());
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
    return () => mo.disconnect();
  }, []);
  return tokens;
}
