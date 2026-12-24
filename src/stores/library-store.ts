import { create } from "zustand";
import { persist } from "zustand/middleware";
import { STORAGE_PREFIX } from "@/constants/app";
import { seedNotifications, seedReports } from "@/mocks/seed";
import type { AppNotification, ConsultRequest, Order, Plan, Report, SupportTicket } from "@/types";
import { jsonStorage } from "./storage";
import { useUserStore } from "./user-store";

interface LibraryState {
  seeded: boolean;
  savedAreas: string[];
  cart: string | null;
  orders: Order[];
  consults: ConsultRequest[];
  tickets: SupportTicket[];
  notifications: AppNotification[];
  reports: Report[];
  plan: Plan["id"];
  credits: number;
  /** Accepted chat messages, counted per account and never reset by deleting chats. */
  sentMessages: number;
  countMessage: () => void;
  seed: () => void;
  toggleSavedArea: (slug: string) => void;
  setCart: (slug: string | null) => void;
  addOrder: (order: Order) => void;
  addConsult: (consult: ConsultRequest) => void;
  cancelConsult: (id: string) => void;
  addTicket: (ticket: SupportTicket) => void;
  notify: (n: Omit<AppNotification, "read" | "createdAt">) => void;
  markRead: (id?: string) => void;
  addReport: (report: Report) => boolean;
  choosePlan: (plan: Plan) => void;
  reset: () => void;
}

const initial = {
  seeded: false,
  savedAreas: [] as string[],
  cart: null,
  orders: [] as Order[],
  consults: [] as ConsultRequest[],
  tickets: [] as SupportTicket[],
  notifications: [] as AppNotification[],
  reports: [] as Report[],
  plan: "free" as Plan["id"],
  credits: 3,
  sentMessages: 0,
};

export const REPORT_COST = 3;

export const useLibraryStore = create<LibraryState>()(
  persist(
    (set, get) => ({
      ...initial,
      countMessage: () => set((s) => ({ sentMessages: s.sentMessages + 1 })),
      seed: () =>
        set((s) => (s.seeded ? s : { seeded: true, notifications: seedNotifications(), reports: seedReports() })),
      toggleSavedArea: (slug) =>
        set((s) => ({
          savedAreas: s.savedAreas.includes(slug) ? s.savedAreas.filter((x) => x !== slug) : [...s.savedAreas, slug],
        })),
      setCart: (cart) => set({ cart }),
      addOrder: (order) => set((s) => ({ orders: [order, ...s.orders], cart: null })),
      addConsult: (consult) => set((s) => ({ consults: [consult, ...s.consults] })),
      cancelConsult: (id) =>
        set((s) => ({ consults: s.consults.map((c) => (c.id === id ? { ...c, status: "cancelled" } : c)) })),
      addTicket: (ticket) => set((s) => ({ tickets: [ticket, ...s.tickets] })),
      notify: (n) => {
        if (!useUserStore.getState().preferences.notifications) return;
        set((s) => ({ notifications: [{ ...n, read: false, createdAt: new Date().toISOString() }, ...s.notifications] }));
      },
      markRead: (id) =>
        set((s) => ({ notifications: s.notifications.map((n) => (!id || n.id === id ? { ...n, read: true } : n)) })),
      addReport: (report) => {
        if (get().credits < REPORT_COST) return false;
        set((s) => ({ reports: [report, ...s.reports], credits: s.credits - REPORT_COST }));
        return true;
      },
      choosePlan: (plan) => set((s) => ({ plan: plan.id, credits: s.credits + plan.credits })),
      reset: () => set({ ...initial, seeded: true }),
    }),
    { name: `${STORAGE_PREFIX}.library.v1`, storage: jsonStorage, skipHydration: true },
  ),
);
