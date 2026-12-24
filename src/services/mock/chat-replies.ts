import { routes } from "@/constants/routes";
import { coursesBlock, detectIntent, marketBlock, matchAreas, powerBlock, scenarioBlock } from "@/features/assistant/engine";
import { faNumber, money } from "@/lib/format";
import { DEMO_PROFILE } from "@/mocks/seed";
import type { ActionCard, AreaMatch, ChatBlock } from "@/types";
import type { ChatRequest } from "../types";

export type ReplyStep = { text: string } | { block: ChatBlock; activity: string };

export interface MockReply {
  steps: ReplyStep[];
  actions?: ActionCard[];
  suggestions?: string[];
}

const size = (a: AreaMatch) => `${faNumber(a.sizeMin)} تا ${faNumber(a.sizeMax)} متر`;

/** The analysis a model would write about the computed areas. */
function areasAnalysis(items: AreaMatch[], areaMin: number) {
  const fitting = items.filter((a) => a.fits);
  const [first, second] = fitting;
  if (!first) return `با این بودجه هیچ‌کدام از این محله‌ها به حداقل ${faNumber(areaMin)} متر نمی‌رسد. پیشنهاد من: تبدیل بخش بیشتری از دارایی، وام، یا متراژ کمتر را بررسی کنیم.`;
  const other = second ? ` ${second.name} گزینهٔ دوم است (${size(second)}).` : "";
  return `تحلیل من: ${first.name} را اول بررسی کن؛ با بودجهٔ تو حدود ${size(first)} می‌شود.${other} نکتهٔ مهم ${first.name}: ${first.limitation}`;
}

/**
 * Stand-in for the model. It reads the numbers computed by the app and comments on them.
 * A real ChatService replaces this file; `features/assistant/engine.ts` stays.
 */
