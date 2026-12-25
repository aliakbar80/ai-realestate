import type { Course } from "@/types";

export const COURSES: Course[] = [
  {
    slug: "first-smart-buy",
    title: "اولین خرید هوشمند",
    instructor: "سارا نادری",
    summary: "از نقدینگی تا بازدید محله؛ قدم‌به‌قدم برای اولین خرید.",
    price: 490_000,
    lessons: [
      { title: "بودجهٔ قبل از بازدید", description: "اول نقدینگی، بعد تبدیل دارایی و هزینه معامله.", minutes: 8, free: true },
      { title: "محاسبهٔ توان خرید", description: "نقدشوندگی، هزینه‌های جانبی و ذخیره", minutes: 18, free: false },
      { title: "معیارهای ارزیابی محله", description: "بودجه، دسترسی، سن بنا و محدودیت‌ها", minutes: 22, free: false },
    ],
    spotLicense: "SPDEMO-4F2A-9C1D-7B3E-FIRSTBUY",
  },
  {
    slug: "visit-before-buy",
    title: "بودجهٔ قبل از بازدید",
    instructor: "سارا نادری",
    summary: "یک جلسه کوتاه برای اینکه با سقف درست به بازدید بروی.",
    price: 190_000,
    lessons: [
      { title: "سقف واقعی خرید", description: "ارزش دارایی، بودجه خرید نیست.", minutes: 8, free: true },
      { title: "چک‌لیست بازدید", description: "سند، سن بنا و هزینه‌های پنهان", minutes: 12, free: false },
    ],
    spotLicense: "SPDEMO-8E61-2A9F-5D40-VISIT",
  },
];

export const findCourse = (slug: string) => COURSES.find((course) => course.slug === slug);
