import type { Metadata } from "next";
import { AssetsView } from "@/features/finance/finance-views";

export const metadata: Metadata = {
  title: "پروفایل مالی",
  description: "ویرایش دارایی و هدف",
  robots: { index: false },
};

export default function Page() {
  return <AssetsView />;
}
