import { describe, expect, it } from "vitest";
import { hasMinimumSpeech, isValidPcm, mergeFloat32, resampleTo16k, PCM_BYTES_PER_SECOND, PCM_CONTENT_TYPE, PCM_MAX_SECONDS } from "./pcm";

describe("PCM helpers", () => {
  it("mergeFloat32 concatenates chunks in order", () => {
    const out = mergeFloat32([new Float32Array([1, 2]), new Float32Array([3, 4, 5])]);
    expect(Array.from(out)).toEqual([1, 2, 3, 4, 5]);
  });

  it("mergeFloat32 handles no chunks", () => {
    expect(mergeFloat32([]).length).toBe(0);
  });

  it("isValidPcm accepts whole-float32 audio within the 60 s limit", () => {
    expect(isValidPcm(4)).toBe(true);
    expect(isValidPcm(PCM_BYTES_PER_SECOND)).toBe(true);
    expect(isValidPcm(PCM_BYTES_PER_SECOND * PCM_MAX_SECONDS)).toBe(true);
  });

  it("isValidPcm rejects empty, sub-float32, non-finite and over-limit input", () => {
    expect(isValidPcm(0)).toBe(false);
    expect(isValidPcm(2)).toBe(false);
    expect(isValidPcm(-16)).toBe(false);
    expect(isValidPcm(Number.NaN)).toBe(false);
    expect(isValidPcm(3)).toBe(false);
    expect(isValidPcm(PCM_BYTES_PER_SECOND * PCM_MAX_SECONDS + 4)).toBe(false);
  });

  it("hasMinimumSpeech demands ~100 ms of audio", () => {
    expect(hasMinimumSpeech(1_599)).toBe(false);
    expect(hasMinimumSpeech(1_600)).toBe(true);
  });

  it("exposes the content type the capture and the route agree on", () => {
    expect(PCM_CONTENT_TYPE).toBe("application/x-pcm+f32le");
  });

  it("resampleTo16k is a no-op at 16 kHz", () => {
    const input = new Float32Array([0.1, 0.2, 0.3]);
    expect(resampleTo16k(input, 16_000)).toBe(input);
  });

  it("resampleTo16k halves the length from 32 kHz and keeps amplitude", () => {
    const input = new Float32Array(1_600).fill(0.5);
    const out = resampleTo16k(input, 32_000);
    expect(out.length).toBe(800);
    expect(out[100]).toBeCloseTo(0.5, 5);
  });

  it("resampleTo16k downsamples 48 kHz to 16 kHz (a third of the samples)", () => {
    const input = new Float32Array(4_800).fill(0.25);
    const out = resampleTo16k(input, 48_000);
    expect(out.length).toBe(1_600);
    expect(out[800]).toBeCloseTo(0.25, 5);
  });

  it("resampleTo16k tolerates nonsense rates instead of crashing", () => {
    const input = new Float32Array([1, 2, 3]);
    expect(resampleTo16k(input, Number.NaN)).toBe(input);
    expect(resampleTo16k(input, 0)).toBe(input);
  });
});
