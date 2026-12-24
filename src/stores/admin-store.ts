import { create } from "zustand";
import { persist } from "zustand/middleware";
import { STORAGE_PREFIX } from "@/constants/app";
import type { CoursePromo } from "@/types";
import { jsonStorage } from "./storage";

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

interface AdminState {
  chatbot: ChatbotSettings;
  limit: ChatLimitSettings;
  promo: PromoSettings;
  setChatbot: (chatbot: ChatbotSettings) => void;
  setLimit: (limit: ChatLimitSettings) => void;
  setPromo: (promo: PromoSettings) => void;
}

/** Sample defaults taken from the admin frames. */
const initial = {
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

export const useAdminStore = create<AdminState>()(
  persist(
    (set) => ({
      ...initial,
      setChatbot: (chatbot) => set({ chatbot }),
      setLimit: (limit) => set({ limit }),
      setPromo: (promo) => set({ promo }),
    }),
    { name: `${STORAGE_PREFIX}.admin.v2`, storage: jsonStorage, skipHydration: true },
  ),
);
