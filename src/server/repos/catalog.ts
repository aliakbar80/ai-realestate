import type { Area, Course, MarketRate, Plan } from "@/types";
import { all, one } from "../db";

async function list<T>(kind: string): Promise<T[]> {
  const rows = await all<{ data: string }>("SELECT data FROM catalog WHERE kind = ? ORDER BY position", [kind]);
  return rows.map((row) => JSON.parse(row.data) as T);
}

async function byKey<T>(kind: string, key: string): Promise<T | null> {
  const row = await one<{ data: string }>("SELECT data FROM catalog WHERE kind = ? AND key = ?", [kind, key]);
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

export async function getCatalog() {
  const [areas, courses, market, plans] = await Promise.all([listAreas(), listCourses(), listMarketRates(), listPlans()]);
  return { areas, courses, market, plans };
}