export function mockReply(request: Pick<ChatRequest, "text" | "profile" | "event">): MockReply {
  const { profile, event } = request;
  const p = profile ?? DEMO_PROFILE;
  const power = powerBlock(p, !profile);
  const basis = profile ? "بر اساس پروفایل تو" : "در سناریوی نمونه";
  const areas = matchAreas(power.power, p.areaMin);
  const areasStep: ReplyStep = { activity: "در حال سنجیدن محله‌ها با بودجه…", block: { kind: "areas", areaMin: p.areaMin, items: areas } };
  const powerStep: ReplyStep = { activity: "در حال محاسبهٔ قدرت خرید…", block: power };
  const compareAction = { title: "مقایسه کامل محله‌ها", description: "قیمت، متراژ و دسترسی", href: routes.compare };

  if (event === "profile-saved") {
    return {
      steps: [{ text: "اطلاعاتت را گرفتم. اول حساب کنیم واقعاً چقدر می‌توانی خرج خرید کنی:" }, powerStep, areasStep, { text: `${areasAnalysis(areas, p.areaMin)}\n\nقدم بعدی: دو گزینهٔ اول را کنار هم مقایسه کنیم؟` }],
      actions: [{ title: "دیدن پیشنهاد مناطق", description: "با دلیل، محدودیت و منبع", href: routes.areas }],
      suggestions: ["محله‌ها را مقایسه کن", "طلا را نگه دارم یا ملک بخرم؟"],
    };
  }

  switch (detectIntent(request.text)) {
    case "compare":
      return {
        steps: [{ text: `${basis} دو گزینهٔ اول را کنار هم گذاشتم:` }, { activity: "در حال مقایسه…", block: { kind: "compare", items: areas.slice(0, 2) } }, { text: `تحلیل من: اگر دسترسی مهم‌تر است ${areas[0]!.name}، و اگر متراژ بیشتر می‌خواهی ${areas[1]!.name}. قبل از تصمیم، سند و سن بنا را در بازدید بررسی کن.` }],
        actions: [compareAction],
        suggestions: ["چطور محله را قبل از بازدید ارزیابی کنیم؟", "گزارش کامل می‌خواهم"],
      };
    case "areas":
      return {
        steps: [{ text: `${basis} سقف خرید ${money(power.power)} است. محله‌ها را با همین عدد سنجیدم:` }, areasStep, { text: `${areasAnalysis(areas, p.areaMin)}\n\nقدم بعدی: مقایسهٔ دو گزینهٔ اول.` }],
        actions: [{ title: "دیدن پیشنهاد مناطق", description: "با دلیل، محدودیت و منبع", href: routes.areas }],
        suggestions: ["محله‌ها را مقایسه کن", "چطور محله را قبل از بازدید ارزیابی کنیم؟"],
      };
    case "power":
      return {
        steps: [
          { text: `${basis} قدرت خریدت را حساب کردم:` },
          powerStep,
          { text: `تحلیل من: کل دارایی ${money(power.totalAssets)} است، ولی پول قابل خرید حدود ${money(power.power)} می‌شود. ${profile ? "قدم بعدی: محله‌های متناسب با این عدد را ببینیم." : "برای پیشنهاد دقیق بگو چه بخشی از طلا را حاضری تبدیل کنی."}` },
        ],
        actions: [{ title: "بودجه‌ام را مشخص کنیم", description: "گام‌های کوتاه، داخل گفتگو", href: routes.intake }],
        suggestions: ["کدام محله به بودجه‌ام می‌خورد؟", "طلا را نگه دارم یا ملک بخرم؟"],
      };
    case "market": {
      const block = scenarioBlock(p);
      const [keep, , all] = block.rows;
      return {
        steps: [
          { text: "سه حالت را برایت حساب کردم:" },
          { activity: "در حال ساختن سناریوها…", block },
          { activity: "در حال خواندن نرخ‌ها…", block: marketBlock() },
          { text: `تحلیل من: تبدیل همهٔ طلا و ارز ${money(all!.power - keep!.power)} به توان خرید اضافه می‌کند، اما پشتوانهٔ نقدشوندگی‌ات کم می‌شود. سود هیچ‌کدام تضمین‌شده نیست؛ اگر افق خریدت نزدیک است، تبدیل مرحله‌ای را بررسی کن.` },
        ],
        actions: [{ title: "سناریوی تبدیل دارایی", description: "خودت مقدارها را تغییر بده", href: routes.scenario }],
        suggestions: ["کدام محله به بودجه‌ام می‌خورد؟"],
      };
    }
    case "courses":
      return {
        steps: [{ text: "قبل از بازدید سه چیز را روشن کن: سقف واقعی خرید، دسترسی روزمره و وضعیت سند و سن بنا. اگر بخواهی آموزش کوتاهش هم هست." }, { activity: "در حال پیدا کردن آموزش‌ها…", block: coursesBlock() }],
        actions: [{ title: "آموزش‌های مرتبط", description: "نمونه رایگان دارد", href: routes.courses }],
        suggestions: ["قدرت خرید من چقدر است؟"],
      };
    case "consult":
      return {
        steps: [{ text: "می‌توانی خلاصهٔ گفتگو را مرور کنی و فقط با تأیید خودت برای کارشناس بفرستی." }],
        actions: [{ title: "درخواست مشاوره انسانی", description: "تعرفهٔ نمونه، پرداخت پس از هماهنگی", href: routes.consult }],
      };
    case "report":
      return {
        steps: [{ text: "گزارش مقایسه را می‌توانی از بخش گزارش‌ها ببینی؛ هزینهٔ اعتبار پیش از تهیه نمایش داده می‌شود." }],
        actions: [{ title: "گزارش‌های من", href: routes.reports }],
      };
    default:
      return {
        steps: [{ text: "در خدمتم. بودجه، شهر یا محلهٔ موردنظر و هدفت از خرید را بگو تا قدم‌به‌قدم جلو برویم." }],
        actions: [{ title: "شناخت مالی در سه گام", href: routes.intake }],
        suggestions: ["قدرت خرید من چقدر است؟", "کدام محله به بودجه‌ام می‌خورد؟", "طلا را نگه دارم یا ملک بخرم؟"],
      };
  }
}
