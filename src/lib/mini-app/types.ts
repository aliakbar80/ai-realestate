/**
 * One typed surface for both messenger Mini App SDKs (Telegram + Bale).
 * Telegram: https://telegram.org/js/telegram-web-app.js — window.Telegram.WebApp
 * Bale:     https://tapi.bale.ai/miniapp.js                 — window.Bale.WebApp
 * The two SDKs are near-identical (Bale's is a compatible port); this file types
 * the shared subset we rely on, plus Bale's extras. initDataUnsafe is display-only.
 */

export interface MiniAppThemeParams {
  bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  secondary_bg_color?: string;
  header_bg_color?: string;
  accent_text_color?: string;
  section_bg_color?: string;
  section_separator_color?: string;
  subtitle_text_color?: string;
  destructive_text_color?: string;
  /** Bale only: background of the bottom bar. */
  bottom_bar_bg_color?: string;
  /** Bale only: section header text colour. */
  section_header_text_color?: string;
}

export interface MiniAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  /** Bale only. */
  photo_url?: string;
  allows_write_to_pm?: boolean;
}

export interface MiniAppButton {
  show(): void;
  hide(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
  isVisible: boolean;
}

export interface MiniAppMainButton extends MiniAppButton {
  setText(text: string): void;
  setParams(params: { color?: string; text_color?: string; is_active?: boolean; is_visible?: boolean }): void;
  showProgress(leaveActive?: boolean): void;
  hideProgress(): void;
}

export type MiniAppHapticStyle = "light" | "medium" | "heavy" | "rigid" | "soft";

export interface MiniAppWebApp {
  initData: string;
  initDataUnsafe: { user?: MiniAppUser; start_param?: string; auth_date?: number | string; query_id?: string };
  version: string;
  colorScheme: "light" | "dark";
  themeParams: MiniAppThemeParams;
  ready(): void;
  expand(): void;
  close(): void;
  onEvent(event: string, cb: () => void): void;
  offEvent(event: string, cb: () => void): void;
  BackButton: MiniAppButton;
  /** Telegram only — Bale has no MainButton. */
  MainButton?: MiniAppMainButton;
  HapticFeedback?: {
    impactOccurred(style: MiniAppHapticStyle): void;
    notificationOccurred(type: "error" | "success" | "warning"): void;
    selectionChanged(): void;
  };
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  /** Telegram only. */
  setBottomBarColor?(color: string): void;
  /** Telegram only: platform identifier like "tdesktop" | "android" | "ios". */
  platform?: string;
  /** Telegram only: px height of the expanded viewport. */
  viewportHeight?: number;
  viewportStableHeight?: number;
  isExpanded?: boolean;
  /** Bale only: opens through the Bale web client iframe (true) or a native app. */
  isIframe?: boolean;
  /** Bale only: false when the user's Bale client is too old — show an update notice. */
  isMiniAppSupported?: boolean;
  /** Bale only: Settings menu entry in the header context menu. */
  SettingsButton?: MiniAppButton;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: MiniAppWebApp };
    Bale?: { WebApp?: MiniAppWebApp };
  }
}
