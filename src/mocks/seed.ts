import type { AppNotification, Conversation, FinancialProfile, Order, Report } from "@/types";

/** All sample data is fictional. Dates are relative so the demo never looks stale. */
const daysAgo = (days: number, hour = 10) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 12, 0, 0);
  // In a timezone behind the machine, "today at 10" is still in the future; a sample
  // dated ahead would outrank the conversation the user is having right now.
  return new Date(Math.min(date.getTime(), Date.now() - 3_600_000)).toISOString();
};

export const DEMO_PROFILE: FinancialProfile = {
  goal: "long-term",
  city: "تهران",
  district: "منطقه ۱۰",
  propertyType: "apartment",
  areaMin: 40,
  areaMax: 65,
  cash: 3_000_000_000,
  gold: 2_000_000_000,
  currency: 0,
  convertible: 1_000_000_000,
  reserve: 300_000_000,
  transactionCost: 200_000_000,
  loan: "none",
  loanAmount: 0,
  constraints: "",
};

export function seedConversations(): Conversation[] {
  const make = (id: string, title: string, topic: string, days: number, user: string, reply: string): Conversation => ({
    id,
    title,
    topic,
    createdAt: daysAgo(days),
    updatedAt: daysAgo(days),
    messages: [
      { id: `${id}_u`, role: "user", text: user, createdAt: daysAgo(days), source: "text" },
      { id: `${id}_a`, role: "assistant", text: reply, createdAt: daysAgo(days), source: "text", status: "done" },
    ],
  });

  return [
    make(
      "seed_invest",
      "سرمایه‌گذاری با ۵ میلیارد دارایی",
      "خرید برای سرمایه‌گذاری · تهران",
      0,
      "۵ میلیارد سرمایه دارم؛ بخشی طلاست.",
      "برای پیشنهاد دقیق باید تفاوت کل دارایی و پول قابل خرید را بدانم. چه بخشی از طلا را حاضری تبدیل کنی؟",
    ),
    make(
      "seed_reserve",
      "ذخیره و نقدشوندگی",
      "برنامه‌ریزی مالی",
      1,
      "چقدر از دارایی‌ام را ذخیره نگه دارم؟",
      "حداقل هزینه چند ماه زندگی و هزینه معامله را کنار بگذار؛ در سناریوی نمونه ۳۰۰ میلیون ذخیره در نظر گرفته‌ایم.",
    ),
    make(
      "seed_area",
      "محله و بودجه",
      "انتخاب محله · تهران",
      11,
      "کدام محله به بودجه‌ام می‌خورد؟",
      "با سقف نمونه ۳٫۵ میلیارد، سلسبیل و جیحون در منطقه ۱۰ برای بررسی مناسب‌اند.",
    ),
  ];
}

export const SEED_ORDERS: Order[] = [];

export const seedNotifications = (): AppNotification[] => [
  { id: "n_welcome", title: "پروفایل مالی نمونه آماده است", body: "اعداد را با وضعیت خودت ویرایش کن.", href: "/profile/assets", createdAt: daysAgo(0, 9), read: false },
  { id: "n_report", title: "گزارش مقایسه نمونه", body: "سلسبیل و جیحون · امروز", href: "/reports", createdAt: daysAgo(0, 8), read: false },
  { id: "n_course", title: "آموزش مرتبط با گفتگوی تو", body: "بودجهٔ قبل از بازدید · نمونه رایگان", href: "/courses", createdAt: daysAgo(11), read: true },
];

export const seedReports = (): Report[] => [
  { id: "r_sample", title: "مقایسه دو محله", areas: ["salsabil", "jeyhoon"], budget: 3_500_000_000, createdAt: daysAgo(2) },
];
