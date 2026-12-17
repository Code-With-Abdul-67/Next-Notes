"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export interface NitroTheme {
  id: string;
  name: string;
  category: "gradient" | "dark" | "retro" | "cyberpunk" | "nature";
  description: string;
  previewColors: string[];
  bgPrimary: string;
  bgSecondary: string;
  bgRadial: string;
  accent: string;
  accentGlow: string;
  cardBg: string;
  cardBorder: string;
  glassPanelBg: string;
  textPrimary: string;
  textMuted: string;
}

/**
 * Sober, enterprise-grade theme palettes. Every theme uses the same solid
 * neutral foundation (no radial glows, no neon, no glass blur); only the
 * restrained accent hue differs. Keeps the theme switcher functional while
 * the app stays professional.
 */
export const NITRO_THEMES: NitroTheme[] = [
  {
    id: "default-blurple",
    name: "Midnight Indigo",
    category: "dark",
    description: "Deep charcoal with a refined indigo accent",
    previewColors: ["#4F46E5", "#12141B", "#0B0D12"],
    bgPrimary: "#0B0D12",
    bgSecondary: "#12141B",
    bgRadial: "none",
    accent: "#4F46E5",
    accentGlow: "rgba(0,0,0,0)",
    cardBg: "rgba(255,255,255,0.02)",
    cardBorder: "rgba(255,255,255,0.07)",
    glassPanelBg: "#111319",
    textPrimary: "#E7EAF0",
    textMuted: "rgba(231,234,240,0.5)",
  },
  {
    id: "cyber-neon",
    name: "Steel Blue",
    category: "dark",
    description: "Charcoal with a restrained steel-blue accent",
    previewColors: ["#3B82F6", "#12141B", "#0B0D12"],
    bgPrimary: "#0B0D12",
    bgSecondary: "#12141B",
    bgRadial: "none",
    accent: "#3B82F6",
    accentGlow: "rgba(0,0,0,0)",
    cardBg: "rgba(255,255,255,0.02)",
    cardBorder: "rgba(255,255,255,0.07)",
    glassPanelBg: "#111319",
    textPrimary: "#E7EAF0",
    textMuted: "rgba(231,234,240,0.5)",
  },
  {
    id: "sunset-vaporwave",
    name: "Deep Teal",
    category: "dark",
    description: "Charcoal with a deep teal accent",
    previewColors: ["#0D9488", "#12141B", "#0B0D12"],
    bgPrimary: "#0B0D12",
    bgSecondary: "#12141B",
    bgRadial: "none",
    accent: "#0D9488",
    accentGlow: "rgba(0,0,0,0)",
    cardBg: "rgba(255,255,255,0.02)",
    cardBorder: "rgba(255,255,255,0.07)",
    glassPanelBg: "#111319",
    textPrimary: "#E7EAF0",
    textMuted: "rgba(231,234,240,0.5)",
  },
  {
    id: "sakura-blossom",
    name: "Muted Rose",
    category: "dark",
    description: "Charcoal with a muted rose accent",
    previewColors: ["#BE123C", "#12141B", "#0B0D12"],
    bgPrimary: "#0B0D12",
    bgSecondary: "#12141B",
    bgRadial: "none",
    accent: "#BE123C",
    accentGlow: "rgba(0,0,0,0)",
    cardBg: "rgba(255,255,255,0.02)",
    cardBorder: "rgba(255,255,255,0.07)",
    glassPanelBg: "#111319",
    textPrimary: "#E7EAF0",
    textMuted: "rgba(231,234,240,0.5)",
  },
  {
    id: "emerald-matrix",
    name: "Forest Emerald",
    category: "dark",
    description: "Charcoal with a forest-emerald accent",
    previewColors: ["#047857", "#12141B", "#0B0D12"],
    bgPrimary: "#0B0D12",
    bgSecondary: "#12141B",
    bgRadial: "none",
    accent: "#047857",
    accentGlow: "rgba(0,0,0,0)",
    cardBg: "rgba(255,255,255,0.02)",
    cardBorder: "rgba(255,255,255,0.07)",
    glassPanelBg: "#111319",
    textPrimary: "#E7EAF0",
    textMuted: "rgba(231,234,240,0.5)",
  },
  {
    id: "crimson-abyss",
    name: "Crimson",
    category: "dark",
    description: "Charcoal with a deep crimson accent",
    previewColors: ["#B91C1C", "#12141B", "#0B0D12"],
    bgPrimary: "#0B0D12",
    bgSecondary: "#12141B",
    bgRadial: "none",
    accent: "#B91C1C",
    accentGlow: "rgba(0,0,0,0)",
    cardBg: "rgba(255,255,255,0.02)",
    cardBorder: "rgba(255,255,255,0.07)",
    glassPanelBg: "#111319",
    textPrimary: "#E7EAF0",
    textMuted: "rgba(231,234,240,0.5)",
  },
  {
    id: "amoled-pitch",
    name: "Graphite Noir",
    category: "dark",
    description: "Near-black charcoal with a slate-graphite accent",
    previewColors: ["#64748B", "#12141B", "#0B0D12"],
    bgPrimary: "#0B0D12",
    bgSecondary: "#12141B",
    bgRadial: "none",
    accent: "#64748B",
    accentGlow: "rgba(0,0,0,0)",
    cardBg: "rgba(255,255,255,0.02)",
    cardBorder: "rgba(255,255,255,0.07)",
    glassPanelBg: "#111319",
    textPrimary: "#E7EAF0",
    textMuted: "rgba(231,234,240,0.5)",
  },
  {
    id: "solar-amber",
    name: "Brushed Amber",
    category: "dark",
    description: "Charcoal with a brushed-amber accent",
    previewColors: ["#B45309", "#12141B", "#0B0D12"],
    bgPrimary: "#0B0D12",
    bgSecondary: "#12141B",
    bgRadial: "none",
    accent: "#B45309",
    accentGlow: "rgba(0,0,0,0)",
    cardBg: "rgba(255,255,255,0.02)",
    cardBorder: "rgba(255,255,255,0.07)",
    glassPanelBg: "#111319",
    textPrimary: "#E7EAF0",
    textMuted: "rgba(231,234,240,0.5)",
  },
  {
    id: "retro-synthwave",
    name: "Deep Violet",
    category: "dark",
    description: "Charcoal with a deep muted-violet accent",
    previewColors: ["#6D28D9", "#12141B", "#0B0D12"],
    bgPrimary: "#0B0D12",
    bgSecondary: "#12141B",
    bgRadial: "none",
    accent: "#6D28D9",
    accentGlow: "rgba(0,0,0,0)",
    cardBg: "rgba(255,255,255,0.02)",
    cardBorder: "rgba(255,255,255,0.07)",
    glassPanelBg: "#111319",
    textPrimary: "#E7EAF0",
    textMuted: "rgba(231,234,240,0.5)",
  },
];

