import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/states";
import { CompareView } from "@/features/areas/area-views";

export const metadata: Metadata = {
  title: "مقایسه محله‌ها",
  description: "مقایسه محله‌ها",
};

export default function Page() {
  return (
    <Suspense fallback={<Skeleton />}>
      <CompareView />
    </Suspense>
  );
}
