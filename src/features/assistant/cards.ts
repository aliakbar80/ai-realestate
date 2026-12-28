/**
 * Cards are the app's way of drawing a result inside a reply. The numbers in them
 * come from the assistant itself: this file only checks the shape, so a broken or
 * invented block is dropped instead of being drawn.
 */
import { z } from "zod";
import { AREAS } from "@/mocks/areas";
import type { ActionCard, ChatBlock } from "@/types";

const money = z.number().min(0).max(1e15);
const line = (max = 400) => z.string().max(max);
const slug = z.enum(AREAS.map((area) => area.slug) as [string, ...string[]]);

const areaMatch = z.object({
  slug,
  name: line(60),
  sizeMin: z.number().min(0).max(10_000),
  sizeMax: z.number().min(0).max(10_000),
  price: line(80),
  metro: line(80),
  limitation: line(300),
  confidence: line(40),
  fits: z.boolean(),
});

const rows = <T extends z.ZodType>(row: T) => z.array(row).max(8);

const power = z.object({
  kind: z.literal("power"),
  totalAssets: money,
  reserved: money,
  loan: money,
  power: money,
  basis: z.enum(["profile", "sample", "stated"]),
  stated: z.object({ cash: money, gold: money }).optional(),
});

const area = z.object({
  kind: z.literal("area"),
  area: areaMatch,
  summary: line(600),
  highlights: line(400),
  services: line(400),
});

const price = z.object({
  kind: z.literal("price"),
  meters: z.number().min(0).max(10_000),
  budget: money,
  rows: rows(z.object({ name: line(60), min: money, max: money, gap: money })),
});

const loan = z.object({
  kind: z.literal("loan"),
  amount: money,
  annualPercent: z.number().min(0).max(200),
  months: z.number().int().min(1).max(360),
  monthly: money,
  total: money,
  interest: money,
});

const savings = z.object({
  kind: z.literal("savings"),
  area: line(60),
  meters: z.number().min(0).max(10_000),
  monthly: money,
  price: money,
  gap: money,
  months: z.number().min(0).max(1200),
});

const rent = z.object({
  kind: z.literal("rent"),
  deposit: money,
  rent: money,
  monthlyPercent: z.number().min(0).max(100),
  fullDeposit: money,
  fullRent: money,
});

const costs = z.object({
  kind: z.literal("costs"),
  price: money,
  rows: rows(z.object({ label: line(80), amount: money })),
});

const checklist = z.object({
  kind: z.literal("checklist"),
  title: line(120),
  say: line(400),
  groups: rows(z.object({ title: line(80), items: z.array(line(200)).max(10) })),
});

const capabilities = z.object({
  kind: z.literal("capabilities"),
  items: rows(z.object({ group: line(60), title: line(80), example: line(200) })),
});

const result = z.object({
  kind: z.literal("result"),
  title: line(120),
  headline: line(120),
  caption: line(200).optional(),
  rows: rows(z.object({ label: line(80), value: line(120) })),
  note: line(400),
  say: line(600),
});

const areas = z.object({
  kind: z.literal("areas"),
  areaMin: z.number().min(0).max(10_000),
  items: rows(areaMatch),
});

const compare = z.object({ kind: z.literal("compare"), items: rows(areaMatch) });

const scenarios = z.object({
  kind: z.literal("scenarios"),
  area: line(60),
  rows: rows(z.object({ label: line(80), power: money, sizeMin: z.number().min(0), sizeMax: z.number().min(0) })),
});

const market = z.object({
  kind: z.literal("market"),
  rates: rows(z.object({ id: line(60), name: line(80), value: line(60), change: z.number().nullable() })),
});

const courses = z.object({
  kind: z.literal("courses"),
  items: rows(z.object({ slug: line(80), title: line(120), price: money, freeLessons: z.number().int().min(0).max(100) })),
});

/** Every card the chat can draw, so the model is told exactly what it may send. */
export const BLOCK = z.discriminatedUnion("kind", [
  power, area, price, loan, savings, rent, costs, checklist, capabilities, result, areas, compare, scenarios, market, courses,
]);

const action = z.object({ title: line(80), description: line(200).optional(), href: z.string().startsWith("/").max(200) });

export const CARDS_ARGS = z.object({
  /** The cards to draw, in order, after the words of the reply. */
  blocks: z.array(BLOCK).max(3).optional(),
  /** One link to a screen that continues the answer. */
  action: action.optional(),
  /** Up to four short follow-up questions. */
  suggestions: z.array(line(80)).max(4).optional(),
});

export type Cards = z.infer<typeof CARDS_ARGS>;

/** What the model calls when it wants its numbers drawn. */
export const SHOW_CARDS = {
  type: "function" as const,
  function: {
    name: "show_cards",
    description:
      "Draw the numbers you calculated (buying power, affordable areas, prices, loan, savings, rent, costs, comparison, scenario) as cards under your reply. Send only values you computed yourself from the facts you were given.",
    parameters: z.toJSONSchema(CARDS_ARGS, { io: "input" }),
  },
};

/** The envelope is read loosely, so one broken card cannot throw away the good ones. */
const loose = z.object({
  blocks: z.array(z.unknown()).max(3).optional(),
  action: action.optional(),
  suggestions: z.array(line(80)).max(4).optional(),
});

/** Never trust the model's JSON: unknown cards or bad fields are dropped, not drawn. */
export function readCards(raw: unknown): { blocks: ChatBlock[]; action?: ActionCard; suggestions?: string[] } {
  const parsed = loose.safeParse(raw);
  if (!parsed.success) return { blocks: [] };
  const blocks = (parsed.data.blocks ?? []).flatMap((item) => {
    const card = BLOCK.safeParse(item);
    return card.success ? [card.data as ChatBlock] : [];
  });
  return { blocks, action: parsed.data.action, suggestions: parsed.data.suggestions };
}
