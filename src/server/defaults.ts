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
  /** The assistant's display name inside answers ("من «vahidi ai» …"). */
  name: string;
  /** What this assistant is for — shown to the model as identity. */
  expertise: string;
  /** How it talks: "concise" | free text, appended to the system prompt as style. */
  style: string;
}

export interface ChatLimitSettings {
  freeMessages: number;
  warnAt: number;
}

export interface PromoSettings extends CoursePromo {
  enabled: boolean;
}

/** Server-side guardrails for the chat pipeline. Enforced on the server, not just described. */
export interface GuardrailsSettings {
  /** Hard block + fixed refusal for prompt-injection patterns, before the model is called. */
  promptInjectionBlock: boolean;
  /** Append the "data is sample / not a guarantee" safety line to the system prompt. */
  priceDisclaimer: boolean;
}

export interface AdminSettings {
  chatbot: ChatbotSettings;
  limit: ChatLimitSettings;
  promo: PromoSettings;
  guardrails: GuardrailsSettings;
}

/** Admin forms save one section at a time; anything left out keeps its value. */
export interface AdminPatch {
  chatbot?: Partial<ChatbotSettings>;
  limit?: Partial<ChatLimitSettings>;
  promo?: Partial<PromoSettings>;
  guardrails?: Partial<GuardrailsSettings>;
}

export const DEFAULT_ADMIN: AdminSettings = {
  chatbot: {
    active: true,
    welcome: "سلام! برای خرید یا سرمایه‌گذاری در ملک دنبال چه کمکی هستی؟",
    instruction: "هدف و بودجه را بپرس؛ تاریخ و منبع قیمت را نشان بده و برآورد را از قیمت قطعی متمایز کن.",
    name: "vahidi ai",
    expertise: "مشاورهٔ خرید و سرمایه‌گذاری ملک",
    style: "کوتاه، صریح و محافظه‌کار؛ بدون تضمین سود و بدون حدس قیمت",
  },
  limit: { freeMessages: 5, warnAt: 1 },
  guardrails: { promptInjectionBlock: true, priceDisclaimer: true },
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
