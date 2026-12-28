import type { AdminSettings, Preferences } from "@/server/defaults";
import type { AppNotification, Area, ConsultRequest, Conversation, Course, FinancialProfile, MarketRate, Order, Plan, Report, SupportTicket } from "@/types";
import { api } from "./client";

export interface Usage {
  plan: Plan["id"] | string;
  credits: number;
  sentMessages: number;
}

export interface Library {
  savedAreas: string[];
  cart: string | null;
  orders: Order[];
  consults: ConsultRequest[];
  tickets: SupportTicket[];
  notifications: AppNotification[];
  reports: Report[];
}

export interface BootstrapData {
  user: { id: string; name: string; phone: string | null; signedIn: boolean };
  profile: FinancialProfile | null;
  preferences: Preferences;
  usage: Usage;
  library: Library;
  conversations: Conversation[];
  admin: AdminSettings;
  catalog: { areas: Area[]; courses: Course[]; market: MarketRate[]; plans: Plan[] };
}

/** One call brings the whole account: identity, money profile, library, history and content. */
export const fetchBootstrap = () => api<BootstrapData>("/api/bootstrap");

export const saveProfile = (profile: FinancialProfile) => api<{ profile: FinancialProfile }>("/api/me/profile", { method: "PUT", body: profile });
export const patchPreferences = (patch: Partial<Preferences>) => api<{ preferences: Preferences }>("/api/me/preferences", { method: "PATCH", body: patch });
export const saveConversation = (conversation: Conversation, keepalive = false) =>
  api<{ saved: boolean }>(`/api/conversations/${encodeURIComponent(conversation.id)}`, { method: "PUT", body: conversation, keepalive });
export const removeConversation = (id: string) => api(`/api/conversations/${encodeURIComponent(id)}`, { method: "DELETE" });
export const clearConversations = () => api("/api/conversations", { method: "DELETE" });
export const saveArea = (slug: string, saved: boolean) => api<{ savedAreas: string[] }>("/api/saved-areas", { method: "PUT", body: { slug, saved } });
export const saveCart = (slug: string | null) => api<{ cart: string | null }>("/api/cart", { method: "PUT", body: { slug } });
export const saveOrder = (order: Order) => api<{ order: Order }>("/api/orders", { method: "POST", body: order });
export const saveConsult = (consult: ConsultRequest) => api<{ consult: ConsultRequest }>("/api/consults", { method: "POST", body: consult });
export const cancelConsult = (id: string) => api(`/api/consults/${encodeURIComponent(id)}`, { method: "PATCH", body: { status: "cancelled" } });
export const saveTicket = (ticket: SupportTicket) => api<{ ticket: SupportTicket }>("/api/tickets", { method: "POST", body: ticket });
export const saveNotification = (item: AppNotification) => api<{ notification: AppNotification }>("/api/notifications", { method: "POST", body: item });
export const readNotifications = (id?: string) => api<{ notifications: AppNotification[] }>("/api/notifications/read", { method: "POST", body: id ? { id } : {} });
export const saveReport = (report: Report) => api<{ report: Report; credits: number }>("/api/reports", { method: "POST", body: report });
export const choosePlan = (plan: Plan["id"]) => api<{ usage: Usage }>("/api/plan", { method: "PUT", body: { plan } });
export const countMessage = () => api<Usage>("/api/usage", { method: "POST", body: { delta: 1 } });
export const saveAdminSettings = (patch: Partial<AdminSettings>) => api<AdminSettings>("/api/admin/settings", { method: "PUT", body: patch });
export const deleteAccount = () => api<{ ok: true }>("/api/me", { method: "DELETE" });
