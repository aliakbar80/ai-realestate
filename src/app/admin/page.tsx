import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { routes } from "@/constants/routes";

export const metadata: Metadata = { title: "مدیریت" };

export default function Page() {
  redirect(routes.adminSection("dashboard"));
}
