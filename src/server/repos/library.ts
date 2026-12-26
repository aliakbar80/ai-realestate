import type { AppNotification, ConsultRequest, Order, Report, SupportTicket } from "@/types";
import { getDb } from "../db";
import { getLibrary, spendCredits } from "./users";
import { REPORT_COST } from "../defaults";

export function setSavedArea(userId: string, slug: string, saved: boolean) {
  const db = getDb();
  if (saved) db.prepare("INSERT OR IGNORE INTO saved_areas (user_id, slug, created_at) VALUES (?, ?, ?)").run(userId, slug, new Date().toISOString());
  else db.prepare("DELETE FROM saved_areas WHERE user_id = ? AND slug = ?").run(userId, slug);
  return getLibrary(userId).savedAreas;
}

export function setCart(userId: string, slug: string | null) {
  getDb()
    .prepare("INSERT INTO carts (user_id, slug) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET slug = excluded.slug")
    .run(userId, slug);
  return { cart: slug };
}

export function addOrder(userId: string, order: Order) {
  getDb()
    .prepare(
      `INSERT INTO orders (id, user_id, title, amount, status, created_at, course_slug) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, id) DO UPDATE SET status = excluded.status`,
    )
    .run(order.id, userId, order.title, order.amount, order.status, order.createdAt, order.courseSlug ?? null);
  // Paying for a course empties the cart it came from.
  getDb().prepare("DELETE FROM carts WHERE user_id = ? AND slug = ?").run(userId, order.courseSlug ?? "");
  return order;
}

export function addConsult(userId: string, consult: ConsultRequest) {
  getDb()
    .prepare(
      `INSERT INTO consults (id, user_id, topic, summary, day, slot, phone, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, id) DO UPDATE SET status = excluded.status`,
    )
    .run(consult.id, userId, consult.topic, consult.summary, consult.day, consult.slot, consult.phone, consult.status, consult.createdAt);
  return consult;
}

export function setConsultStatus(userId: string, id: string, status: ConsultRequest["status"]) {
  getDb().prepare("UPDATE consults SET status = ? WHERE user_id = ? AND id = ?").run(status, userId, id);
  return { id, status };
}

export function addTicket(userId: string, ticket: SupportTicket) {
  getDb()
    .prepare(
      "INSERT INTO tickets (id, user_id, category, message, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, id) DO NOTHING",
    )
    .run(ticket.id, userId, ticket.category, ticket.message, ticket.createdAt);
  return ticket;
}

export function addNotification(userId: string, item: AppNotification) {
  getDb()
    .prepare(
      `INSERT INTO notifications (id, user_id, title, body, href, created_at, read) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, id) DO UPDATE SET title = excluded.title, body = excluded.body, href = excluded.href, read = excluded.read`,
    )
    .run(item.id, userId, item.title, item.body, item.href, item.createdAt, item.read ? 1 : 0);
  return item;
}

export function markNotificationsRead(userId: string, id?: string) {
  if (id) getDb().prepare("UPDATE notifications SET read = 1 WHERE user_id = ? AND id = ?").run(userId, id);
  else getDb().prepare("UPDATE notifications SET read = 1 WHERE user_id = ?").run(userId);
  return getLibrary(userId).notifications;
}

/** A report costs credits; without enough of them nothing is written. */
export function addReport(userId: string, report: Report) {
  const usage = spendCredits(userId, REPORT_COST);
  if (!usage) return null;
  getDb()
    .prepare("INSERT INTO reports (id, user_id, title, areas, budget, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(report.id, userId, report.title, JSON.stringify(report.areas), report.budget, report.createdAt);
  return { report, credits: usage.credits };
}
