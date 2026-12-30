import type { AppNotification, FinancialProfile, Report } from "@/types";
import { seedConversations, seedNotifications, seedReports } from "@/mocks/seed";
import { all, one, run, transaction } from "../db";
import { DEFAULT_PREFERENCES, START_CREDITS, type Preferences } from "../defaults";
import { listConversations, saveConversation } from "./conversations";

export interface UserRow {
  id: string;
  phone: string | null;
  name: string;
  kind: "guest" | "phone" | "telegram" | "bale";
  telegram_id: string | null;
  bale_id: string | null;
  created_at: string;
}

export const findUser = (id: string) => one<UserRow>("SELECT * FROM users WHERE id = ?", [id]);

export const findUserByPhone = (phone: string) => one<UserRow>("SELECT * FROM users WHERE phone = ?", [phone]);

export const findUserByTelegramId = (telegramId: string) => one<UserRow>("SELECT * FROM users WHERE telegram_id = ?", [telegramId]);

export const findUserByBaleId = (baleId: string) => one<UserRow>("SELECT * FROM users WHERE bale_id = ?", [baleId]);

/** A brand-new visitor: their own demo content, so the app is never empty. */
export async function createUser(id: string, options: { phone?: string; name?: string; telegram?: { id: string; name: string }; bale?: { id: string; name: string } } = {}) {
  const now = new Date().toISOString();
  const messenger = options.telegram ?? options.bale;
  const name = options.name ?? messenger?.name ?? "مهمان";
  const kind = options.phone ? "phone" : options.telegram ? "telegram" : options.bale ? "bale" : "guest";
  await transaction(async () => {
    await run("INSERT INTO users (id, phone, name, kind, telegram_id, bale_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", [
      id,
      options.phone ?? null,
      name,
      kind,
      options.telegram?.id ?? null,
      options.bale?.id ?? null,
      now,
    ]);
    await run("INSERT INTO usage (user_id, plan, credits, sent_messages) VALUES (?, 'free', ?, 0)", [id, START_CREDITS]);
    await run("INSERT INTO preferences (user_id, data) VALUES (?, ?)", [id, JSON.stringify(DEFAULT_PREFERENCES)]);
    for (const conversation of seedConversations()) await saveConversation(id, conversation);
    for (const item of seedNotifications()) {
      await run("INSERT INTO notifications (user_id, id, title, body, href, created_at, is_read) VALUES (?, ?, ?, ?, ?, ?, ?)", [
        id,
        item.id,
        item.title,
        item.body,
        item.href,
        item.createdAt,
        item.read ? 1 : 0,
      ]);
    }
    for (const item of seedReports()) {
      await run("INSERT INTO reports (user_id, id, title, areas, budget, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
        id,
        item.id,
        item.title,
        JSON.stringify(item.areas),
        item.budget,
        item.createdAt,
      ]);
    }
  });
  return (await findUser(id))!;
}

export async function attachPhone(userId: string, phone: string, name: string) {
  await run("UPDATE users SET phone = ?, name = ?, kind = 'phone' WHERE id = ?", [phone, name, userId]);
  return (await findUser(userId))!;
}

/** Links a messenger account to this user row; name/phone untouched for phone accounts. */
export type AttachMessengerResult = { status: "linked" } | { status: "already-linked" } | { status: "taken"; user: UserRow };
/** @deprecated Use AttachMessengerResult; kept for the Telegram route and tests. */
export type AttachTelegramResult = AttachMessengerResult;

const PLATFORM_COLUMN = { telegram: "telegram_id", bale: "bale_id" } as const;
const PLATFORM_KIND = { telegram: "telegram", bale: "bale" } as const;
type MessengerPlatform = keyof typeof PLATFORM_COLUMN;

async function attachMessenger(platform: MessengerPlatform, userId: string, messengerId: string, name: string): Promise<AttachMessengerResult> {
  const column = PLATFORM_COLUMN[platform]; // constant from our own map, never user input
  const existing = await one<UserRow>(`SELECT * FROM users WHERE ${column} = ?`, [messengerId]);
  if (existing) return existing.id === userId ? { status: "already-linked" } : { status: "taken", user: existing };
  const user = (await findUser(userId))!;
  if (user[column]) return { status: "already-linked" };
  // A guest keeps its id and its data; a phone account stays a phone account and gains the link.
  await run(
    `UPDATE users SET ${column} = ?, name = CASE WHEN name IN ('مهمان', 'کاربر vahidi ai') THEN ? ELSE name END, kind = CASE WHEN kind = 'guest' THEN ? ELSE kind END WHERE id = ?`,
    [messengerId, name, PLATFORM_KIND[platform], userId],
  );
  return { status: "linked" };
}

export const attachTelegram = (userId: string, telegramId: string, name: string) => attachMessenger("telegram", userId, telegramId, name);
export const attachBale = (userId: string, baleId: string, name: string) => attachMessenger("bale", userId, baleId, name);

export async function getProfile(userId: string): Promise<FinancialProfile | null> {
  const row = await one<{ data: string }>("SELECT data FROM profiles WHERE user_id = ?", [userId]);
  return row ? (JSON.parse(row.data) as FinancialProfile) : null;
}

export async function saveProfile(userId: string, profile: FinancialProfile) {
  await run("INSERT INTO profiles (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data", [
    userId,
    JSON.stringify(profile),
  ]);
  return profile;
}

