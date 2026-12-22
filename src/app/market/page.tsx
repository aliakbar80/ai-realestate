import type { Metadata } from "next";
import { MarketView } from "@/features/areas/market-view";

export const metadata: Metadata = {
  title: "بازار طلا و ارز",
  description: "نرخ‌های نمونه طلا و ارز",
};

export default function Page() {
  return <MarketView />;
}
