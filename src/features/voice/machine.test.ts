import { describe, expect, it } from "vitest";
import { initialVoice, voiceReducer, voiceStatus, type VoiceAction } from "./machine";

const run = (...actions: VoiceAction[]) => actions.reduce(voiceReducer, initialVoice);
const live: VoiceAction[] = [{ type: "start" }, { type: "connected" }];

describe("voice state machine", () => {
  it("goes through listening → thinking → speaking → listening", () => {
    expect(voiceStatus(run({ type: "start" }))).toBe("connecting");
    expect(voiceStatus(run(...live))).toBe("listening");
    expect(voiceStatus(run(...live, { type: "thinking" }))).toBe("thinking");
    const speaking = run(...live, { type: "thinking" }, { type: "assistant-speech", text: "سلام", final: false });
    expect(voiceStatus(speaking)).toBe("speaking");
    expect(voiceStatus(voiceReducer(speaking, { type: "speech-ended" }))).toBe("listening");
  });

  it("shows muted only while listening, and paused over any live phase", () => {
    expect(voiceStatus(run(...live, { type: "toggle-mute" }))).toBe("muted");
    expect(voiceStatus(run(...live, { type: "thinking" }, { type: "toggle-mute" }))).toBe("thinking");
    expect(voiceStatus(run(...live, { type: "toggle-pause" }))).toBe("paused");
  });

  it("ignores events while idle or disconnected, and can restart", () => {
    expect(run({ type: "connected" })).toBe(initialVoice);
    const dropped = run(...live, { type: "disconnected" }, { type: "thinking" });
    expect(voiceStatus(dropped)).toBe("disconnected");
    expect(voiceStatus(voiceReducer(dropped, { type: "start" }))).toBe("connecting");
  });
});
