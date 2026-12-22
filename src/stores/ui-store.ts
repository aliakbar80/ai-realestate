import { create } from "zustand";

interface Toast {
  id: number;
  message: string;
}

interface UiState {
  hydrated: boolean;
  toast: Toast | null;
  /** A prompt typed outside the chat screen, consumed once by the chat view. */
  pendingPrompt: string | null;
  setHydrated: () => void;
  showToast: (message: string) => void;
  dismissToast: () => void;
  setPendingPrompt: (prompt: string) => void;
  takePendingPrompt: () => string | null;
}

export const useUiStore = create<UiState>((set, get) => ({
  hydrated: false,
  toast: null,
  pendingPrompt: null,
  setHydrated: () => set({ hydrated: true }),
  showToast: (message) => set({ toast: { id: Date.now(), message } }),
  dismissToast: () => set({ toast: null }),
  setPendingPrompt: (pendingPrompt) => set({ pendingPrompt }),
  takePendingPrompt: () => {
    const prompt = get().pendingPrompt;
    if (prompt) set({ pendingPrompt: null });
    return prompt;
  },
}));
