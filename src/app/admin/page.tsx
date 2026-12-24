import type { Metadata } from "next";
import { AdminPage } from "@/features/admin/admin-page";

export const metadata: Metadata = { title: "مدیریت" };

export default function Page() {
  return <AdminPage slug="" />;
}
