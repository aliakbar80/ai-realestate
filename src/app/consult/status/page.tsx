import type { Metadata } from "next";
import { ConsultStatusView } from "@/features/account/support-views";

export const metadata: Metadata = {
  title: "پیگیری مشاوره",
  description: "وضعیت درخواست‌ها",
  robots: { index: false },
};

export default function Page() {
  return <ConsultStatusView />;
}
