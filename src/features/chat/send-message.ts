import { isAbortError } from "@/lib/delay";
import { createId } from "@/lib/id";
import { chatService } from "@/services";
import { useAdminStore } from "@/stores/admin-store";
import { useChatStore } from "@/stores/chat-store";
import { useLibraryStore } from "@/stores/library-store";
import { useUiStore } from "@/stores/ui-store";
import { useUserStore } from "@/stores/user-store";
import { pickPromo } from "./promo";
import { currentQuota } from "./quota";

/* Streams live outside React so a reply keeps arriving if the user navigates away. */
const controllers = new Map<string, AbortController>();

export function stopReply(conversationId: string) {
  controllers.get(conversationId)?.abort();
}

async function reply(conversationId: string, text: string) {
  const store = useChatStore.getState();
  const history = store.conversations.find((c) => c.id === conversationId)?.messages ?? [];
  const id = createId("msg");
  const controller = new AbortController();
  controllers.set(conversationId, controller);
  store.addMessage(conversationId, { id, role: "assistant", text: "", createdAt: new Date().toISOString(), source: "text", status: "streaming" });

  let answer = "";
  try {
    const { profile, preferences } = useUserStore.getState();
    const request = { conversationId, history, text, profile, answerStyle: preferences.answerStyle };
    for await (const event of chatService.streamReply(request, controller.signal)) {
      const { updateMessage } = useChatStore.getState();
      if (event.type === "delta") {
        answer += event.text;
        updateMessage(conversationId, id, { text: answer });
      } else {
        const actions = preferences.courseSuggestions ? event.actions : event.actions?.filter((a) => !a.href.startsWith("/courses"));
        const promo = pickPromo(text, history, useAdminStore.getState().promo, preferences.courseSuggestions);
        updateMessage(conversationId, id, { status: "done", actions, suggestions: event.suggestions, promo });
      }
    }
  } catch (error) {
    useChatStore.getState().updateMessage(conversationId, id, { status: isAbortError(error) ? "stopped" : "error" });
  } finally {
    controllers.delete(conversationId);
  }
}

export function sendMessage(conversationId: string, raw: string) {
  const text = raw.trim();
  if (!text || controllers.has(conversationId) || currentQuota().exhausted) return false;
  if (!useAdminStore.getState().chatbot.active) {
    useUiStore.getState().showToast("دستیار فعلاً غیرفعال است.");
    return false;
  }
  useLibraryStore.getState().countMessage();
  useChatStore.getState().addMessage(conversationId, {
    id: createId("msg"),
    role: "user",
    text,
    createdAt: new Date().toISOString(),
    source: "text",
  });
  void reply(conversationId, text);
  return true;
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
