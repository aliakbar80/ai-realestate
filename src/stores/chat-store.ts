import { create } from "zustand";
import { persist } from "zustand/middleware";
import { STORAGE_PREFIX } from "@/constants/app";
import { createId } from "@/lib/id";
import { seedConversations } from "@/mocks/seed";
import type { ChatMessage, Conversation } from "@/types";
import { jsonStorage } from "./storage";
import { clearConversationsRemote, flushConversationSave, queueConversationSave, removeConversationRemote } from "./sync";
import { useUserStore } from "./user-store";

const MAX_CONVERSATIONS = 30;

interface ChatState {
  conversations: Conversation[];
  seeded: boolean;
  seed: () => void;
  createConversation: (topic?: string) => string;
  addMessage: (conversationId: string, message: ChatMessage) => void;
  updateMessage: (conversationId: string, messageId: string, patch: Partial<ChatMessage>) => void;
  removeMessage: (conversationId: string, messageId: string) => void;
  removeConversation: (id: string) => void;
  clear: () => void;
  /** The history that came from the server. */
  applyServer: (conversations: Conversation[]) => void;
}

const titleFrom = (text: string) => (text.length > 40 ? `${text.slice(0, 40)}…` : text);

/**
 * The server wins, except for a change made in this browser that has not reached
 * it yet (a panel that just opened, a reply sent while the reload happened).
 */
function mergeConversations(local: Conversation[], remote: Conversation[]): Conversation[] {
  const byId = new Map(remote.map((c) => [c.id, c]));
  for (const conversation of local) {
    const other = byId.get(conversation.id);
    if (!other) {
      if (conversation.messages.length) byId.set(conversation.id, conversation);
      continue;
    }
    if (conversation.updatedAt > other.updatedAt) byId.set(conversation.id, conversation);
  }
  return [...byId.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, MAX_CONVERSATIONS);
}

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => {
      const patch = (id: string, fn: (c: Conversation) => Conversation, immediate = false) => {
        set((s) => ({ conversations: s.conversations.map((c) => (c.id === id ? fn(c) : c)) }));
        const updated = get().conversations.find((c) => c.id === id);
        if (!updated) return;
        // A finished reply is worth saving at once; a streaming one is debounced.
        if (immediate) flushConversationSave(updated);
        else queueConversationSave(updated);
      };

      return {
        conversations: [],
        seeded: false,
        seed: () => set((s) => (s.seeded ? s : { seeded: true, conversations: seedConversations() })),
        applyServer: (conversations) =>
          set((s) => ({ conversations: mergeConversations(s.conversations, conversations), seeded: true })),
        createConversation: (topic = "گفتگوی تازه") => {
          const id = createId("conv");
          const now = new Date().toISOString();
          const conversation: Conversation = { id, title: "گفتگوی تازه", topic, createdAt: now, updatedAt: now, messages: [] };
          set((s) => ({
            // Drop abandoned empty drafts so history stays meaningful.
            conversations: [conversation, ...s.conversations.filter((c) => c.messages.length > 0)].slice(0, MAX_CONVERSATIONS),
          }));
          return id;
        },
        addMessage: (conversationId, message) =>
          patch(conversationId, (c) => ({
            ...c,
            updatedAt: message.createdAt,
            title: c.messages.length === 0 && message.role === "user" ? titleFrom(message.text) : c.title,
            messages: [...c.messages, message],
          })),
        updateMessage: (conversationId, messageId, changes) =>
          patch(
            conversationId,
            (c) => ({
              ...c,
              messages: c.messages.map((m) => (m.id === messageId ? { ...m, ...changes } : m)),
            }),
            // A finished reply, or a screen opened inside the message, must be on the
            // server before the page can be reloaded.
            Boolean(
              (changes.status && changes.status !== "streaming") ||
                changes.panel !== undefined ||
                changes.panelTrail !== undefined ||
                changes.panelClosed !== undefined,
            ),
          ),
        removeMessage: (conversationId, messageId) =>
          patch(conversationId, (c) => ({ ...c, messages: c.messages.filter((m) => m.id !== messageId) })),
        removeConversation: (id) => {
          set((s) => ({ conversations: s.conversations.filter((c) => c.id !== id) }));
          removeConversationRemote(id);
        },
        clear: () => {
          set({ conversations: [], seeded: true });
          clearConversationsRemote();
        },
      };
    },
    {
      name: `${STORAGE_PREFIX}.chats.v1`,
      storage: jsonStorage,
      skipHydration: true,
      partialize: (s) =>
        useUserStore.getState().preferences.saveHistory
          ? { conversations: s.conversations, seeded: s.seeded }
          : { conversations: [], seeded: true },
      merge: (persisted, current) => {
        const stored = persisted as Partial<ChatState> | undefined;
        if (!stored || !Array.isArray(stored.conversations)) return current;
        return {
          ...current,
          seeded: Boolean(stored.seeded),
          // A reload can interrupt a stream; never restore a half-typed state.
          conversations: stored.conversations.map((c) => ({
            ...c,
            messages: c.messages.map((m) => (m.status === "streaming" ? { ...m, status: "stopped" as const } : m)),
          })),
        };
      },
    },
  ),
);
