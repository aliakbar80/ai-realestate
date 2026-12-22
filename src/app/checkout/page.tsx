import type { Metadata } from "next";
import { CheckoutView } from "@/features/courses/course-views";

export const metadata: Metadata = {
  title: "سبد خرید",
  description: "پرداخت آزمایشی",
  robots: { index: false },
};

export default function Page() {
  return <CheckoutView />;
}
