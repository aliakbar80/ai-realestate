/**
 * Pure platform detection for the three shells: web, Telegram Mini App, Bale Mini App.
 * No React, no globals captured at import time — pass the environment in, so this
 * stays trivially testable. A platform is only reported when its SDK object is
 * ACTUALLY present (runtime-verified), never from user-agent alone: UA/referrer
 * are only used to decide whether to go LOOKING for the SDK.
 */

export type MiniAppPlatform = "telegram" | "bale";
export type MiniAppEnvironment = {
  /** Set when the matching SDK global exists. */
  telegram?: { WebApp?: { initData?: string } | null } | null;
  bale?: { WebApp?: { initData?: string } | null } | null;
};

/** Runtime truth: which platform's SDK is really here, if any. */
export function detectPlatform(env: MiniAppEnvironment): MiniAppPlatform | null {
  const telegramReady = Boolean(env.telegram?.WebApp && typeof env.telegram.WebApp.initData === "string" && env.telegram.WebApp.initData.length > 0);
  if (telegramReady) return "telegram";
  const baleReady = Boolean(env.bale?.WebApp && typeof env.bale.WebApp.initData === "string" && env.bale.WebApp.initData.length > 0);
  if (baleReady) return "bale";
  return null;
}

export interface SdkHints {
  userAgent: string;
  referrer: string;
  hash: string;
  search: string;
}

/** Should we go load the SDK scripts? False negatives are fine (we stay web); false positives just cost one 404-free script tag. */
export function sdkCandidates(hints: SdkHints): MiniAppPlatform[] {
  const haystack = `${hints.userAgent}\n${hints.referrer}\n${hints.hash}\n${hints.search}`.toLowerCase();
  const candidates: MiniAppPlatform[] = [];
  if (/telegram/.test(haystack)) candidates.push("telegram");
  if (/bale|ble\.ir/.test(haystack)) candidates.push("bale");
  return candidates;
}

export const SDK_URLS: Record<MiniAppPlatform, string> = {
  telegram: "https://telegram.org/js/telegram-web-app.js",
  bale: "https://tapi.bale.ai/miniapp.js",
};
