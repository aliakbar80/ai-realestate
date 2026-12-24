import type { Metadata } from "next";
import { PaymentResultView } from "@/features/courses/course-views";

export const metadata: Metadata = {
  title: "نتیجه پرداخت",
  description: "نتیجه پرداخت آزمایشی",
  robots: { index: false },
};

export default function Page() {
  return <PaymentResultView />;
}
