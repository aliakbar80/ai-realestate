import type { Metadata } from "next";
import { ReportsView } from "@/features/account/library-views";

export const metadata: Metadata = {
  title: "گزارش‌ها",
  description: "گزارش‌های مقایسه",
  robots: { index: false },
};

export default function Page() {
  return <ReportsView />;
}
