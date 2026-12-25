import type { VoiceEvent } from "@/services/types";

export type VoicePhase = "idle" | "connecting" | "listening" | "thinking" | "speaking" | "disconnected";
export type VoiceStatus = VoicePhase | "muted" | "paused";

export interface VoiceModel {
  phase: VoicePhase;
  muted: boolean;
  paused: boolean;
  /** The words are ready and the first sound hasn't started yet. */
  preparing: boolean;
  userText: string;
  assistantText: string;
}

export type VoiceAction =
  | VoiceEvent
  | { type: "start" }
  | { type: "end" }
  | { type: "toggle-mute" }
  | { type: "toggle-pause" }
  | { type: "stop-response" };

export const initialVoice: VoiceModel = { phase: "idle", muted: false, paused: false, preparing: false, userText: "", assistantText: "" };

export function voiceReducer(model: VoiceModel, action: VoiceAction): VoiceModel {
  if (action.type === "start") return { ...initialVoice, phase: "connecting" };
  if (action.type === "end") return initialVoice;
  // Nothing else applies until a session exists, or after it has dropped.
  if (model.phase === "idle" || model.phase === "disconnected") return model;

  switch (action.type) {
    case "connected":
      return { ...model, phase: "listening" };
    case "disconnected":
      return { ...model, phase: "disconnected", paused: false };
    case "toggle-mute":
      return { ...model, muted: !model.muted };
    case "toggle-pause":
      return { ...model, paused: !model.paused };
    case "user-transcript":
      // A new utterance replaces the previous exchange on screen.
      return { ...model, userText: action.text, assistantText: model.phase === "listening" ? "" : model.assistantText };
    case "thinking":
      return { ...model, phase: "thinking", assistantText: "" };
    case "preparing":
      return { ...model, phase: "thinking", preparing: true };
    case "assistant-speech":
      return { ...model, phase: "speaking", preparing: false, assistantText: action.text };
    case "speech-ended":
      return { ...model, phase: "listening", preparing: false, userText: "" };
    case "block":
      return model;
    case "stop-response":
      return model.phase === "speaking" || model.phase === "thinking" ? { ...model, paused: false } : model;
    case "demo":
      return model;
  }
}

export function voiceStatus({ phase, muted, paused }: VoiceModel): VoiceStatus {
  if (phase === "idle" || phase === "disconnected") return phase;
  if (paused) return "paused";
  if (muted && phase === "listening") return "muted";
  return phase;
}
