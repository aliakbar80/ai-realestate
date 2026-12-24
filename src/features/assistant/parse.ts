/** Reads the numbers a person types («۳ میلیارد و ۵۰۰ میلیون», «۶۰ متر», «۵ ساله»). */
import { toEnglishDigits } from "@/lib/format";
import type { Toman } from "@/types";

export const normalize = (text: string) => toEnglishDigits(text.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\u200c/g, " "));

export interface Amount {
  value: Toman;
  /** The words right before and after, to tell what the number refers to. */
  before: string;
  after: string;
}

export function parseAmounts(input: string): Amount[] {
  const text = normalize(input);
  const pattern = /(\d+(?:\.\d+)?)\s*(و\s*نیم\s*)?(میلیارد|میلیون)(\s*و\s*نیم)?/g;
  return [...text.matchAll(pattern)].map((m) => {
    const unit = m[3] === "میلیارد" ? 1_000_000_000 : 1_000_000;
    return {
      value: Math.round((Number(m[1]) + (m[2] || m[4] ? 0.5 : 0)) * unit),
      before: text.slice(0, m.index).trim().split(/\s+/).slice(-2).join(" "),
      after: text.slice(m.index + m[0].length).replace(/^\s*تومان/, "").trim().split(/\s+/)[0] ?? "",
    };
  });
}

const ASSET = /^(طلا|دلار|ارز|سکه)/;

/** Splits stated money into cash and gold/currency. */
export function parseBudget(input: string) {
  const budget = { cash: 0, gold: 0 };
  for (const a of parseAmounts(input)) {
    if (/وام|ماهی|اجاره|رهن/.test(a.before)) continue;
    const asset = ASSET.test(a.after) || ASSET.test(a.before.split(" ").at(-1) ?? "");
    budget[asset ? "gold" : "cash"] += a.value;
  }
  return budget.cash + budget.gold > 0 ? budget : null;
}

const numberBefore = (input: string, unit: RegExp) => {
  const match = normalize(input).match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:${unit.source})`));
  return match ? Number(match[1]) : undefined;
};

export const parseMeters = (input: string) => numberBefore(input, /متر/);
export const parsePercent = (input: string) => numberBefore(input, /درصد|٪|%/);

export function parseMonths(input: string) {
  const years = numberBefore(input, /سال/);
  return years !== undefined ? years * 12 : numberBefore(input, /ماه(?!ی)/);
}
