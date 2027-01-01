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
  pendingVoice: boolean;
  /** The message being read aloud. */
  speakingId: string | null;
  /** True while the read-aloud is paused mid-sentence (tiny-ava / device voice). */
  speakingPaused: boolean;
  setSpeaking: (id: string | null) => void;
  setSpeakingPaused: (paused: boolean) => void;
  setHydrated: () => void;
  showToast: (message: string) => void;
  dismissToast: () => void;
  setPendingPrompt: (prompt: string, voice?: boolean) => void;
  takePendingPrompt: () => string | null;
}

export const useUiStore = create<UiState>((set, get) => ({
  hydrated: false,
  toast: null,
  pendingPrompt: null,
  pendingVoice: false,
  speakingId: null,
  speakingPaused: false,
  setSpeaking: (speakingId) => set({ speakingId }),
  setSpeakingPaused: (speakingPaused) => set({ speakingPaused }),
  setHydrated: () => set({ hydrated: true }),
  showToast: (message) => set({ toast: { id: Date.now(), message } }),
  dismissToast: () => set({ toast: null }),
  setPendingPrompt: (pendingPrompt, voice = false) => set({ pendingPrompt, pendingVoice: voice }),
  takePendingPrompt: () => {
    const prompt = get().pendingPrompt;
    if (prompt) set({ pendingPrompt: null });
    return prompt;
  },
}));
