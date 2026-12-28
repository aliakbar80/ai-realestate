import { isAbortError } from "@/lib/delay";
import { createSpeaker, stopSpeaking } from "@/lib/speech/speaker";
import { createId } from "@/lib/id";
import { chatService } from "@/services";
import { useAdminStore } from "@/stores/admin-store";
import { useChatStore } from "@/stores/chat-store";
import { useLibraryStore } from "@/stores/library-store";
import { useUiStore } from "@/stores/ui-store";
import { useUserStore } from "@/stores/user-store";
import type { MessagePart } from "@/types";
import { pickPromo } from "./promo";
import { currentQuota } from "./quota";

/* Streams live outside React so a reply keeps arriving if the user navigates away. */
const controllers = new Map<string, AbortController>();

export function stopReply(conversationId: string) {
  controllers.get(conversationId)?.abort();
  stopSpeaking();
}

async function reply(conversationId: string, text: string, event?: "profile-saved", voice = false) {
  const store = useChatStore.getState();
  const history = store.conversations.find((c) => c.id === conversationId)?.messages ?? [];
  const id = createId("msg");
  const controller = new AbortController();
  controllers.set(conversationId, controller);
  store.addMessage(conversationId, { id, role: "assistant", text: "", createdAt: new Date().toISOString(), source: voice ? "voice" : "text", status: "streaming" });
  // Read aloud sentence by sentence while the text is still arriving.
  const speaker = voice ? createSpeaker(id) : null;

  let parts: MessagePart[] = [];
  // A card that arrives before any words waits: the message reads first, then its tool result.
  let waiting: MessagePart[] = [];
  const show = (next: MessagePart[]) => {
    parts = next;
    const answer = parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n\n");
    useChatStore.getState().updateMessage(conversationId, id, { parts, text: answer, activity: undefined });
  };
  try {
    const { profile, preferences } = useUserStore.getState();
    const request = { conversationId, history, text, profile, answerStyle: preferences.answerStyle, event };
    for await (const chunk of chatService.streamReply(request, controller.signal)) {
      const { updateMessage } = useChatStore.getState();
      if (chunk.type === "activity") {
        updateMessage(conversationId, id, { activity: chunk.label });
      } else if (chunk.type === "block") {
        if (chunk.block.kind === "courses" && !preferences.courseSuggestions) continue;
        speaker?.flush();
        const card: MessagePart = { type: "block", block: chunk.block };
        if (parts.some((part) => part.type === "text")) show([...parts, card]);
        else waiting.push(card);
      } else if (chunk.type === "delta") {
        speaker?.push(chunk.text);
        // A card can land in the middle of a sentence; the words still belong to
        // the one text part, and text always reads before the cards.
        const at = parts.findLastIndex((part) => part.type === "text");
        const withText: MessagePart[] =
          at >= 0
            ? parts.map((part, index) => (index === at && part.type === "text" ? { type: "text", text: part.text + chunk.text } : part))
            : [{ type: "text", text: chunk.text }, ...parts];
        parts = withText;
        if (waiting.length) {
          const held = waiting;
          waiting = [];
          show([...parts, ...held]);
        } else show(parts);
      } else {
        if (waiting.length) {
          const held = waiting;
          waiting = [];
          show([...parts, ...held]);
        }
        speaker?.finish();
        const actions = preferences.courseSuggestions ? chunk.actions : chunk.actions?.filter((a) => !a.href.startsWith("/courses"));
        const promo = event ? undefined : pickPromo(text, history, useAdminStore.getState().promo, preferences.courseSuggestions);
        updateMessage(conversationId, id, { status: "done", activity: undefined, actions, suggestions: chunk.suggestions, offline: chunk.offline, promo });
      }
    }
  } catch (error) {
    // Left in the console so a failed reply can be told apart from a slow one.
    if (!isAbortError(error)) console.warn("[reply-failed]", error);
    if (speaker) stopSpeaking();
    useChatStore.getState().updateMessage(conversationId, id, { activity: undefined, status: isAbortError(error) ? "stopped" : "error" });
  } finally {
    controllers.delete(conversationId);
  }
}

export function sendMessage(conversationId: string, raw: string, { voice = false } = {}) {
  const text = raw.trim();
  if (!text || controllers.has(conversationId) || currentQuota().exhausted) return false;
  if (!useAdminStore.getState().chatbot.active) {
    useUiStore.getState().showToast("دستیار فعلاً غیرفعال است.");
    return false;
  }
  stopSpeaking();
  useLibraryStore.getState().countMessage();
  useChatStore.getState().addMessage(conversationId, {
    id: createId("msg"),
    role: "user",
    text,
    createdAt: new Date().toISOString(),
    source: voice ? "voice" : "text",
  });
  void reply(conversationId, text, undefined, voice);
  return true;
}

/** Comments on something the user just did. It isn't a user message, so it doesn't use the quota. */
export function followUp(conversationId: string, event: "profile-saved") {
  if (controllers.has(conversationId) || !useAdminStore.getState().chatbot.active) return;
  void reply(conversationId, "", event);
}

/** Re-runs the reply for a failed assistant message. */
export function retryReply(conversationId: string, failedId: string) {
  const store = useChatStore.getState();
  const messages = store.conversations.find((c) => c.id === conversationId)?.messages ?? [];
  const index = messages.findIndex((m) => m.id === failedId);
  const question = messages.slice(0, index).reverse().find((m) => m.role === "user");
  if (index < 0 || !question || controllers.has(conversationId)) return;
  store.removeMessage(conversationId, failedId);
  void reply(conversationId, question.text);
}
