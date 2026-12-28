import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/states";
import { VoiceView } from "@/features/voice/voice-view";

export const metadata: Metadata = {
  title: "گفتگوی صوتی",
  description: "گفتگوی صوتی با vahidi ai",
};

export default function Page() {
  return (
    <Suspense fallback={<Skeleton />}>
      <VoiceView />
    </Suspense>
  );
}
