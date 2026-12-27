import type { AppNotification, ConsultRequest, Order, Report, SupportTicket } from "@/types";
import { getLibrary, spendCredits } from "./users";
import { REPORT_COST } from "../defaults";
import { run } from "../db";

export async function setSavedArea(userId: string, slug: string, saved: boolean) {
  if (saved) await run("INSERT INTO saved_areas (user_id, slug, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", [userId, slug, new Date().toISOString()]);
  else await run("DELETE FROM saved_areas WHERE user_id = ? AND slug = ?", [userId, slug]);
  return (await getLibrary(userId)).savedAreas;
}

export async function setCart(userId: string, slug: string | null) {
  await run("INSERT INTO carts (user_id, slug) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET slug = excluded.slug", [userId, slug]);
  return { cart: slug };
}

export async function addOrder(userId: string, order: Order) {
  await run(
    `INSERT INTO orders (id, user_id, title, amount, status, created_at, course_slug) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, id) DO UPDATE SET status = excluded.status`,
    [order.id, userId, order.title, order.amount, order.status, order.createdAt, order.courseSlug ?? null],
  );
  // Paying for a course empties the cart it came from.
  await run("DELETE FROM carts WHERE user_id = ? AND slug = ?", [userId, order.courseSlug ?? ""]);
  return order;
}

export async function addConsult(userId: string, consult: ConsultRequest) {
  await run(
    `INSERT INTO consults (id, user_id, topic, summary, day, slot, phone, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, id) DO UPDATE SET status = excluded.status`,
    [consult.id, userId, consult.topic, consult.summary, consult.day, consult.slot, consult.phone, consult.status, consult.createdAt],
  );
  return consult;
}

export async function setConsultStatus(userId: string, id: string, status: ConsultRequest["status"]) {
  await run("UPDATE consults SET status = ? WHERE user_id = ? AND id = ?", [status, userId, id]);
  return { id, status };
}

export async function addTicket(userId: string, ticket: SupportTicket) {
  await run("INSERT INTO tickets (id, user_id, category, message, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, id) DO NOTHING", [
    ticket.id,
    userId,
    ticket.category,
    ticket.message,
    ticket.createdAt,
  ]);
  return ticket;
}

export async function addNotification(userId: string, item: AppNotification) {
  await run(
    `INSERT INTO notifications (id, user_id, title, body, href, created_at, is_read) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, id) DO UPDATE SET title = excluded.title, body = excluded.body, href = excluded.href, is_read = excluded.is_read`,
    [item.id, userId, item.title, item.body, item.href, item.createdAt, item.read ? 1 : 0],
  );
  return item;
}

export async function markNotificationsRead(userId: string, id?: string) {
  if (id) await run("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND id = ?", [userId, id]);
  else await run("UPDATE notifications SET is_read = 1 WHERE user_id = ?", [userId]);
  return (await getLibrary(userId)).notifications;
}

/** A report costs credits; without enough of them nothing is written. */
export async function addReport(userId: string, report: Report) {
  const usage = await spendCredits(userId, REPORT_COST);
  if (!usage) return null;
  await run("INSERT INTO reports (id, user_id, title, areas, budget, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
    report.id,
    userId,
    report.title,
    JSON.stringify(report.areas),
    report.budget,
    report.createdAt,
  ]);
  return { report, credits: usage.credits };
}
