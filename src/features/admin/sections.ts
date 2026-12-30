/**
 * Admin navigation. Every section below is wired to a real backend endpoint;
 * there is no sample data here. Sections that had no backend were removed
 * rather than faked (see docs/admin-audit.md for the before/after).
 */
import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Sparkles,
  Gauge,
  ShieldCheck,
  BookOpenText,
  Megaphone,
  FlaskConical,
  ScrollText,
  BrainCircuit,
  Users,
  ShoppingBag,
  LifeBuoy,
  PhoneCall,
  BarChart3,
  KeyRound,
} from "lucide-react";

export interface AdminSection {
  slug: string;
  /** Short label for the sidebar. */
  nav: string;
  title: string;
  description: string;
  icon: LucideIcon;
  group: string;
}

export const SECTION_GROUPS = ["کل", "هوش مصنوعی", "عملیات"] as const;

export const SECTIONS: AdminSection[] = [
  { slug: "dashboard", nav: "داشبورد", title: "داشبورد مدیریت", description: "آمار زندهٔ محصول از پایگاه داده؛ هیچ عددی نمونه نیست.", icon: LayoutDashboard, group: "کل" },
  { slug: "chatbot", nav: "دستیار هوشمند", title: "دستیار هوشمند", description: "هویت، لحن و دستور پایهٔ پاسخ‌گویی همان مدلی که کاربر با او حرف می‌زند.", icon: Sparkles, group: "هوش مصنوعی" },
  { slug: "chat-limit", nav: "سقف گفتگو", title: "سقف پیام رایگان", description: "سهمیهٔ پیام رایگان و زمان نمایش هشدار برای هر حساب.", icon: Gauge, group: "هوش مصنوعی" },
  { slug: "guardrails", nav: "گاردریل‌ها", title: "گاردریل‌ها", description: "قواعد ایمنی که سمت سرور پیش از فراخوانی مدل اعمال می‌شوند.", icon: ShieldCheck, group: "هوش مصنوعی" },
  { slug: "knowledge", nav: "دانش‌نامه", title: "دانش‌نامهٔ RAG", description: "اسنادی که مدل می‌تواند به‌عنوان مرجع بخواند؛ بازیابی کلیدواژه‌ای، نه embedding.", icon: BookOpenText, group: "هوش مصنوعی" },
  { slug: "course-promo", nav: "معرفی دوره", title: "معرفی دوره در چت", description: "کارت معرفی دوره که بعد از پاسخ‌های مرتبط نمایش داده می‌شود.", icon: Megaphone, group: "هوش مصنوعی" },
  { slug: "models", nav: "مدیریت مدل", title: "مدیریت مدل", description: "همه‌ٔ مدل‌ها: متن، گفتار به متن و متن به گفتار — ویرایش رمزنگاری‌شده و تست واقعی اتصال.", icon: BrainCircuit, group: "هوش مصنوعی" },
  { slug: "playground", nav: "جرّب مدل", title: "زمین بازی مدل", description: "سؤال بپرس؛ همان backend واقعی چت پاسخ می‌دهد. چیزی ذخیره نمی‌شود.", icon: FlaskConical, group: "هوش مصنوعی" },
  { slug: "ai-logs", nav: "گزارش اجرا", title: "گزارش اجرای AI", description: "نتیجهٔ هر فراخوانی مدل (بدون متن کاربر) و ردیابی تغییرات پنل.", icon: ScrollText, group: "هوش مصنوعی" },
  { slug: "users", nav: "کاربران", title: "کاربران", description: "آخرین ثبت‌نام‌ها و نوع حساب‌ها؛ از جدول users خوانده می‌شود.", icon: Users, group: "عملیات" },
  { slug: "orders", nav: "سفارش‌ها", title: "سفارش‌ها", description: "آخرین سفارش‌ها و وضعیت پرداخت‌ها.", icon: ShoppingBag, group: "عملیات" },
  { slug: "tickets", nav: "پشتیبانی", title: "تیکت‌های پشتیبانی", description: "آخرین تیکت‌ها برای پیگیری تیم پشتیبانی.", icon: LifeBuoy, group: "عملیات" },
  { slug: "consults", nav: "مشاوره‌ها", title: "درخواست‌های مشاوره", description: "درخواست‌های رزرو مشاوره و وضعیت آن‌ها.", icon: PhoneCall, group: "عملیات" },
  { slug: "reports", nav: "گزارش‌ها", title: "گزارش‌ها", description: "آمار تجمیعی محصول از پایگاه داده.", icon: BarChart3, group: "عملیات" },
  { slug: "env", nav: "متغیرهای محیطی", title: "متغیرهای محیطی", description: "تنظیم، ویرایش و حذف رمزنگاری‌شدهٔ کلیدها و فلگ‌های برنامه — بدون restart، با audit.", icon: KeyRound, group: "عملیات" },
];

export const findSection = (slug: string) => SECTIONS.find((section) => section.slug === slug);