export interface CustomThemeSettings {
  activeThemeId: string;
  isCustom: boolean;
  customAccent?: string;
  customBgGradientStart?: string;
  customBgGradientEnd?: string;
  glowIntensity?: "low" | "medium" | "high";
  glassBlur?: "low" | "medium" | "high";
}

interface ThemeContextType {
  currentTheme: NitroTheme;
  themeSettings: CustomThemeSettings;
  setTheme: (themeId: string) => void;
  setCustomTheme: (settings: Partial<CustomThemeSettings>) => void;
  resetToDefault: () => void;
  saveToServer: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_STORAGE_KEY = "next_notes_nitro_theme_config";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeSettings, setThemeSettings] = useState<CustomThemeSettings>({
    activeThemeId: "default-blurple",
    isCustom: false,
    glowIntensity: "medium",
    glassBlur: "medium",
  });

  const [mounted, setMounted] = useState(false);

  // Load initial theme from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setThemeSettings(parsed);
      }
    } catch {
      // Ignore fallback
    }
    setMounted(true);
  }, []);

  const activeTheme =
    NITRO_THEMES.find((t) => t.id === themeSettings.activeThemeId) || NITRO_THEMES[0];

  // Apply theme variables to document root (solid, sober — no radial, no blur)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const root = document.documentElement;

    const accent = themeSettings.isCustom && themeSettings.customAccent
      ? themeSettings.customAccent
      : activeTheme.accent;

    root.style.setProperty("--theme-accent", accent);
    root.style.setProperty("--theme-accent-glow", "rgba(0,0,0,0)");
    root.style.setProperty("--theme-bg-primary", activeTheme.bgPrimary);
    root.style.setProperty("--theme-bg-secondary", activeTheme.bgSecondary);
    root.style.setProperty("--theme-bg-radial", "none");
    root.style.setProperty("--theme-card-bg", activeTheme.cardBg);
    root.style.setProperty("--theme-card-border", activeTheme.cardBorder);
    root.style.setProperty("--theme-glass-panel-bg", activeTheme.glassPanelBg);
    root.style.setProperty("--theme-text-primary", activeTheme.textPrimary);
    root.style.setProperty("--theme-glass-blur", "0px");

    // Save to local storage
    try {
      localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(themeSettings));
    } catch {
      // ignore
    }
  }, [themeSettings, activeTheme]);

  const setTheme = (themeId: string) => {
    setThemeSettings((prev) => ({
      ...prev,
      activeThemeId: themeId,
      isCustom: false,
    }));
  };

  const setCustomTheme = (settings: Partial<CustomThemeSettings>) => {
    setThemeSettings((prev) => ({
      ...prev,
      ...settings,
      isCustom: true,
    }));
  };

  const resetToDefault = () => {
    const defaultSettings: CustomThemeSettings = {
      activeThemeId: "default-blurple",
      isCustom: false,
      glowIntensity: "medium",
      glassBlur: "medium",
    };
    setThemeSettings(defaultSettings);
  };

  const saveToServer = async () => {
    try {
      await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themeConfig: themeSettings }),
      });
    } catch (err) {
      console.error("Failed to sync theme with server", err);
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        currentTheme: activeTheme,
        themeSettings,
        setTheme,
        setCustomTheme,
        resetToDefault,
        saveToServer,
      }}
    >
      <div style={{ opacity: mounted ? 1 : 0, transition: "opacity 0.2s ease" }}>
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export function useNitroTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useNitroTheme must be used within a ThemeProvider");
  }
  return context;
}
