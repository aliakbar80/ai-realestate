import type { Metadata } from "next";
import { SavedView } from "@/features/areas/area-views";

export const metadata: Metadata = {
  title: "مناطق ذخیره‌شده",
  description: "محله‌های ذخیره‌شده",
  robots: { index: false },
};

export default function Page() {
  return <SavedView />;
}
