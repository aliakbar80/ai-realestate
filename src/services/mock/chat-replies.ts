/**
 * Stand-in for the model: chooses tools, then comments on what the app calculated.
 * A real ChatService replaces this file; `features/assistant` stays.
 */
import { chooseTools } from "@/features/assistant/router";
import type { ToolContext } from "@/features/assistant/tool-kit";
import { runTool, type ToolCall } from "@/features/assistant/tools";
import { faNumber, money } from "@/lib/format";
import type { ActionCard, AreaMatch, ChatBlock, ChatMessage } from "@/types";
import type { ChatRequest } from "../types";

export type ReplyStep = { text: string } | { block: ChatBlock; activity: string };

export interface MockReply {
  steps: ReplyStep[];
  actions?: ActionCard[];
  suggestions?: string[];
}

const size = (a: AreaMatch) => `${faNumber(a.sizeMin)} تا ${faNumber(a.sizeMax)} متر`;
const duration = (months: number) => (months < 12 ? `${faNumber(months)} ماه` : `حدود ${faNumber(Math.round((months / 12) * 10) / 10)} سال`);

function areasAnalysis(items: AreaMatch[], areaMin: number) {
  const [first, second] = items.filter((a) => a.fits);
  if (!first) return `با این بودجه هیچ‌کدام از این محله‌ها به حداقل ${faNumber(areaMin)} متر نمی‌رسد. پیشنهاد من: تبدیل بخش بیشتری از دارایی، وام، یا متراژ کمتر را بررسی کنیم.`;
  const other = second ? ` ${second.name} گزینهٔ دوم است (${size(second)}).` : "";
  return `تحلیل من: ${first.name} را اول بررسی کن؛ با بودجهٔ تو حدود ${size(first)} می‌شود.${other} نکتهٔ مهم ${first.name}: ${first.limitation}`;
}

/** What to say about one result, and what to offer next. */
function comment(block: ChatBlock): { text: string; next?: string[] } {
  switch (block.kind) {
    case "power":
      return {
        text: `تحلیل من: کل دارایی ${money(block.totalAssets)} است و پول قابل خرید حدود ${money(block.power)}. ${block.basis === "sample" ? "برای پیشنهاد دقیق عدد خودت را بگو یا فرم را پر کن." : "قدم بعدی: محله‌های متناسب با این عدد را ببینیم."}`,
        next: ["کدام محله به بودجه‌ام می‌خورد؟", "هزینه‌های معامله چقدر می‌شود؟"],
      };
    case "areas":
      return { text: `${areasAnalysis(block.items, block.areaMin)}\n\nقدم بعدی: دو گزینهٔ اول را کنار هم مقایسه کنیم؟`, next: ["محله‌ها را مقایسه کن", "چک‌لیست بازدید خانه"] };
    case "compare":
      return { text: `تحلیل من: اگر دسترسی مهم‌تر است ${block.items[0]!.name}، و اگر متراژ بیشتر می‌خواهی ${block.items[1]!.name}. سند و سن بنا را در بازدید بررسی کن.`, next: ["چک‌لیست بازدید خانه", "گزارش کامل می‌خواهم"] };
    case "area":
      return {
        text: block.area.fits ? `تحلیل من: ${block.area.name} با بودجهٔ تو شدنی است (${size(block.area)}). نکتهٔ مهم: ${block.area.limitation}` : `تحلیل من: بودجهٔ فعلی برای متراژ دلخواهت در ${block.area.name} کم است.`,
        next: [`۶۰ متر در ${block.area.name} چقدر می‌شود؟`, "محله‌ها را مقایسه کن"],
      };
    case "price": {
      const reachable = block.rows.filter((r) => r.gap === 0);
      return reachable.length
        ? { text: `تحلیل من: ${faNumber(block.meters)} متر در ${reachable.map((r) => r.name).join("، ")} با بودجهٔ ${money(block.budget)} شدنی است.`, next: ["هزینه‌های معامله چقدر می‌شود؟"] }
        : {
            text: `تحلیل من: برای ${faNumber(block.meters)} متر دست‌کم ${money(Math.min(...block.rows.map((r) => r.gap)))} کم داری. وام، متراژ کمتر یا پس‌انداز را بررسی کنیم.`,
            next: ["قسط وام ۸۰۰ میلیون ۵ ساله", `ماهی ۳۰ میلیون کنار بگذارم کی به ${faNumber(block.meters)} متر می‌رسم؟`],
          };
    }
    case "loan":
      return { text: `تحلیل من: ماهی ${money(block.monthly)} قسط می‌دهی و در کل ${money(block.interest)} سود. قبل از وام، مطمئن شو قسط از حدود یک‌سوم درآمدت بیشتر نمی‌شود. نرخ و مدت را می‌توانی عوض کنی.`, next: ["قسط همین وام ۱۰ ساله", "قدرت خرید من چقدر است؟"] };
    case "savings":
      return {
        text: block.months === 0 ? "تحلیل من: همین الان به این هدف می‌رسی." : `تحلیل من: با قیمت‌های امروز ${duration(block.months)} طول می‌کشد. قیمت ملک ثابت نمی‌ماند، پس این عدد خوش‌بینانه است.`,
        next: ["قسط وام ۸۰۰ میلیون ۵ ساله"],
      };
    case "rent":
      return { text: `تحلیل من: با تبدیل ${faNumber(block.monthlyPercent)}٪ ماهانه، رهن کامل ${money(block.fullDeposit)} یا اجارهٔ بدون رهن ${money(block.fullRent)} می‌شود. درصد تبدیل توافقی است.` };
    case "costs":
      return { text: `تحلیل من: جدا از قیمت ملک حدود ${money(block.rows.reduce((sum, r) => sum + r.amount, 0))} کنار بگذار. درصدها فرضی‌اند و تعرفهٔ رسمی را باید استعلام کنی.`, next: ["چک‌لیست بازدید خانه"] };
    case "scenarios": {
      const difference = block.rows.at(-1)!.power - block.rows[0]!.power;
      return { text: `تحلیل من: تبدیل همهٔ طلا و ارز ${money(difference)} به توان خرید اضافه می‌کند، اما پشتوانهٔ نقدشوندگی‌ات کم می‌شود. سود هیچ‌کدام تضمین‌شده نیست.`, next: ["کدام محله به بودجه‌ام می‌خورد؟"] };
    }
    case "market":
      return { text: "این نرخ‌ها نمونه‌اند؛ برای تصمیم واقعی نرخ روز را از منبع معتبر بگیر.", next: ["طلا را نگه دارم یا ملک بخرم؟"] };
    case "checklist":
      return { text: block.say, next: ["می‌خواهم با کارشناس صحبت کنم", "چه کارهایی بلدی؟"] };
    case "result":
      return { text: `تحلیل من: ${block.say}`, next: ["چه کارهایی بلدی؟"] };
    case "courses":
      return { text: "قبل از بازدید، سقف واقعی خرید، دسترسی روزمره و وضعیت سند را روشن کن.", next: ["قدرت خرید من چقدر است؟"] };
    case "capabilities":
      return { text: "روی هر کدام بزنی همان را انجام می‌دهم، یا سؤالت را با عدد خودت بنویس." };
  }
}

