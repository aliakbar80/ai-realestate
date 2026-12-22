import type { Metadata } from "next";
import { IntakeView } from "@/features/finance/finance-views";

export const metadata: Metadata = {
  title: "شناخت مالی",
  description: "شناخت وضعیت مالی در سه گام",
};

export default function Page() {
  return <IntakeView />;
}
