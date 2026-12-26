import { create } from "zustand";
import { persist } from "zustand/middleware";
import { STORAGE_PREFIX } from "@/constants/app";
import { DEFAULT_PREFERENCES, type Preferences } from "@/server/defaults";
import type { FinancialProfile } from "@/types";
import { jsonStorage } from "./storage";
import { syncPreferences, syncProfile } from "./sync";

export type { Preferences };

interface UserState {
  session: { name: string; phone: string } | null;
  pendingPhone: string;
  /** The code the server just issued; with no SMS gateway it is shown on screen. */
  demoCode: string;
  profile: FinancialProfile | null;
  preferences: Preferences;
  setSession: (session: UserState["session"]) => void;
  setPendingPhone: (phone: string) => void;
  setDemoCode: (code: string) => void;
  setProfile: (profile: FinancialProfile | null) => void;
  setPreferences: (patch: Partial<Preferences>) => void;
  /** Values that came from the server: stored, not sent back. */
  applyServer: (patch: Partial<Pick<UserState, "session" | "profile" | "preferences">>) => void;
  reset: () => void;
}

const initial = {
  session: null,
  pendingPhone: "",
  demoCode: "",
  profile: null,
  preferences: DEFAULT_PREFERENCES,
};

export const useUserStore = create<UserState>()(
  persist(
    (set) => ({
      ...initial,
      setSession: (session) => set({ session }),
      setPendingPhone: (pendingPhone) => set({ pendingPhone }),
      setDemoCode: (demoCode) => set({ demoCode }),
      setProfile: (profile) => {
        set({ profile });
        if (profile) syncProfile(profile);
      },
      setPreferences: (patch) => {
        set((s) => ({ preferences: { ...s.preferences, ...patch } }));
        syncPreferences(patch);
      },
      applyServer: (patch) => set(patch),
      reset: () => set(initial),
    }),
    { name: `${STORAGE_PREFIX}.user.v1`, storage: jsonStorage, skipHydration: true },
  ),
);
