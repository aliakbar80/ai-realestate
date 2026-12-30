"use client";

/**
 * Mini App bridge for both Telegram and Bale (Bale's SDK is a compatible port of
 * Telegram's). Three hard rules this file keeps:
 *
 * 1. Bot tokens are never here — this file runs in the browser. Identity is the
 *    raw `initData` string, validated on the server against each platform's token.
 * 2. `initDataUnsafe` is used for display only (who to greet). It is never sent
 *    anywhere and never decides access — the server re-checks the signature.
 * 3. The plain website is unchanged: outside a Mini App no SDK is loaded,
 *    `platform` is "web" and every hook degrades to a no-op.
 */
import { createContext, useContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { authService } from "@/services";
import { refreshFromServer } from "@/stores/bootstrap";
import { useUserStore } from "@/stores/user-store";
import { useUiStore } from "@/stores/ui-store";
import { detectPlatform, sdkCandidates, SDK_URLS, type MiniAppPlatform } from "@/lib/mini-app/detect";
import type { MiniAppHapticStyle, MiniAppWebApp, MiniAppUser } from "@/lib/mini-app/types";

export type MiniAppOrWeb = MiniAppPlatform | "web";
export type HapticIntent = MiniAppHapticStyle | "success" | "warning" | "error" | "selection";

interface MiniAppContextValue {
  /** "web" outside any Mini App. */
  platform: MiniAppOrWeb;
  /** True inside Telegram and inside Bale. */
  isMiniApp: boolean;
  /** Display-only identity from initDataUnsafe. Never used for authorization. */
  user: MiniAppUser | null;
  colorScheme: "light" | "dark";
  /** Bale only: false when the user's Bale client is too old for mini apps. */
  isMiniAppSupported: boolean;
  /** The raw SDK object, for hooks in this module. Treat as read-only elsewhere. */
  app: MiniAppWebApp | null;
  haptic: (intent: HapticIntent) => void;
  close: () => void;
  expand: () => void;
}

const MiniAppContext = createContext<MiniAppContextValue | null>(null);
const noop = () => {};
const ssr: MiniAppContextValue = {
  platform: "web",
  isMiniApp: false,
  user: null,
  colorScheme: "light",
  isMiniAppSupported: true,
  app: null,
  haptic: noop,
  close: noop,
  expand: noop,
};

/** True when the environment strongly suggests a Mini App host; the runtime check after load is the real gate. */
function shouldLoadSdk(): { telegram: boolean; bale: boolean } {
  if (typeof window === "undefined") return { telegram: false, bale: false };
  const candidates = sdkCandidates({
    userAgent: navigator.userAgent || "",
    referrer: document.referrer || "",
    hash: window.location.hash,
    search: window.location.search,
  });
  const dev = process.env.NODE_ENV !== "production";
  const params = new URLSearchParams(window.location.search);
  return {
    telegram: candidates.includes("telegram") || Boolean(window.Telegram?.WebApp) || (dev && params.get("tg") === "1"),
    bale: candidates.includes("bale") || Boolean(window.Bale?.WebApp) || (dev && params.get("bale") === "1"),
  };
}

function loadScript(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${url}"]`);
    if (existing) {
      if (existing.dataset.loaded === "true") return resolve();
      existing.addEventListener("load", () => {
        existing.dataset.loaded = "true";
        resolve();
      });
      existing.addEventListener("error", () => reject(new Error("mini app sdk failed")));
      return;
    }
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    script.onerror = () => reject(new Error("mini app sdk failed"));
    document.head.appendChild(script);
  });
}

function detect(): MiniAppPlatform | null {
  if (typeof window === "undefined") return null;
  return detectPlatform({ telegram: window.Telegram, bale: window.Bale });
}

/** Applies the host's chrome: theme, viewport and colors. Bale sets --bale-* CSS vars itself. */
function applyChrome(webApp: MiniAppWebApp) {
  const root = document.documentElement;
  const dark = webApp.colorScheme === "dark";
  root.dataset.theme = dark ? "dark" : "light";
  const stableHeight = webApp.viewportStableHeight || webApp.viewportHeight;
  if (typeof stableHeight === "number" && stableHeight > 0) {
    root.style.setProperty("--miniapp-viewport-stable-height", `${stableHeight}px`);
  }
  try {
    webApp.setHeaderColor?.(dark ? "#1b2e66" : "#ffc501");
    webApp.setBackgroundColor?.(webApp.themeParams.bg_color ?? (dark ? "#1b2e66" : "#ffc501"));
  } catch {
    // Older clients: header/background coloring is cosmetic; ignore failures.
  }
}

