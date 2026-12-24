import type { Metadata } from "next";
import { PowerView } from "@/features/finance/finance-views";

export const metadata: Metadata = {
  title: "قدرت خرید",
  description: "خلاصه قدرت خرید",
  robots: { index: false },
};

export default function Page() {
  return <PowerView />;
}