export async function getPreferences(userId: string): Promise<Preferences> {
  const row = await one<{ data: string }>("SELECT data FROM preferences WHERE user_id = ?", [userId]);
  return { ...DEFAULT_PREFERENCES, ...(row ? (JSON.parse(row.data) as Partial<Preferences>) : {}) };
}

export async function patchPreferences(userId: string, patch: Partial<Preferences>) {
  const next = { ...(await getPreferences(userId)), ...patch };
  await run("INSERT INTO preferences (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data", [
    userId,
    JSON.stringify(next),
  ]);
  return next;
}

export interface Usage {
  plan: string;
  credits: number;
  sentMessages: number;
}

export async function getUsage(userId: string): Promise<Usage> {
  const row = await one<{ plan: string; credits: number; sent_messages: number }>(
    "SELECT plan, credits, sent_messages FROM usage WHERE user_id = ?",
    [userId],
  );
  return row ? { plan: row.plan, credits: Number(row.credits), sentMessages: Number(row.sent_messages) } : { plan: "free", credits: START_CREDITS, sentMessages: 0 };
}

export async function countMessage(userId: string) {
  await run("UPDATE usage SET sent_messages = sent_messages + 1 WHERE user_id = ?", [userId]);
  return getUsage(userId);
}

export async function spendCredits(userId: string, amount: number) {
  const usage = await getUsage(userId);
  if (usage.credits < amount) return null;
  await run("UPDATE usage SET credits = credits - ? WHERE user_id = ?", [amount, userId]);
  return getUsage(userId);
}

export async function refundCredits(userId: string, amount: number) {
  await run("UPDATE usage SET credits = credits + ? WHERE user_id = ?", [amount, userId]);
  return getUsage(userId);
}

export async function choosePlan(userId: string, plan: "free" | "plus" | "pro", credits: number) {
  await run("UPDATE usage SET plan = ?, credits = credits + ? WHERE user_id = ?", [plan, credits, userId]);
  return getUsage(userId);
}

export async function getLibrary(userId: string) {
  const [orders, cart, saved, consults, tickets, notifications, reports] = await Promise.all([
    all<{ id: string; title: string; amount: number; status: string; created_at: string; course_slug: string | null }>(
      "SELECT id, title, amount, status, created_at, course_slug FROM orders WHERE user_id = ? ORDER BY created_at DESC",
      [userId],
    ),
    one<{ slug: string | null }>("SELECT slug FROM carts WHERE user_id = ?", [userId]),
    all<{ slug: string }>("SELECT slug FROM saved_areas WHERE user_id = ? ORDER BY created_at", [userId]),
    all<{ id: string; topic: string; summary: string; day: string; slot: string; phone: string; status: string; created_at: string }>(
      "SELECT id, topic, summary, day, slot, phone, status, created_at FROM consults WHERE user_id = ? ORDER BY created_at DESC",
      [userId],
    ),
    all<{ id: string; category: string; message: string; created_at: string }>(
      "SELECT id, category, message, created_at FROM tickets WHERE user_id = ? ORDER BY created_at DESC",
      [userId],
    ),
    all<{ id: string; title: string; body: string; href: string; created_at: string; is_read: number }>(
      "SELECT id, title, body, href, created_at, is_read FROM notifications WHERE user_id = ? ORDER BY created_at DESC",
      [userId],
    ),
    all<{ id: string; title: string; areas: string; budget: number; created_at: string }>(
      "SELECT id, title, areas, budget, created_at FROM reports WHERE user_id = ? ORDER BY created_at DESC",
      [userId],
    ),
  ]);

  return {
    savedAreas: saved.map((row) => row.slug),
    cart: cart?.slug ?? null,
    orders: orders.map((row) => ({
      id: row.id,
      title: row.title,
      amount: Number(row.amount),
      status: row.status,
      createdAt: row.created_at,
      courseSlug: row.course_slug ?? undefined,
    })),
    consults: consults.map((row) => ({
      id: row.id,
      topic: row.topic,
      summary: row.summary,
      day: row.day,
      slot: row.slot,
      phone: row.phone,
      status: row.status,
      createdAt: row.created_at,
    })),
    tickets: tickets.map((row) => ({ id: row.id, category: row.category, message: row.message, createdAt: row.created_at })),
    notifications: notifications.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      href: row.href,
      createdAt: row.created_at,
      read: Boolean(Number(row.is_read)),
    })) as AppNotification[],
    reports: reports.map((row) => ({
      id: row.id,
      title: row.title,
      areas: JSON.parse(row.areas) as [string, string],
      budget: Number(row.budget),
      createdAt: row.created_at,
    })) as Report[],
  };
}

/** Everything we hold about a person, as one file they can keep. */
export async function exportUser(userId: string) {
  const user = (await findUser(userId))!;
  const [profile, preferences, usage, library, conversations] = await Promise.all([
    getProfile(userId),
    getPreferences(userId),
    getUsage(userId),
    getLibrary(userId),
    listConversations(userId),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    user: { id: user.id, name: user.name, phone: user.phone },
    profile,
    preferences,
    usage,
    library,
    conversations,
  };
}

export async function deleteUser(userId: string) {
  await run("DELETE FROM users WHERE id = ?", [userId]);
}
