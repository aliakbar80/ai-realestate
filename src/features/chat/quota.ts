import { useAdminStore } from "@/stores/admin-store";
import { useLibraryStore } from "@/stores/library-store";

/** Only the free plan has a message cap; any active subscription lifts it. */
export function chatQuota(plan: string, sent: number, freeMessages: number) {
  const limited = plan === "free";
  const remaining = limited ? Math.max(0, freeMessages - sent) : Infinity;
  return { limited, used: Math.min(sent, freeMessages), remaining, exhausted: remaining === 0 };
}

export function currentQuota() {
  const { plan, sentMessages } = useLibraryStore.getState();
  return chatQuota(plan, sentMessages, useAdminStore.getState().limit.freeMessages);
}

export function useChatQuota() {
  const plan = useLibraryStore((s) => s.plan);
  const sent = useLibraryStore((s) => s.sentMessages);
  const freeMessages = useAdminStore((s) => s.limit.freeMessages);
  return { ...chatQuota(plan, sent, freeMessages), total: freeMessages };
}
