import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/states";
import { ChatView } from "@/features/chat/chat-view";

export const metadata: Metadata = {
  title: "گفتگوی متنی",
  description: "گفتگو با مشاور هوشمند vahidi ai",
};

export default function Page() {
  return (
    <Suspense fallback={<Skeleton />}>
      <ChatView />
    </Suspense>
  );
}
