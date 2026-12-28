import { getCatalog } from "@/server/repos/catalog";
import type { FinancialProfile } from "@/types";

/**
 * Everything the assistant needs in order to do the maths itself: the user's own
 * numbers and the catalogue (areas, prices, plans, courses). It is sent as data,
 * never as a pre-computed answer.
 */
export async function buildFacts(profile: FinancialProfile | null) {
  const catalog = await getCatalog();
  return JSON.stringify({
    today: new Date().toISOString().slice(0, 10),
    unit: "Every amount is in Toman; area sizes are square metres.",
    profile,
    areas: catalog.areas.map((area) => ({
      slug: area.slug,
      name: area.name,
      district: area.district,
      city: area.city,
      fit: area.fit,
      pricePerMeterMin: area.pricePerMeterMin,
      pricePerMeterMax: area.pricePerMeterMax,
      confidence: area.confidence,
      summary: area.summary,
      highlights: area.highlights,
      limitation: area.limitation,
      metro: area.metro,
      services: area.services,
    })),
    market: catalog.market,
    plans: catalog.plans,
    courses: catalog.courses.map((course) => ({
      slug: course.slug,
      title: course.title,
      price: course.price,
      lessons: course.lessons.length,
      freeLessons: course.lessons.filter((lesson) => lesson.free).length,
    })),
  });
}
