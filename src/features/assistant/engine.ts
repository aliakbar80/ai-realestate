/**
 * Everything that can be calculated is calculated here, in the app.
 * A language model only has to comment on the results, which keeps token use small.
 */
import { areaRange, calculateBuyingPower } from "@/features/finance/buying-power";
import { priceRange } from "@/features/areas/area-parts";
import { AREAS } from "@/mocks/areas";
import { COURSES } from "@/mocks/courses";
import { MARKET_RATES } from "@/mocks/market";
import type { AreaMatch, ChatBlock, FinancialProfile, Toman } from "@/types";

export type Intent = "power" | "areas" | "compare" | "market" | "courses" | "consult" | "report" | "general";

const has = (text: string, ...words: string[]) => words.some((w) => text.includes(w));

export function detectIntent(input: string): Intent {
  const text = input.replace(/ي/g, "ی").replace(/ك/g, "ک");
  if (has(text, "مقایسه")) return "compare";
  if (has(text, "محله", "منطقه", "کجا", "هم‌بودجه")) return "areas";
  if (has(text, "ارزیابی", "آموزش", "دوره", "یاد")) return "courses";
  // A statement of one's budget («۵ میلیارد دارم، بخشی طلاست») is about buying power, not the market.
  if (!has(text, "میلیارد") && has(text, "طلا", "دلار", "ارز", "سکه", "بازار")) return "market";
  if (has(text, "کارشناس", "مشاور انسانی", "تماس")) return "consult";
  if (has(text, "گزارش")) return "report";
  if (has(text, "قدرت خرید", "بودجه", "سرمایه", "میلیارد", "دارم", "ذخیره", "وام")) return "power";
  return "general";
}

export function powerBlock(profile: FinancialProfile, sample: boolean) {
  const { totalAssets, deductions, loan, power } = calculateBuyingPower(profile);
  return { kind: "power", totalAssets, reserved: deductions, loan, power, sample } satisfies ChatBlock;
}

/** Areas ordered by whether the budget is enough, then by how well they match. */
export function matchAreas(power: Toman, areaMin: number): AreaMatch[] {
  const rank = { high: 0, medium: 1, low: 2 };
  return [...AREAS]
    .sort((a, b) => rank[a.fit] - rank[b.fit])
    .map((area) => {
      const size = areaRange(power, area.pricePerMeterMin, area.pricePerMeterMax);
      const { slug, name, metro, limitation, confidence } = area;
      return { slug, name, metro, limitation, confidence, price: priceRange(area), sizeMin: size.min, sizeMax: size.max, fits: size.max > 0 && size.max >= areaMin };
    })
    .sort((a, b) => Number(b.fits) - Number(a.fits));
}

export function scenarioBlock(profile: FinancialProfile) {
  const nonCash = profile.gold + profile.currency;
  const area = matchAreas(calculateBuyingPower(profile).power, profile.areaMin)[0]!;
  const source = AREAS.find((a) => a.slug === area.slug)!;
  const row = (label: string, change: Partial<FinancialProfile>) => {
    const { power } = calculateBuyingPower({ ...profile, ...change });
    const size = areaRange(power, source.pricePerMeterMin, source.pricePerMeterMax);
    return { label, power, sizeMin: size.min, sizeMax: size.max };
  };
  return {
    kind: "scenarios",
    area: area.name,
    rows: [
      row("طلا و ارز را نگه دارم", { convertible: 0 }),
      row("طبق برنامهٔ فعلی", {}),
      row("همه را تبدیل کنم", { convertible: nonCash }),
    ],
  } satisfies ChatBlock;
}

export const marketBlock = (): ChatBlock => ({ kind: "market", rates: MARKET_RATES });

export const coursesBlock = (): ChatBlock => ({
  kind: "courses",
  items: COURSES.slice(0, 3).map((c) => ({ slug: c.slug, title: c.title, price: c.price, freeLessons: c.lessons.filter((l) => l.free).length })),
});
