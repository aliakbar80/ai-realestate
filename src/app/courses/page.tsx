import type { Metadata } from "next";
import { CatalogView } from "@/features/courses/course-views";

export const metadata: Metadata = {
  title: "آموزش‌ها",
  description: "دوره‌های کوتاه پیش از خرید ملک",
};

export default function Page() {
  return <CatalogView />;
}
