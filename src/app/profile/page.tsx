import type { Metadata } from "next";
import { ProfileView } from "@/features/account/profile-views";

export const metadata: Metadata = {
  title: "حساب من",
  description: "حساب کاربری",
  robots: { index: false },
};

export default function Page() {
  return <ProfileView />;
}
