import type { z } from "zod";
import { DEMO_PROFILE } from "@/mocks/seed";
import type { ActionCard, ChatBlock, FinancialProfile, Toman } from "@/types";
import { powerBlock } from "./engine";

export const GROUPS = ["خرید و بودجه", "محله و قیمت", "وام و اقساط", "رهن، اجاره و سرمایه‌گذاری", "سند و قرارداد", "بازدید و اسباب‌کشی", "پشتیبانی و آموزش"] as const;
export type ToolGroup = (typeof GROUPS)[number];

export interface ToolContext {
  profile: FinancialProfile | null;
  /** A budget the user stated earlier in this conversation; it wins over the profile. */
  stated?: { cash: Toman; gold: Toman };
}

export interface ToolOutput {
  blocks: ChatBlock[];
  action?: ActionCard;
}

export interface Tool<Args extends z.ZodType = z.ZodType> {
  group: ToolGroup;
  title: string;
  description: string;
  /** Shown to users as something they can ask. */
  example: string;
  activity: string;
  args: Args;
  run: (args: z.infer<Args>, context: ToolContext) => ToolOutput;
  /** Used only by the stand-in model: when to pick this tool and which numbers to take from the text. */
  match?: RegExp;
  parse?: (input: string) => Record<string, unknown>;
}

export const tool = <Args extends z.ZodType>(definition: Tool<Args>) => definition;

export function budgetOf({ profile, stated }: ToolContext) {
  const base = profile ?? DEMO_PROFILE;
  if (!stated) return { profile: base, basis: profile ? ("profile" as const) : ("sample" as const) };
  const own: FinancialProfile = { ...base, ...stated, currency: 0, convertible: stated.gold, reserve: 0, transactionCost: 0, loan: "none", loanAmount: 0 };
  return { profile: own, basis: "stated" as const };
}

export const power = (context: ToolContext) => {
  const budget = budgetOf(context);
  return { ...powerBlock(budget.profile, budget.basis), stated: context.stated };
};