const INTROS: Partial<Record<ChatBlock["kind"], string>> = {
  power: "قدرت خریدت را حساب کردم:",
  areas: "محله‌ها را با بودجه‌ات سنجیدم:",
  compare: "دو محله را کنار هم گذاشتم:",
  scenarios: "سه حالت را برایت حساب کردم:",
  capabilities: "این کارها از من برمی‌آید:",
};

const BASIS = { profile: "بر اساس پروفایل تو", sample: "در سناریوی نمونه", stated: "با عددی که گفتی" };

/** A budget typed earlier stays in force until the saved profile changes. */
export function statedBefore(history: ChatMessage[], key: string) {
  for (const message of history.toReversed()) {
    for (const part of (message.parts ?? []).toReversed()) {
      if (part.type === "block" && part.block.kind === "power") return part.block.stated && part.block.profileKey === key ? part.block.stated : undefined;
    }
  }
}

/** Follow-up questions that fit a result. */
export const nextQuestions = (block: ChatBlock) => comment(block).next ?? ["چه کارهایی بلدی؟"];

export function mockReply({ text, profile, event, history }: Pick<ChatRequest, "text" | "profile" | "event" | "history">): MockReply {
  const key = JSON.stringify(profile);
  const context: ToolContext = { profile, stated: event ? undefined : statedBefore(history, key) };
  const calls: ToolCall[] = event ? [{ name: "buying_power", args: {} }, { name: "find_areas", args: {} }] : chooseTools(text);

  const results = calls.flatMap((c) => runTool(c.name, c.args, context) ?? []);
  if (!results.length) {
    return {
      steps: [{ text: "در خدمتم. بودجه، محلهٔ موردنظر یا سؤالت را بنویس؛ مثلاً «۵ میلیارد دارم» یا «۶۰ متر در جیحون چقدر می‌شود؟»" }],
      actions: [{ title: "شناخت مالی در سه گام", href: "/intake" }],
      suggestions: ["چه کارهایی بلدی؟", "قدرت خرید من چقدر است؟", "کدام محله به بودجه‌ام می‌خورد؟"],
    };
  }

  const blocks = results.flatMap((r) => r.blocks.map((block) => ({ activity: r.activity, block: block.kind === "power" ? { ...block, profileKey: key } : block })));
  const steps: ReplyStep[] = [];
  const first = blocks[0]?.block;
  if (event) steps.push({ text: "اطلاعاتت را گرفتم. اول حساب کنیم واقعاً چقدر می‌توانی خرج خرید کنی:" });
  else if (first) {
    const basis = first.kind === "power" ? first.basis : context.stated ? "stated" : profile ? "profile" : "sample";
    const usesBudget = ["power", "areas", "compare", "area", "price", "savings", "scenarios"].includes(first.kind);
    const intro = INTROS[first.kind] ?? (usesBudget ? "نتیجه:" : undefined);
    if (intro) steps.push({ text: usesBudget ? `${BASIS[basis]}، ${intro}` : intro });
  }
  steps.push(...blocks);

  // One analysis per reply, about the most decision-relevant result.
  const main = blocks.find((b) => b.block.kind === "areas") ?? blocks[0];
  const said = main ? comment(main.block) : { text: results[0]!.action?.href === "/consult" ? "می‌توانی خلاصهٔ گفتگو را مرور کنی و فقط با تأیید خودت برای کارشناس بفرستی." : "گزارش مقایسه را از بخش گزارش‌ها ببین؛ هزینهٔ اعتبار پیش از تهیه نمایش داده می‌شود." };
  steps.push({ text: said.text });

  return { steps, actions: results.flatMap((r) => r.action ?? []).slice(-1), suggestions: said.next };
}
