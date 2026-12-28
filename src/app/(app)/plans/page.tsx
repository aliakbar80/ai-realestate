import type { Metadata } from "next";
import { PlansView } from "@/features/account/library-views";

export const metadata: Metadata = {
  title: "طرح و اعتبار",
  description: "طرح‌های vahidi ai",
};

export default function Page() {
  return <PlansView />;
}
