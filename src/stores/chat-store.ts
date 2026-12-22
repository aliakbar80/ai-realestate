import { create } from "zustand";
import { persist } from "zustand/middleware";
import { STORAGE_PREFIX } from "@/constants/app";
import { createId } from "@/lib/id";
import { seedConversations } from "@/mocks/seed";
import type { ChatMessage, Conversation } from "@/types";
import { jsonStorage } from "./storage";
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
}

const titleFrom = (text: string) => (text.length > 40 ? `${text.slice(0, 40)}…` : text);

export const useChatStore = create<ChatState>()(
  persist(
    (set) => {
      const patch = (id: string, fn: (c: Conversation) => Conversation) =>
        set((s) => ({ conversations: s.conversations.map((c) => (c.id === id ? fn(c) : c)) }));

      return {
        conversations: [],
        seeded: false,
        seed: () => set((s) => (s.seeded ? s : { seeded: true, conversations: seedConversations() })),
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
          patch(conversationId, (c) => ({
            ...c,
            messages: c.messages.map((m) => (m.id === messageId ? { ...m, ...changes } : m)),
          })),
        removeMessage: (conversationId, messageId) =>
          patch(conversationId, (c) => ({ ...c, messages: c.messages.filter((m) => m.id !== messageId) })),
        removeConversation: (id) => set((s) => ({ conversations: s.conversations.filter((c) => c.id !== id) })),
        clear: () => set({ conversations: [], seeded: true }),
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
