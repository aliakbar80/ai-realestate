"use client";

import { ErrorState } from "@/components/ui/states";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl p-5 pt-20">
      <ErrorState message="مشکلی پیش آمد." onRetry={reset} />
    </div>
  );
}
