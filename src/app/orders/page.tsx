import type { Metadata } from "next";
import { OrdersView } from "@/features/account/library-views";

export const metadata: Metadata = {
  title: "سفارش‌ها",
  description: "سفارش‌ها",
  robots: { index: false },
};

export default function Page() {
  return <OrdersView />;
}
