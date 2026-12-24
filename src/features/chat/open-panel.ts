import { createId } from "@/lib/id";
import { useChatStore } from "@/stores/chat-store";

/** Shows a screen as the next item of the conversation. It is not a chat message, so it doesn't use the quota. */
export function openPanel(conversationId: string, href: string) {
  const store = useChatStore.getState();
  const last = store.conversations.find((c) => c.id === conversationId)?.messages.at(-1);
  if (last?.panel === href) return store.updateMessage(conversationId, last.id, { panelClosed: false });
  store.addMessage(conversationId, {
    id: createId("msg"),
    role: "assistant",
    text: "",
    createdAt: new Date().toISOString(),
    source: "text",
    status: "done",
    panel: href,
  });
}
