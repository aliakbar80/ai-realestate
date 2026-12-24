/**
 * The assistant's tool box. A model picks a tool and its arguments; the app does the maths
 * and draws the result. `toolDefinitions()` is what gets sent to the model, `runTool()` runs its choice.
 */
import { z } from "zod";
import { routes } from "@/constants/routes";
import { AREAS, findArea } from "@/mocks/areas";
import { DEMO_PROFILE } from "@/mocks/seed";
import type { ActionCard, ChatBlock, FinancialProfile, Toman } from "@/types";
import { installment, monthsToSave, rentConversion, transactionCosts } from "./calculators";
import { coursesBlock, marketBlock, matchAreas, powerBlock, scenarioBlock } from "./engine";

export interface ToolContext {
  profile: FinancialProfile | null;
  /** A budget the user stated earlier in this conversation; it wins over the profile. */
  stated?: { cash: Toman; gold: Toman };
}

interface ToolOutput {
  blocks: ChatBlock[];
  action?: ActionCard;
}

interface Tool<Args extends z.ZodType> {
  title: string;
  description: string;
  /** Shown to users as something they can ask. */
  example: string;
  activity: string;
  args: Args;
  run: (args: z.infer<Args>, context: ToolContext) => ToolOutput;
}

const tool = <Args extends z.ZodType>(definition: Tool<Args>) => definition;

const toman = z.number().min(0).describe("Toman");
const slug = z.enum(AREAS.map((a) => a.slug) as [string, ...string[]]);

export function budgetOf({ profile, stated }: ToolContext) {
  const base = profile ?? DEMO_PROFILE;
  if (!stated) return { profile: base, basis: profile ? ("profile" as const) : ("sample" as const) };
  const own: FinancialProfile = { ...base, ...stated, currency: 0, convertible: stated.gold, reserve: 0, transactionCost: 0, loan: "none", loanAmount: 0 };
  return { profile: own, basis: "stated" as const };
}

const power = (context: ToolContext) => {
  const budget = budgetOf(context);
  return { ...powerBlock(budget.profile, budget.basis), stated: context.stated };
};

