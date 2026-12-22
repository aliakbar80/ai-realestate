import type { Plan } from "@/types";

export const PLANS: Plan[] = [
  { id: "free", name: "رایگان", description: "گفتگوی متنی و صوتی، پروفایل مالی و پیشنهاد محله", price: 0, credits: 0 },
  { id: "plus", name: "پلاس", description: "سناریو، تحلیل پیشرفته و گزارش ویژه", price: 290_000, credits: 10 },
  { id: "pro", name: "حرفه‌ای", description: "بار مستقل بیشتر، گزارش‌های نامحدود‌تر و اولویت مشاوره", price: 690_000, credits: 30 },
];
