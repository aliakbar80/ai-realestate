import { z } from "zod";
import { toEnglishDigits } from "@/lib/format";
import type { FinancialProfile } from "@/types";

/** Form values are kept as strings (in million Toman) so Persian digits can be typed. */
const amount = (label: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d+(\.\d+)?$/.test(toEnglishDigits(v)), `${label} باید عدد باشد`)
    .refine((v) => Number(toEnglishDigits(v || "0")) <= 10_000_000, `${label} خیلی بزرگ است`);

const size = z
  .string()
  .trim()
  .refine((v) => /^\d+$/.test(toEnglishDigits(v)), "متراژ را به عدد وارد کن")
  .refine((v) => Number(toEnglishDigits(v)) >= 10 && Number(toEnglishDigits(v)) <= 10_000, "متراژ بین ۱۰ تا ۱۰٬۰۰۰ متر");

export const toNumber = (value: string) => Number(toEnglishDigits(value.trim() || "0"));
const MILLION = 1_000_000;

export const intakeSchema = z
  .object({
    goal: z.enum(["long-term", "living", "rental", "preserve"]),
    city: z.string().trim().min(2, "شهر را وارد کن"),
    district: z.string().trim().max(60, "حداکثر ۶۰ نویسه"),
    propertyType: z.enum(["apartment", "villa", "land", "commercial"]),
    areaMin: size,
    areaMax: size,
    cash: amount("نقدینگی"),
    gold: amount("ارزش طلا"),
    currency: amount("ارزش ارز"),
    convertible: amount("مبلغ قابل تبدیل"),
    reserve: amount("ذخیره"),
    transactionCost: amount("هزینه معامله"),
    loan: z.enum(["none", "loan"]),
    loanAmount: amount("مبلغ وام"),
    constraints: z.string().max(400, "حداکثر ۴۰۰ نویسه"),
  })
  .superRefine((v, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (toNumber(v.areaMax) < toNumber(v.areaMin)) issue("areaMax", "حداکثر متراژ باید از حداقل بیشتر باشد");
    if (toNumber(v.cash) + toNumber(v.gold) + toNumber(v.currency) <= 0) issue("cash", "حداقل یکی از دارایی‌ها را وارد کن");
    if (toNumber(v.convertible) > toNumber(v.gold) + toNumber(v.currency))
      issue("convertible", "بیشتر از مجموع طلا و ارز است");
    if (v.loan === "loan" && toNumber(v.loanAmount) <= 0) issue("loanAmount", "مبلغ وام را وارد کن");
  });

export type IntakeValues = z.infer<typeof intakeSchema>;

export function profileToValues(p: FinancialProfile): IntakeValues {
  const m = (v: number) => (v ? String(v / MILLION) : "");
  return {
    goal: p.goal,
    city: p.city,
    district: p.district,
    propertyType: p.propertyType,
    areaMin: String(p.areaMin),
    areaMax: String(p.areaMax),
    cash: m(p.cash),
    gold: m(p.gold),
    currency: m(p.currency),
    convertible: m(p.convertible),
    reserve: m(p.reserve),
    transactionCost: m(p.transactionCost),
    loan: p.loan,
    loanAmount: m(p.loanAmount),
    constraints: p.constraints,
  };
}

export function valuesToProfile(v: IntakeValues): FinancialProfile {
  const t = (s: string) => Math.round(toNumber(s) * MILLION);
  return {
    goal: v.goal,
    city: v.city,
    district: v.district,
    propertyType: v.propertyType,
    areaMin: toNumber(v.areaMin),
    areaMax: toNumber(v.areaMax),
    cash: t(v.cash),
    gold: t(v.gold),
    currency: t(v.currency),
    convertible: t(v.convertible),
    reserve: t(v.reserve),
    transactionCost: t(v.transactionCost),
    loan: v.loan,
    loanAmount: v.loan === "loan" ? t(v.loanAmount) : 0,
    constraints: v.constraints.trim(),
  };
}

export const GOAL_LABELS = {
  "long-term": "سرمایه‌گذاری بلندمدت",
  living: "خرید برای سکونت",
  rental: "درآمد اجاره",
  preserve: "حفظ ارزش پول",
} as const;

export const PROPERTY_LABELS = { apartment: "آپارتمان", villa: "ویلایی", land: "زمین", commercial: "تجاری" } as const;