export function MiniAppProvider({ children }: { children: ReactNode }) {
  const [app, setApp] = useState<MiniAppWebApp | null>(null);
  const [platform, setPlatform] = useState<MiniAppOrWeb>("web");
  const [user, setUser] = useState<MiniAppUser | null>(null);
  const [colorScheme, setColorScheme] = useState<"light" | "dark">("light");
  const [isMiniAppSupported, setIsMiniAppSupported] = useState(true);
  const signedInRef = useRef(false);

  // Boot a platform SDK once, only when the environment asks for it.
  useEffect(() => {
    const want = shouldLoadSdk();
    if (!want.telegram && !want.bale) return;
    let cancelled = false;
    const boot = async () => {
      // Load every candidate; runtime detection (below) is the real gate.
      const tasks: Promise<void>[] = [];
      if (want.telegram && !window.Telegram?.WebApp) tasks.push(loadScript(SDK_URLS.telegram));
      if (want.bale && !window.Bale?.WebApp) tasks.push(loadScript(SDK_URLS.bale));
      await Promise.allSettled(tasks);
      if (cancelled) return;
      const found = detect();
      const webApp = found === "telegram" ? window.Telegram?.WebApp : found === "bale" ? window.Bale?.WebApp : undefined;
      if (!found || !webApp) return; // Loaded for nothing: stay a plain web app.
      webApp.ready();
      webApp.expand();
      applyChrome(webApp);
      setApp(webApp);
      setPlatform(found);
      setUser(webApp.initDataUnsafe?.user ?? null);
      setColorScheme(webApp.colorScheme === "dark" ? "dark" : "light");
      const onChrome = () => {
        applyChrome(webApp);
        setColorScheme(webApp.colorScheme === "dark" ? "dark" : "light");
      };
      webApp.onEvent("themeChanged", onChrome);
      webApp.onEvent("viewportChanged", onChrome);
      if (found === "bale" && webApp.isMiniAppSupported === false) {
        setIsMiniAppSupported(false);
        useUiStore.getState().showToast("نسخهٔ بلهٔ شما قدیمی است؛ برای تجربهٔ کامل به‌روزش کن.");
      }
    };
    void boot().catch(() => {
      // The SDK could not be fetched (offline, blocked): the app still works as a website.
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Inside a Mini App, sign in with the raw initData the first time (the server
  // decides whether it trusts it). Failure just leaves the visitor as a guest.
  useEffect(() => {
    if (platform === "web" || signedInRef.current) return;
    const session = useUserStore.getState().session;
    if (session) {
      signedInRef.current = true;
      return;
    }
    signedInRef.current = true;
    const signIn = platform === "telegram" ? authService.telegram() : authService.bale();
    void signIn
      .then(() => refreshFromServer().catch(() => {}))
      .catch(() => {
        // Not signed in: the app remains fully usable as a guest.
      });
  }, [platform]);

  const haptic = useCallback(
    (intent: HapticIntent) => {
      const feedback = app?.HapticFeedback;
      if (!feedback) return;
      try {
        if (intent === "success" || intent === "warning" || intent === "error") feedback.notificationOccurred(intent);
        else if (intent === "selection") feedback.selectionChanged();
        else feedback.impactOccurred(intent);
      } catch {
        // Haptics are best-effort.
      }
    },
    [app],
  );

  const close = useCallback(() => app?.close(), [app]);
  const expand = useCallback(() => app?.expand(), [app]);

  const value = useMemo<MiniAppContextValue>(
    () => ({ platform, isMiniApp: platform !== "web", user, colorScheme, isMiniAppSupported, app, haptic, close, expand }),
    [platform, user, colorScheme, isMiniAppSupported, app, haptic, close, expand],
  );

  return <MiniAppContext.Provider value={value}>{children}</MiniAppContext.Provider>;
}

export function useMiniApp(): MiniAppContextValue {
  return useContext(MiniAppContext) ?? ssr;
}

/** Native BackButton for a screen: shows while mounted, hides after. Works in Telegram and Bale. */
export function useMiniAppBack(onBack: () => void, active = true) {
  const { app } = useMiniApp();
  const handlerRef = useRef(onBack);
  useEffect(() => {
    handlerRef.current = onBack;
  }, [onBack]);
  useEffect(() => {
    if (!app || !active) return;
    const handler = () => handlerRef.current();
    app.BackButton.onClick(handler);
    app.BackButton.show();
    return () => {
      app.BackButton.offClick(handler);
      app.BackButton.hide();
    };
  }, [app, active]);
}

/** Telegram MainButton while mounted — Telegram only; Bale has no MainButton (docs: BackButton/SettingsButton only). */
export function useMiniAppMainButton(text: string, onClick: () => void, active = true) {
  const { app } = useMiniApp();
  const handlerRef = useRef(onClick);
  useEffect(() => {
    handlerRef.current = onClick;
  }, [onClick]);
  const supported = Boolean(app?.MainButton);
  useEffect(() => {
    if (!app?.MainButton || !active) return;
    const button = app.MainButton;
    button.setText(text);
    button.setParams({ is_visible: true });
    const handler = () => handlerRef.current();
    button.onClick(handler);
    button.show();
    return () => {
      button.offClick(handler);
      button.hide();
    };
  }, [app, active, text, supported]);
}
