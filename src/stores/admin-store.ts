import { create } from "zustand";
import { persist } from "zustand/middleware";
import { STORAGE_PREFIX } from "@/constants/app";
import { DEFAULT_ADMIN, type AdminSettings, type ChatbotSettings, type ChatLimitSettings, type GuardrailsSettings, type PromoSettings } from "@/server/defaults";
import { jsonStorage } from "./storage";
import { syncAdmin } from "./sync";

export type { ChatbotSettings, ChatLimitSettings, GuardrailsSettings, PromoSettings };

interface AdminState extends AdminSettings {
  setChatbot: (chatbot: ChatbotSettings) => void;
  setLimit: (limit: ChatLimitSettings) => void;
  setPromo: (promo: PromoSettings) => void;
  setGuardrails: (guardrails: GuardrailsSettings) => void;
  applyServer: (settings: AdminSettings) => void;
}

/** The chat's behaviour is a setting of the product, so it lives on the server. */
export const useAdminStore = create<AdminState>()(
  persist(
    (set) => ({
      ...DEFAULT_ADMIN,
      setChatbot: (chatbot) => {
        set({ chatbot });
        syncAdmin({ chatbot });
      },
      setLimit: (limit) => {
        set({ limit });
        syncAdmin({ limit });
      },
      setPromo: (promo) => {
        set({ promo });
        syncAdmin({ promo });
      },
      setGuardrails: (guardrails) => {
        set({ guardrails });
        syncAdmin({ guardrails });
      },
      applyServer: (settings) => set(settings),
    }),
    { name: `${STORAGE_PREFIX}.admin.v2`, storage: jsonStorage, skipHydration: true },
  ),
);
