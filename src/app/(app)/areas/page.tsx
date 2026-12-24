import type { Metadata } from "next";
import { AreasView } from "@/features/areas/area-views";

export const metadata: Metadata = {
  title: "پیشنهاد مناطق",
  description: "محله‌های متناسب با بودجه",
};

export default function Page() {
  return <AreasView />;
}
