import { routes } from "@/constants/routes";
import { areaRange, calculateBuyingPower } from "@/features/finance/buying-power";
import { faNumber, money } from "@/lib/format";
import { AREAS } from "@/mocks/areas";
import { DEMO_PROFILE } from "@/mocks/seed";
import type { ActionCard, FinancialProfile } from "@/types";

export interface MockReply {
  text: string;
  actions?: ActionCard[];
  suggestions?: string[];
}

const has = (text: string, ...words: string[]) => words.some((w) => text.includes(w));

/** Keyword-based sample replies. A real ChatService replaces this file entirely. */
export function mockReply(input: string, profile: FinancialProfile | null): MockReply {
  const p = profile ?? DEMO_PROFILE;
  const power = calculateBuyingPower(p);
  const basis = profile ? "بر اساس پروفایل تو" : "در سناریوی نمونه";
  const text = input.replace(/ي/g, "ی").replace(/ك/g, "ک");

  if (has(text, "مقایسه")) {
    return {
      text: "با بودجهٔ یکسان، سلسبیل دسترسی بهتری دارد و جیحون متراژ کمی بیشتری می‌دهد. جدول مقایسه را ببین.",
      actions: [{ title: "مقایسه سلسبیل و جیحون", description: "قیمت، متراژ و دسترسی", href: routes.compare }],
      suggestions: ["ریسک‌های سلسبیل چیست؟", "گزارش کامل می‌خواهم"],
    };
  }
  if (has(text, "محله", "منطقه", "کجا", "هم‌بودجه")) {
    const [first] = AREAS;
    const range = first ? areaRange(power.power, first.pricePerMeterMin, first.pricePerMeterMax) : { min: 0, max: 0 };
    return {
      text: `${basis} با سقف ${money(power.power)}، سلسبیل (حدود ${faNumber(range.min)} تا ${faNumber(range.max)} متر) و جیحون برای بررسی مناسب‌اند. این‌ها داده نمایشی‌اند.`,
      actions: [{ title: "دیدن پیشنهاد مناطق", description: "با دلیل، محدودیت و منبع", href: routes.areas }],
      suggestions: ["سلسبیل و جیحون را مقایسه کن", "چطور محله را قبل از بازدید ارزیابی کنیم؟"],
    };
  }
  if (has(text, "ارزیابی", "آموزش", "دوره", "یاد")) {
    return {
      text: "قبل از بازدید سه چیز را روشن کن: سقف واقعی خرید، دسترسی روزمره و وضعیت سند و سن بنا. یک جلسه رایگان هم دربارهٔ همین داریم.",
      actions: [{ title: "آموزش‌های مرتبط", description: "نمونه رایگان دارد", href: routes.courses }],
      suggestions: ["قدرت خرید من چقدر است؟"],
    };
  }
  // A statement of one's budget ("۵ میلیارد دارم، بخشی طلاست") is about buying power, not the market.
  if (!has(text, "میلیارد") && has(text, "طلا", "دلار", "ارز", "سکه", "بازار")) {
    return {
      text: "تصمیم تبدیل طلا به ملک به افق زمانی و ذخیرهٔ اضطراری بستگی دارد و سود هیچ‌کدام تضمین‌شده نیست. اول سناریوها را کنار هم بگذاریم.",
      actions: [
        { title: "بازار طلا و ارز", description: "نرخ‌های نمونه، نه زنده", href: routes.market },
        { title: "سناریوی تبدیل دارایی", description: "تحلیل اگر / آنگاه", href: routes.scenario },
      ],
      suggestions: ["اگر طلا را نفروشم چه می‌شود؟"],
    };
  }
  if (has(text, "کارشناس", "مشاور انسانی", "تماس")) {
    return {
      text: "می‌توانی خلاصهٔ گفتگو را مرور کنی و فقط با تأیید خودت برای کارشناس بفرستی.",
      actions: [{ title: "درخواست مشاوره انسانی", description: "تعرفهٔ نمونه، پرداخت پس از هماهنگی", href: routes.consult }],
    };
  }
  if (has(text, "گزارش")) {
    return {
      text: "گزارش مقایسه را می‌توانی از بخش گزارش‌ها ببینی؛ هزینهٔ اعتبار پیش از تهیه نمایش داده می‌شود.",
      actions: [{ title: "گزارش‌های من", href: routes.reports }],
    };
  }
  if (has(text, "قدرت خرید", "بودجه", "سرمایه", "میلیارد", "دارم", "ذخیره", "وام")) {
    return {
      text: `${basis}، کل دارایی ${money(power.totalAssets)} است ولی پول قابل خرید پس از ${money(power.deductions)} ذخیره و هزینه حدود ${money(power.power)} می‌شود. ${profile ? "می‌خواهی اعداد را ویرایش کنیم؟" : "برای پیشنهاد دقیق باید تفاوت کل دارایی و پول قابل خرید را بدانم. چه بخشی از طلا را حاضری تبدیل کنی؟"}`,
      actions: [
        { title: "بودجه‌ام را مشخص کنیم", description: "گام‌های کوتاه، داخل گفتگو", href: routes.intake },
        ...(profile ? [{ title: "خلاصه قدرت خرید", href: routes.power }] : []),
      ],
      suggestions: ["کدام محله به بودجه‌ام می‌خورد؟", "طلا را نگه دارم یا ملک بخرم؟"],
    };
  }
  return {
    text: "در خدمتم. بودجه، شهر یا محلهٔ موردنظر و هدفت از خرید را بگو تا قدم‌به‌قدم جلو برویم.",
    actions: [{ title: "شناخت مالی در سه گام", href: routes.intake }],
    suggestions: ["قدرت خرید من چقدر است؟", "کدام محله به بودجه‌ام می‌خورد؟", "طلا را نگه دارم یا ملک بخرم؟"],
  };
}
