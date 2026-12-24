import { describe, expect, it } from "vitest";
import { toPlayable } from "./wav";

describe("toPlayable", () => {
  it("adds a WAV header to PCM samples", () => {
    const { bytes, type } = toPlayable(new Uint8Array([1, 2, 3, 4]), "audio/L16;codec=pcm;rate=16000");
    expect(type).toBe("audio/wav");
    expect(bytes.length).toBe(48);
    expect(new DataView(bytes.buffer).getUint32(24, true)).toBe(16000);
    expect([...bytes.subarray(44)]).toEqual([1, 2, 3, 4]);
  });

  it("leaves ready-made audio alone", () => {
    expect(toPlayable(new Uint8Array([9, 9]), "audio/mpeg")).toEqual({ bytes: new Uint8Array([9, 9]), type: "audio/mpeg" });
  });
});
