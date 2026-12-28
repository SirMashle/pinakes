"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

interface TelegramWebAppInstance {
  initData: string;
  initDataUnsafe?: {
    user?: {
      id: number;
      first_name?: string;
      last_name?: string;
      username?: string;
    };
  };
  platform?: string;
  colorScheme?: "light" | "dark";
  isExpanded?: boolean;
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  BackButton?: {
    isVisible: boolean;
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
  HapticFeedback?: {
    impactOccurred: (style: "light" | "medium" | "heavy" | "rigid" | "soft") => void;
    notificationOccurred: (type: "error" | "success" | "warning") => void;
    selectionChanged: () => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
  }
}

export type ArchiveTheme = "obsidian" | "vellum";

interface EnvironmentContextValue {
  isTelegram: boolean;
  initData: string;
  platformLabel: string;
  custodianName: string | null;
  theme: ArchiveTheme;
  setTheme: (theme: ArchiveTheme) => void;
  toggleTheme: () => void;
  haptic: (kind: "selection" | "light" | "medium" | "success" | "warning" | "error") => void;
  bindBackButton: (handler: (() => void) | null) => void;
}

const EnvironmentContext = createContext<EnvironmentContextValue>({
  isTelegram: false,
  initData: "",
  platformLabel: "PWA · АВТОНОМНЫЙ СВОД",
  custodianName: null,
  theme: "obsidian",
  setTheme: () => {},
  toggleTheme: () => {},
  haptic: () => {},
  bindBackButton: () => {},
});

export function ArchiveEnvironmentProvider({ children }: { children: React.ReactNode }) {
  const [isTelegram, setIsTelegram] = useState(false);
  const [initData, setInitData] = useState("");
  const [custodianName, setCustodianName] = useState<string | null>(null);
  const [theme, setThemeState] = useState<ArchiveTheme>("obsidian");

  useEffect(() => {
    const stored = window.localStorage.getItem("pinakes-theme");
    if (stored === "obsidian" || stored === "vellum") {
      setThemeState(stored);
      document.documentElement.setAttribute("data-theme", stored);
    } else {
      document.documentElement.setAttribute("data-theme", "obsidian");
    }

    const tg = window.Telegram?.WebApp;
    if (tg && (tg.initData || tg.initDataUnsafe?.user)) {
      setIsTelegram(true);
      setInitData(tg.initData ?? "");
      const u = tg.initDataUnsafe?.user;
      if (u) {
        const fullName = [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username || null;
        setCustodianName(fullName);
      }
      try {
        tg.ready();
        tg.expand();
      } catch {
        // Ignore desktop WebView quirks
      }
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    window.localStorage.setItem("pinakes-theme", theme);

    const tg = window.Telegram?.WebApp;
    if (tg) {
      const hex = theme === "vellum" ? "#EAE3D2" : "#090807";
      try {
        tg.setHeaderColor?.(hex);
        tg.setBackgroundColor?.(hex);
      } catch {
        // Older Telegram clients may restrict arbitrary hex
      }
    }
  }, [theme]);

  // Sync layout to the visible viewport so mobile keyboards do not cover dialogs
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;

    const applyViewport = () => {
      const height = vv ? vv.height : window.innerHeight;
      const top = vv ? vv.offsetTop : 0;
      root.style.setProperty("--vvh", `${Math.round(height)}px`);
      root.style.setProperty("--vv-top", `${Math.round(top)}px`);
    };

    applyViewport();
    vv?.addEventListener("resize", applyViewport);
    vv?.addEventListener("scroll", applyViewport);
    window.addEventListener("resize", applyViewport);
    window.addEventListener("orientationchange", applyViewport);

    return () => {
      vv?.removeEventListener("resize", applyViewport);
      vv?.removeEventListener("scroll", applyViewport);
      window.removeEventListener("resize", applyViewport);
      window.removeEventListener("orientationchange", applyViewport);
    };
  }, []);

  const setTheme = useCallback((next: ArchiveTheme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === "obsidian" ? "vellum" : "obsidian"));
  }, []);

  const haptic = useCallback(
    (kind: "selection" | "light" | "medium" | "success" | "warning" | "error") => {
      try {
        const hf = window.Telegram?.WebApp?.HapticFeedback;
        if (hf) {
          if (kind === "selection") hf.selectionChanged();
          else if (kind === "light" || kind === "medium") hf.impactOccurred(kind);
          else hf.notificationOccurred(kind);
          return;
        }
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          navigator.vibrate(kind === "error" ? [15, 30, 15] : 8);
        }
      } catch {
        // Haptic feedback must never block UI actions
      }
    },
    []
  );

  const bindBackButton = useCallback((handler: (() => void) | null) => {
    try {
      const bb = window.Telegram?.WebApp?.BackButton;
      if (!bb) return;
      if (handler) {
        bb.show();
        bb.onClick(handler);
      } else {
        bb.hide();
      }
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo<EnvironmentContextValue>(
    () => ({
      isTelegram,
      initData,
      platformLabel: isTelegram ? "TELEGRAM · MINI APP" : "PWA · АВТОНОМНЫЙ СВОД",
      custodianName,
      theme,
      setTheme,
      toggleTheme,
      haptic,
      bindBackButton,
    }),
    [isTelegram, initData, custodianName, theme, setTheme, toggleTheme, haptic, bindBackButton]
  );

  return <EnvironmentContext.Provider value={value}>{children}</EnvironmentContext.Provider>;
}

export function useArchiveEnvironment(): EnvironmentContextValue {
  return useContext(EnvironmentContext);
}
