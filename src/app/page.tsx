import type { Metadata } from "next";
import { HomeView } from "@/features/home/home-view";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Page() {
  return <HomeView />;
}
