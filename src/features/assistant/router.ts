/** Stand-in for the model's tool choice: picks tools and arguments from the words and numbers. */
import { AREAS } from "@/mocks/areas";
import { normalize, parseAmounts, parseBudget, parseMeters, parseMonths, parsePercent } from "./parse";
import { TOOLS, type ToolCall, type ToolName } from "./tools";

const call = (name: ToolName, args: Record<string, unknown> = {}): ToolCall => ({ name, args });
const defined = (args: Record<string, unknown>) => Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined));

export function chooseTools(input: string): ToolCall[] {
  const text = normalize(input);
  const has = (...words: string[]) => words.some((w) => text.includes(normalize(w)));
  const amounts = parseAmounts(input);
  const areas = AREAS.filter((a) => text.replace(/\s/g, "").includes(normalize(a.name).replace(/\s/g, ""))).map((a) => a.slug);
  const area = areas[0];
  const meters = parseMeters(input);
  const near = (word: RegExp) => amounts.find((a) => word.test(a.before))?.value;

  if (has("چه کار", "بلدی", "امکانات تو", "کمکم می")) return [call("list_capabilities")];
  // The more specific tools carry their own trigger; they go before the general keywords below.
  const specific = Object.entries(TOOLS).find(([, t]) => t.match?.test(text));
  if (specific) return [call(specific[0], specific[1].parse?.(input) ?? {})];
  const monthly = near(/ماهی|ماهانه/);
  if (has("پس‌انداز", "کنار بگذارم") || (monthly && !has("اجاره", "رهن"))) {
    if (monthly) return [call("savings_plan", defined({ monthly, meters, area }))];
  }
  if (has("رهن", "اجاره", "ودیعه")) {
    const deposit = near(/رهن|ودیعه/);
    const rent = near(/اجاره|ماهی/);
    if (deposit || rent) return [call("rent_converter", defined({ deposit, rent, monthlyPercent: parsePercent(input) }))];
  }
  if (has("وام", "قسط", "اقساط") && !has("دارم")) {
    return [call("loan_calculator", defined({ amount: amounts[0]?.value, annualPercent: parsePercent(input), months: parseMonths(input) }))];
  }
  if (has("کمیسیون", "هزینه‌های معامله", "هزینه معامله", "هزینه‌های خرید", "انتقال سند")) return [call("transaction_costs", defined({ price: amounts[0]?.value }))];
  if (has("چک‌لیست", "موقع بازدید")) return [call("visit_checklist")];
  if (meters && meters >= 10 && meters <= 1000 && !parseBudget(input)) return [call("price_estimate", defined({ meters, area }))];
  if (has("مقایسه")) return [call("compare_areas", { areas: areas.slice(0, 2) })];
  if (area) return [call("area_details", { area })];
  if (has("محله", "منطقه", "کجا", "هم‌بودجه")) return [call("find_areas")];
  if (has("ارزیابی", "آموزش", "دوره", "یاد")) return [call("courses")];
  if (!amounts.length && has("طلا", "سکه", "دلار", "ارز")) {
    return has("قیمت", "نرخ", "چنده") ? [call("market_rates")] : [call("scenarios"), call("market_rates")];
  }
  if (has("بازار")) return [call("market_rates")];
  if (has("کارشناس", "مشاور انسانی", "تماس")) return [call("human_consultant")];
  if (has("گزارش")) return [call("my_reports")];
  const budget = parseBudget(input);
  if (budget) return [call("buying_power", budget)];
  if (has("قدرت خرید", "بودجه", "سرمایه", "دارم", "ذخیره")) return [call("buying_power")];
  return [];
}
