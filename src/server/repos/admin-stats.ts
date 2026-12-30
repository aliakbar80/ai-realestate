/**
 * Aggregate product metrics for the admin dashboard. Every number here is a
 * real COUNT/SUM over the database — nothing is sampled, nothing is invented.
 * When a table is empty the metric is 0, which is the truth.
 */
import { all, one } from "../db";
import { resolveConfig } from "../env-config";

export interface AdminStats {
  users: number;
  orders: number;
  tickets: number;
  messages: number;
  conversations: number;
  consults: number;
  pendingConsults: number;
  savedReports: number;
  sentMessages: number;
  knowledgeDocs: number;
  newUsersToday: number;
  newConversationsToday: number;
  unreadNotifications: number;
}

export async function getAdminStats(): Promise<AdminStats> {
  const [users, orders, tickets, messages, conversations, consults, pendingConsults, savedReports, sentMessages, knowledgeDocs, newUsersToday, newConversationsToday, unreadNotifications] =
    await Promise.all([
      one<{ n: number }>("SELECT COUNT(*) AS n FROM users", []),
      one<{ n: number }>("SELECT COUNT(*) AS n FROM orders", []),
      one<{ n: number }>("SELECT COUNT(*) AS n FROM tickets", []),
      one<{ n: number }>("SELECT COUNT(*) AS n FROM messages", []),
      one<{ n: number }>("SELECT COUNT(*) AS n FROM conversations", []),
      one<{ n: number }>("SELECT COUNT(*) AS n FROM consults", []),
      one<{ n: number }>("SELECT COUNT(*) AS n FROM consults WHERE status = 'pending'", []),
      one<{ n: number }>("SELECT COUNT(*) AS n FROM reports", []),
      one<{ n: number }>("SELECT COALESCE(SUM(sent_messages), 0) AS n FROM usage", []),
      one<{ n: number }>("SELECT COUNT(*) AS n FROM knowledge_docs", []),
      one<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE created_at >= date('now')", []),
      one<{ n: number }>("SELECT COUNT(*) AS n FROM conversations WHERE created_at >= date('now')", []),
      one<{ n: number }>("SELECT COUNT(*) AS n FROM notifications WHERE is_read = 0", []),
    ]);
  return {
    users: users?.n ?? 0,
    orders: orders?.n ?? 0,
    tickets: tickets?.n ?? 0,
    messages: messages?.n ?? 0,
    conversations: conversations?.n ?? 0,
    consults: consults?.n ?? 0,
    pendingConsults: pendingConsults?.n ?? 0,
    savedReports: savedReports?.n ?? 0,
    sentMessages: sentMessages?.n ?? 0,
    knowledgeDocs: knowledgeDocs?.n ?? 0,
    newUsersToday: newUsersToday?.n ?? 0,
    newConversationsToday: newConversationsToday?.n ?? 0,
    unreadNotifications: unreadNotifications?.n ?? 0,
  };
}

/** AI route configuration — names only, never the key. Read through the panel-effective config. */
export async function getAdminAiInfo() {
  const cfg = Object.fromEntries((await resolveConfig()).map((entry) => [entry.def.key, entry.value]));
  const base = cfg.AI_BASE_URL || "https://api.gapgpt.ir/v1";
  let host = base;
  try {
    host = new URL(base).host;
  } catch {
    /* keep the raw string if it is not a URL */
  }
  return {
    model: cfg.AI_MODEL || "gpt-6-luna",
    fallbackModel: cfg.AI_FALLBACK_MODEL || "gapgpt/deepseek-v4.1-flash",
    baseURLHost: host,
    keyConfigured: Boolean(cfg.AI_API_KEY),
  };
}

/** Plan distribution of accounts — real GROUP BY over the usage table. */
export async function getPlanDistribution() {
  return all<{ plan: string; accounts: number; sent: number }>(
    "SELECT plan, COUNT(*) AS accounts, COALESCE(SUM(sent_messages), 0) AS sent FROM usage GROUP BY plan ORDER BY accounts DESC",
    [],
  );
}

/** Recent operational lists — real rows only, bounded for the dashboard. */
export async function getAdminLists() {
  const [users, tickets, consults, orders] = await Promise.all([
    all<{ id: string; name: string; kind: string; created_at: string }>(
      "SELECT id, name, kind, created_at FROM users ORDER BY created_at DESC LIMIT 8",
      [],
    ),
    all<{ user_id: string; id: string; category: string; message: string; created_at: string }>(
      "SELECT user_id, id, category, message, created_at FROM tickets ORDER BY created_at DESC LIMIT 8",
      [],
    ),
    all<{ user_id: string; id: string; topic: string; summary: string; created_at: string; status: string }>(
      "SELECT user_id, id, topic, summary, created_at, status FROM consults ORDER BY created_at DESC LIMIT 8",
      [],
    ),
    all<{ user_id: string; id: string; title: string; amount: number; status: string; created_at: string }>(
      "SELECT user_id, id, title, amount, status, created_at FROM orders ORDER BY created_at DESC LIMIT 8",
      [],
    ),
  ]);
  return { users, tickets, consults, orders };
}
