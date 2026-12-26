/**
 * Values shared by the server and the browser. Plain data and types only, so the
 * stores can start from the same defaults the API would give them.
 */
import type { CoursePromo } from "@/types";

/** What the chat does before an admin changes it. Stored in the database, not in the browser. */
export interface ChatbotSettings {
  active: boolean;
  welcome: string;
  instruction: string;
}

export interface ChatLimitSettings {
  freeMessages: number;
  warnAt: number;
}

export interface PromoSettings extends CoursePromo {
  enabled: boolean;
}

export interface AdminSettings {
  chatbot: ChatbotSettings;
  limit: ChatLimitSettings;
  promo: PromoSettings;
}

/** Admin forms save one section at a time; anything left out keeps its value. */
export interface AdminPatch {
  chatbot?: Partial<ChatbotSettings>;
  limit?: Partial<ChatLimitSettings>;
  promo?: Partial<PromoSettings>;
}

export const DEFAULT_ADMIN: AdminSettings = {
  chatbot: {
    active: true,
    welcome: "سلام! برای خرید یا سرمایه‌گذاری در ملک دنبال چه کمکی هستی؟",
    instruction: "هدف و بودجه را بپرس؛ تاریخ و منبع قیمت را نشان بده و برآورد را از قیمت قطعی متمایز کن.",
  },
  limit: { freeMessages: 5, warnAt: 1 },
  promo: {
    enabled: true,
    title: "اولین خرید هوشمند",
    text: "پیش از بازدید، بودجه و معیارهای انتخاب محله را یاد بگیر.",
    url: "https://example.com/course",
    button: "خرید در سایت دوره",
  },
};

export interface Preferences {
  theme: "light" | "dark" | "system";
  courseSuggestions: boolean;
  notifications: boolean;
  saveHistory: boolean;
  answerStyle: "concise" | "detailed";
}

export const DEFAULT_PREFERENCES: Preferences = {
  theme: "system",
  courseSuggestions: true,
  notifications: true,
  saveHistory: true,
  answerStyle: "concise",
};

/** Reports cost credits; the plan is free until a subscription is active. */
export const REPORT_COST = 3;
export const START_CREDITS = 3;
