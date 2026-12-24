import type { Plan } from "@/types";

export const PLANS: Plan[] = [
  { id: "free", name: "رایگان", description: "تاریخچهٔ گفتگوها همیشه قابل مشاهده است", price: 0, credits: 0 },
  { id: "plus", name: "پایه", description: "ادامهٔ گفتگو با اشتراک فعال؛ مقایسه و ذخیرهٔ نتایج", price: 290_000, credits: 10 },
  { id: "pro", name: "حرفه‌ای", description: "سناریو، تحلیل پیشرفته و گزارش ویژه", price: 690_000, credits: 30 },
];