export const TOOLS = {
  buying_power: tool({
    title: "محاسبه قدرت خرید",
    description: "Buying power from stated money, or from the saved profile when no amount is given.",
    example: "۳ میلیارد نقد و ۲ میلیارد طلا دارم",
    activity: "در حال محاسبهٔ قدرت خرید…",
    args: z.object({ cash: toman.optional(), gold: toman.optional().describe("Gold and foreign currency, Toman") }),
    run: ({ cash, gold }, context) => ({
      blocks: [power(cash || gold ? { ...context, stated: { cash: cash ?? 0, gold: gold ?? 0 } } : context)],
      action: { title: "بودجه‌ام را مشخص کنیم", description: "گام‌های کوتاه، داخل گفتگو", href: routes.intake },
    }),
  }),
  find_areas: tool({
    title: "پیشنهاد محله",
    description: "Areas ranked against the user's buying power.",
    example: "کدام محله به بودجه‌ام می‌خورد؟",
    activity: "در حال سنجیدن محله‌ها با بودجه…",
    args: z.object({}),
    run: (_, context) => {
      const areaMin = budgetOf(context).profile.areaMin;
      return {
        blocks: [{ kind: "areas", areaMin, items: matchAreas(power(context).power, areaMin) }],
        action: { title: "دیدن پیشنهاد مناطق", description: "با دلیل، محدودیت و منبع", href: routes.areas },
      };
    },
  }),
  compare_areas: tool({
    title: "مقایسه محله‌ها",
    description: "Side-by-side comparison of two areas; the two best matches when not named.",
    example: "سلسبیل و جیحون را مقایسه کن",
    activity: "در حال مقایسه…",
    args: z.object({ areas: z.array(slug).max(2).optional() }),
    run: ({ areas = [] }, context) => {
      const all = matchAreas(power(context).power, budgetOf(context).profile.areaMin);
      const items = [...all.filter((a) => areas.includes(a.slug)), ...all.filter((a) => !areas.includes(a.slug))].slice(0, 2);
      return { blocks: [{ kind: "compare", items }], action: { title: "مقایسه کامل محله‌ها", description: "قیمت، متراژ و دسترسی", href: routes.compare } };
    },
  }),
  area_details: tool({
    title: "اطلاعات یک محله",
    description: "Price, access, services and limitations of one area.",
    example: "جیحون چطور است؟",
    activity: "در حال خواندن اطلاعات محله…",
    args: z.object({ area: slug }),
    run: ({ area }, context) => {
      const match = matchAreas(power(context).power, budgetOf(context).profile.areaMin).find((a) => a.slug === area)!;
      const { summary, highlights, services } = findArea(area)!;
      return { blocks: [{ kind: "area", area: match, summary, highlights, services }], action: { title: `صفحه ${match.name}`, description: "ذخیره و مقایسه", href: routes.area(area) } };
    },
  }),
  price_estimate: tool({
    title: "قیمت یک متراژ",
    description: "Cost of a home of a given size in each area (or one area) and the gap to the budget.",
    example: "۶۰ متر در سلسبیل چقدر می‌شود؟",
    activity: "در حال محاسبهٔ قیمت…",
    args: z.object({ meters: z.number().min(10).max(1000), area: slug.optional() }),
    run: ({ meters, area }, context) => {
      const budget = power(context).power;
      const rows = AREAS.filter((a) => !area || a.slug === area).map((a) => ({
        name: a.name,
        min: a.pricePerMeterMin * meters,
        max: a.pricePerMeterMax * meters,
        gap: Math.max(0, a.pricePerMeterMin * meters - budget),
      }));
      return { blocks: [{ kind: "price", meters, budget, rows }] };
    },
  }),
  loan_calculator: tool({
    title: "قسط وام",
    description: "Monthly instalment of a loan. Rate and duration are assumptions unless the user gives them.",
    example: "قسط وام ۸۰۰ میلیون ۵ ساله با ۲۳ درصد",
    activity: "در حال محاسبهٔ اقساط…",
    args: z.object({ amount: toman.min(1).optional(), annualPercent: z.number().min(0).max(100).default(23), months: z.number().int().min(1).max(360).default(60) }),
    run: ({ amount, annualPercent, months }, context) => {
      const value = amount ?? (context.profile?.loanAmount || 500_000_000);
      return { blocks: [{ kind: "loan", amount: value, annualPercent, months, ...installment(value, annualPercent, months) }] };
    },
  }),
  savings_plan: tool({
    title: "برنامه پس‌انداز",
    description: "Months of saving needed to reach a home of a given size, at today's prices.",
    example: "ماهی ۳۰ میلیون کنار بگذارم کی به ۷۰ متر می‌رسم؟",
    activity: "در حال ساختن برنامهٔ پس‌انداز…",
    args: z.object({ monthly: toman.min(1), meters: z.number().min(10).max(1000).default(60), area: slug.optional() }),
    run: ({ monthly, meters, area }, context) => {
      const target = area ? findArea(area)! : findArea(matchAreas(power(context).power, meters)[0]!.slug)!;
      const price = target.pricePerMeterMin * meters;
      const gap = Math.max(0, price - power(context).power);
      return { blocks: [{ kind: "savings", area: target.name, meters, monthly, price, gap, months: monthsToSave(gap, monthly) }] };
    },
  }),
  rent_converter: tool({
    title: "تبدیل رهن و اجاره",
    description: "Converts between deposit and monthly rent with a monthly conversion percent (3 unless given).",
    example: "رهن ۵۰۰ میلیون و اجاره ۱۰ میلیون را تبدیل کن",
    activity: "در حال تبدیل…",
    args: z.object({ deposit: toman.default(0), rent: toman.default(0), monthlyPercent: z.number().min(0.5).max(10).default(3) }),
    run: ({ deposit, rent, monthlyPercent }) => ({ blocks: [{ kind: "rent", deposit, rent, monthlyPercent, ...rentConversion(deposit, rent, monthlyPercent) }] }),
  }),
  transaction_costs: tool({
    title: "هزینه‌های معامله",
    description: "Rough side costs of a purchase, using assumed percentages (not an official tariff).",
    example: "هزینه‌های معامله برای ۴ میلیارد",
    activity: "در حال برآورد هزینه‌ها…",
    args: z.object({ price: toman.min(1).optional() }),
    run: ({ price }, context) => {
      const value = price ?? power(context).power;
      return { blocks: [{ kind: "costs", price: value, rows: transactionCosts(value) }] };
    },
  }),
  scenarios: tool({
    title: "سناریوی طلا و ارز",
    description: "Buying power when keeping, partly converting or fully converting gold and currency.",
    example: "طلا را نگه دارم یا ملک بخرم؟",
    activity: "در حال ساختن سناریوها…",
    args: z.object({}),
    run: (_, context) => ({
      blocks: [scenarioBlock(budgetOf(context).profile)],
      action: { title: "سناریوی تبدیل دارایی", description: "خودت مقدارها را تغییر بده", href: routes.scenario },
    }),
  }),
  market_rates: tool({
    title: "نرخ طلا و ارز",
    description: "Sample market rates (not live).",
    example: "قیمت دلار و طلا چنده؟",
    activity: "در حال خواندن نرخ‌ها…",
    args: z.object({}),
    run: () => ({ blocks: [marketBlock()], action: { title: "بازار طلا و ارز", description: "نرخ‌های نمونه، نه زنده", href: routes.market } }),
  }),
  visit_checklist: tool({
    title: "چک‌لیست بازدید",
    description: "What to check when visiting a home and its documents.",
    example: "چک‌لیست بازدید خانه",
    activity: "در حال آماده کردن چک‌لیست…",
    args: z.object({}),
    run: () => ({
      blocks: [
        {
          kind: "checklist",
          groups: [
            { title: "سند و حقوقی", items: ["سند و نام مالک", "استعلام رهن یا بازداشت", "پایان‌کار و تعداد واحدهای مجاز"] },
            { title: "ساختمان", items: ["سن بنا و اسکلت", "نم، ترک و وضعیت لوله‌ها", "پارکینگ، انباری و آسانسور در سند"] },
            { title: "محله", items: ["فاصله تا مترو و خرید روزمره", "سروصدا و امنیت در شب", "هزینه شارژ ساختمان"] },
          ],
        },
      ],
    }),
  }),
  courses: tool({
    title: "آموزش‌ها",
    description: "Courses related to buying a home.",
    example: "چه آموزشی برای خرید اول دارید؟",
    activity: "در حال پیدا کردن آموزش‌ها…",
    args: z.object({}),
    run: () => ({ blocks: [coursesBlock()], action: { title: "آموزش‌های مرتبط", description: "نمونه رایگان دارد", href: routes.courses } }),
  }),
  human_consultant: tool({
    title: "مشاور انسانی",
    description: "Hand over to a human consultant.",
    example: "می‌خواهم با کارشناس صحبت کنم",
    activity: "در حال آماده کردن درخواست…",
    args: z.object({}),
    run: () => ({ blocks: [], action: { title: "درخواست مشاوره انسانی", description: "تعرفهٔ نمونه، پرداخت پس از هماهنگی", href: routes.consult } }),
  }),
  my_reports: tool({
    title: "گزارش‌ها",
    description: "The user's comparison reports.",
    example: "گزارش کامل می‌خواهم",
    activity: "در حال آماده کردن گزارش…",
    args: z.object({}),
    run: () => ({ blocks: [], action: { title: "گزارش‌های من", href: routes.reports } }),
  }),
  list_capabilities: tool({
    title: "راهنما",
    description: "What the assistant can do, with example questions.",
    example: "چه کارهایی بلدی؟",
    activity: "در حال آماده کردن راهنما…",
    args: z.object({}),
    run: (): ToolOutput => ({ blocks: [{ kind: "capabilities", items: listed() }] }),
  }),
};

export type ToolName = keyof typeof TOOLS;

function listed(): { title: string; example: string }[] {
  const all: Record<string, { title: string; example: string }> = TOOLS;
  return Object.entries(all)
    .filter(([name]) => name !== "list_capabilities")
    .map(([, { title, example }]) => ({ title, example }));
}

export interface ToolCall {
  name: ToolName;
  args: Record<string, unknown>;
}

/** Function-calling definitions for a language model. */
export const toolDefinitions = () =>
  Object.entries(TOOLS).map(([name, t]) => ({
    type: "function" as const,
    function: { name, description: t.description, parameters: z.toJSONSchema(t.args, { io: "input" }) },
  }));

/** Runs a model's choice. Returns null for an unknown tool or invalid arguments — never trust them blindly. */
export function runTool(name: string, args: unknown, context: ToolContext) {
  if (!Object.hasOwn(TOOLS, name)) return null;
  const selected = TOOLS[name as ToolName] as Tool<z.ZodType>;
  const parsed = selected.args.safeParse(args);
  return parsed.success ? { activity: selected.activity, ...selected.run(parsed.data, context) } : null;
}
