import type { Metadata } from "next";
import { NotificationsView } from "@/features/account/library-views";

export const metadata: Metadata = {
  title: "اعلان‌ها",
  description: "اعلان‌ها",
  robots: { index: false },
};

export default function Page() {
  return <NotificationsView />;
}
