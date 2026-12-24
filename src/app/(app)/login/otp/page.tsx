import type { Metadata } from "next";
import { OtpView } from "@/features/account/auth-views";

export const metadata: Metadata = {
  title: "کد تأیید",
  description: "تأیید کد ورود",
  robots: { index: false },
};

export default function Page() {
  return <OtpView />;
}
