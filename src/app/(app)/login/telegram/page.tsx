import type { Metadata } from "next";
import { TelegramView } from "@/features/account/auth-views";

export const metadata: Metadata = {
  title: "ورود با تلگرام",
  description: "ورود با تلگرام",
  robots: { index: false },
};

export default function Page() {
  return <TelegramView />;
}
