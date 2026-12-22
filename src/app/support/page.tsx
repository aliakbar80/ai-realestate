import type { Metadata } from "next";
import { SupportView } from "@/features/account/support-views";

export const metadata: Metadata = {
  title: "پشتیبانی",
  description: "سؤال‌های متداول و پشتیبانی",
};

export default function Page() {
  return <SupportView />;
}
