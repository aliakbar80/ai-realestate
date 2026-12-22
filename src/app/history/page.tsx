import type { Metadata } from "next";
import { HistoryView } from "@/features/account/history-view";

export const metadata: Metadata = {
  title: "گفتگوهای من",
  description: "تاریخچه گفتگوها",
  robots: { index: false },
};

export default function Page() {
  return <HistoryView />;
}
