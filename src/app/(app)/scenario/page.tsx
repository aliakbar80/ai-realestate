import type { Metadata } from "next";
import { ScenarioView } from "@/features/areas/area-views";

export const metadata: Metadata = {
  title: "سناریوها",
  description: "تحلیل اگر / آنگاه",
  robots: { index: false },
};

export default function Page() {
  return <ScenarioView />;
}
