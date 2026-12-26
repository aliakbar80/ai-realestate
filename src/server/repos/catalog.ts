import type { Area, Course, MarketRate, Plan } from "@/types";
import { all, getDb, one } from "../db";

function list<T>(kind: string): T[] {
  const rows = all<{ data: string }>(getDb().prepare("SELECT data FROM catalog WHERE kind = ? ORDER BY position"), kind);
  return rows.map((row) => JSON.parse(row.data) as T);
}

function byKey<T>(kind: string, key: string): T | null {
  const row = one<{ data: string }>(getDb().prepare("SELECT data FROM catalog WHERE kind = ? AND key = ?"), kind, key);
  return row ? (JSON.parse(row.data) as T) : null;
}

// Areas, courses, rates and plans are content, not user data: they live in the
// database and are served by the API instead of being fetched from a website.
export const listAreas = () => list<Area>("area");
export const findArea = (slug: string) => byKey<Area>("area", slug);
export const listCourses = () => list<Course>("course");
export const findCourse = (slug: string) => byKey<Course>("course", slug);
export const listMarketRates = () => list<MarketRate>("market");
export const listPlans = () => list<Plan>("plan");

export function getCatalog() {
  return { areas: listAreas(), courses: listCourses(), market: listMarketRates(), plans: listPlans() };
}
