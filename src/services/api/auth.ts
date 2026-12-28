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
    const { user } = await api<{ user: SessionUser }>("/api/auth/telegram", { method: "POST" });
    return { name: user.name, phone: user.phone ?? "" };
  },
  async signOut() {
    await api("/api/auth/signout", { method: "POST" });
  },
};
