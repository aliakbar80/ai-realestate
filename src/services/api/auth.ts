import { api } from "./client";
import type { AuthService } from "../types";

type SessionUser = { name: string; phone: string | null; signedIn: boolean };

/** Real login: the server issues the code, checks it and keeps the session cookie. */
export const apiAuthService: AuthService = {
  async requestCode(phone) {
    const result = await api<{ demoCode?: string }>("/api/auth/code", { method: "POST", body: { phone } });
    return { demoCode: result.demoCode };
  },
  async verifyCode(phone, code) {
    const { user } = await api<{ user: SessionUser }>("/api/auth/verify", { method: "POST", body: { phone, code } });
    return { name: user.name, phone: user.phone ?? phone };
  },
  async telegram() {
    // Inside Telegram, identity is the raw initData Telegram injected; the server
    // validates it against the bot token. Outside, the server falls back to demo.
    const initData = typeof window === "undefined" ? undefined : window.Telegram?.WebApp?.initData || undefined;
    const { user } = await api<{ user: SessionUser }>("/api/auth/telegram", { method: "POST", body: initData ? { initData } : {} });
    return { name: user.name, phone: user.phone ?? "" };
  },
  async bale() {
    // Same contract for Bale: the raw initData, validated server-side against the Bale bot token (docs.bale.ai/miniapp).
    const initData = typeof window === "undefined" ? undefined : window.Bale?.WebApp?.initData || undefined;
    const { user } = await api<{ user: SessionUser }>("/api/auth/bale", { method: "POST", body: initData ? { initData } : {} });
    return { name: user.name, phone: user.phone ?? "" };
  },
  async signOut() {
    await api("/api/auth/signout", { method: "POST" });
  },
};
