import type { Metadata } from "next";
import { SettingsView } from "@/features/account/profile-views";

export const metadata: Metadata = {
  title: "تنظیمات",
  description: "تنظیمات و داده‌ها",
  robots: { index: false },
};

export default function Page() {
  return <SettingsView />;
}
