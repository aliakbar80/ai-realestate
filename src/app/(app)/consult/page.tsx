import type { Metadata } from "next";
import { ConsultView } from "@/features/account/support-views";

export const metadata: Metadata = {
  title: "درخواست مشاوره",
  description: "مشاوره با کارشناس ملک",
};

export default function Page() {
  return <ConsultView />;
}
