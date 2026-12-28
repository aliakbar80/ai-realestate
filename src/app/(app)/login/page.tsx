import type { Metadata } from "next";
import { LoginView } from "@/features/account/auth-views";

export const metadata: Metadata = {
  title: "ورود",
  description: "ورود به vahidi ai",
};

export default function Page() {
  return <LoginView />;
}
