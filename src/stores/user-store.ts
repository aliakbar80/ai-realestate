import { create } from "zustand";
import { persist } from "zustand/middleware";
import { STORAGE_PREFIX } from "@/constants/app";
import type { FinancialProfile, ThemePreference } from "@/types";
import { jsonStorage } from "./storage";

export interface Preferences {
  theme: ThemePreference;
  courseSuggestions: boolean;
  notifications: boolean;
  saveHistory: boolean;
  answerStyle: "concise" | "detailed";
}

interface UserState {
  session: { name: string; phone: string } | null;
  pendingPhone: string;
  profile: FinancialProfile | null;
  preferences: Preferences;
  setSession: (session: UserState["session"]) => void;
  setPendingPhone: (phone: string) => void;
  setProfile: (profile: FinancialProfile | null) => void;
  setPreferences: (patch: Partial<Preferences>) => void;
  reset: () => void;
}

const initial = {
  session: null,
  pendingPhone: "",
  profile: null,
  preferences: {
    theme: "system",
    courseSuggestions: true,
    notifications: true,
    saveHistory: true,
    answerStyle: "concise",
  } satisfies Preferences as Preferences,
};

export const useUserStore = create<UserState>()(
  persist(
    (set) => ({
      ...initial,
      setSession: (session) => set({ session }),
      setPendingPhone: (pendingPhone) => set({ pendingPhone }),
      setProfile: (profile) => set({ profile }),
      setPreferences: (patch) => set((s) => ({ preferences: { ...s.preferences, ...patch } })),
      reset: () => set(initial),
    }),
    { name: `${STORAGE_PREFIX}.user.v1`, storage: jsonStorage, skipHydration: true },
  ),
);
