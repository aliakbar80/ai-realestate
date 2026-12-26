import type { AppNotification, FinancialProfile, Report } from "@/types";
import { seedConversations, seedNotifications, seedReports } from "@/mocks/seed";
import { getDb, one, transaction } from "../db";
import { DEFAULT_PREFERENCES, START_CREDITS, type Preferences } from "../defaults";
import { listConversations, saveConversation } from "./conversations";

export interface UserRow {
  id: string;
  phone: string | null;
  name: string;
  kind: "guest" | "phone";
  created_at: string;
}

export const findUser = (id: string) => one<UserRow>(getDb().prepare("SELECT * FROM users WHERE id = ?"), id);

export const findUserByPhone = (phone: string) => one<UserRow>(getDb().prepare("SELECT * FROM users WHERE phone = ?"), phone);

/** A brand-new visitor: their own demo content, so the app is never empty. */
export function createUser(id: string, options: { phone?: string; name?: string } = {}) {
  const db = getDb();
  const now = new Date().toISOString();
  transaction(db, () => {
    db.prepare("INSERT INTO users (id, phone, name, kind, created_at) VALUES (?, ?, ?, ?, ?)").run(
      id,
      options.phone ?? null,
      options.name ?? "مهمان",
      options.phone ? "phone" : "guest",
      now,
    );
    db.prepare("INSERT INTO usage (user_id, plan, credits, sent_messages) VALUES (?, 'free', ?, 0)").run(id, START_CREDITS);
    db.prepare("INSERT INTO preferences (user_id, data) VALUES (?, ?)").run(id, JSON.stringify(DEFAULT_PREFERENCES));
    for (const conversation of seedConversations()) saveConversation(id, conversation);
    const notification = db.prepare("INSERT INTO notifications (id, user_id, title, body, href, created_at, read) VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const item of seedNotifications()) {
      notification.run(item.id, id, item.title, item.body, item.href, item.createdAt, item.read ? 1 : 0);
    }
    const report = db.prepare("INSERT INTO reports (id, user_id, title, areas, budget, created_at) VALUES (?, ?, ?, ?, ?, ?)");
    for (const item of seedReports()) {
      report.run(item.id, id, item.title, JSON.stringify(item.areas), item.budget, item.createdAt);
    }
  });
  return findUser(id)!;
}

export function attachPhone(userId: string, phone: string, name: string) {
  getDb()
    .prepare("UPDATE users SET phone = ?, name = ?, kind = 'phone' WHERE id = ?")
    .run(phone, name, userId);
  return findUser(userId)!;
}

export function getProfile(userId: string): FinancialProfile | null {
  const row = one<{ data: string }>(getDb().prepare("SELECT data FROM profiles WHERE user_id = ?"), userId);
  return row ? (JSON.parse(row.data) as FinancialProfile) : null;
}

export function saveProfile(userId: string, profile: FinancialProfile) {
  getDb()
    .prepare("INSERT INTO profiles (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data")
    .run(userId, JSON.stringify(profile));
  return profile;
}

export function getPreferences(userId: string): Preferences {
  const row = one<{ data: string }>(getDb().prepare("SELECT data FROM preferences WHERE user_id = ?"), userId);
  return { ...DEFAULT_PREFERENCES, ...(row ? (JSON.parse(row.data) as Partial<Preferences>) : {}) };
}

export function patchPreferences(userId: string, patch: Partial<Preferences>) {
  const next = { ...getPreferences(userId), ...patch };
  getDb()
    .prepare("INSERT INTO preferences (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data")
    .run(userId, JSON.stringify(next));
  return next;
}

export interface Usage {
  plan: string;
  credits: number;
  sentMessages: number;
}

export function getUsage(userId: string): Usage {
  const row = one<{ plan: string; credits: number; sent_messages: number }>(
    getDb().prepare("SELECT plan, credits, sent_messages FROM usage WHERE user_id = ?"),
    userId,
  );
  return row ? { plan: row.plan, credits: row.credits, sentMessages: row.sent_messages } : { plan: "free", credits: START_CREDITS, sentMessages: 0 };
}

export function countMessage(userId: string) {
  getDb().prepare("UPDATE usage SET sent_messages = sent_messages + 1 WHERE user_id = ?").run(userId);
  return getUsage(userId);
}

export function spendCredits(userId: string, amount: number) {
  const usage = getUsage(userId);
  if (usage.credits < amount) return null;
  getDb().prepare("UPDATE usage SET credits = credits - ? WHERE user_id = ?").run(amount, userId);
  return getUsage(userId);
}

export function refundCredits(userId: string, amount: number) {
  getDb().prepare("UPDATE usage SET credits = credits + ? WHERE user_id = ?").run(amount, userId);
  return getUsage(userId);
}

export function choosePlan(userId: string, plan: "free" | "plus" | "pro", credits: number) {
  getDb()
    .prepare("UPDATE usage SET plan = ?, credits = credits + ? WHERE user_id = ?")
    .run(plan, credits, userId);
  return getUsage(userId);
}

export function getLibrary(userId: string) {
  const db = getDb();
  const rows = db.prepare("SELECT id, title, amount, status, created_at, course_slug FROM orders WHERE user_id = ? ORDER BY created_at DESC").all(userId) as Record<string, unknown>[];
  const orders = rows.map((row) => ({
    id: String(row.id),
    title: String(row.title),
    amount: Number(row.amount),
    status: String(row.status),
    createdAt: String(row.created_at),
    courseSlug: row.course_slug ? String(row.course_slug) : undefined,
  }));
  const cart = one<{ slug: string | null }>(db.prepare("SELECT slug FROM carts WHERE user_id = ?"), userId);
  const saved = db.prepare("SELECT slug FROM saved_areas WHERE user_id = ? ORDER BY created_at").all(userId) as { slug: string }[];
  const consults = db
    .prepare("SELECT id, topic, summary, day, slot, phone, status, created_at FROM consults WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId) as Record<string, unknown>[];
  const tickets = db.prepare("SELECT id, category, message, created_at FROM tickets WHERE user_id = ? ORDER BY created_at DESC").all(userId) as Record<string, unknown>[];
  const notifications = db
    .prepare("SELECT id, title, body, href, created_at, read FROM notifications WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId) as Record<string, unknown>[];
  const reports = db.prepare("SELECT id, title, areas, budget, created_at FROM reports WHERE user_id = ? ORDER BY created_at DESC").all(userId) as Record<string, unknown>[];

  return {
    savedAreas: saved.map((row) => row.slug),
    cart: cart?.slug ?? null,
    orders,
    consults: consults.map((row) => ({
      id: String(row.id),
      topic: String(row.topic),
      summary: String(row.summary),
      day: String(row.day),
      slot: String(row.slot),
      phone: String(row.phone),
      status: String(row.status),
      createdAt: String(row.created_at),
    })),
    tickets: tickets.map((row) => ({
      id: String(row.id),
      category: String(row.category),
      message: String(row.message),
      createdAt: String(row.created_at),
    })),
    notifications: notifications.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      body: String(row.body),
      href: String(row.href),
      createdAt: String(row.created_at),
      read: Boolean(row.read),
    })) as AppNotification[],
    reports: reports.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      areas: JSON.parse(String(row.areas)) as [string, string],
      budget: Number(row.budget),
      createdAt: String(row.created_at),
    })) as Report[],
  };
}

/** Everything we hold about a person, as one file they can keep. */
export function exportUser(userId: string) {
  const user = findUser(userId)!;
  return {
    exportedAt: new Date().toISOString(),
    user: { id: user.id, name: user.name, phone: user.phone },
    profile: getProfile(userId),
    preferences: getPreferences(userId),
    usage: getUsage(userId),
    library: getLibrary(userId),
    conversations: listConversations(userId),
  };
}

export function deleteUser(userId: string) {
  getDb().prepare("DELETE FROM users WHERE id = ?").run(userId);
}
