/**
 * Mono 16 kHz float32 PCM — the exact format TinyASR (and our own capture path) speaks.
 * Pure helpers, shared by the recorder and the tests; no browser APIs here.
 */

/** Bytes per second of 16 kHz mono float32 PCM. */
export const PCM_BYTES_PER_SECOND = 16_000 * 4;
/** Longest recording we accept (mirror of the recorder's 60 s limit). */
export const PCM_MAX_SECONDS = 60;
export const PCM_CONTENT_TYPE = "application/x-pcm+f32le";

export function mergeFloat32(chunks: Float32Array[], total = chunks.reduce((n, chunk) => n + chunk.length, 0)): Float32Array {
  const out = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** Whole float32 samples, non-empty, within the recording limit. */
export function isValidPcm(bytes: number): boolean {
  return Number.isFinite(bytes) && bytes > 0 && bytes % 4 === 0 && bytes <= PCM_BYTES_PER_SECOND * PCM_MAX_SECONDS;
}

/** Samples below ~100 ms carry no speech; treat them as silence, not audio. */
export function hasMinimumSpeech(samples: number): boolean {
  return samples >= 1_600;
}

/**
 * Linear-interpolation resampler. Some browsers ignore the requested AudioContext rate
 * and hand out their hardware rate instead (typically 48 kHz) — feeding that to TinyASR
 * as if it were 16 kHz produces fluent nonsense. Call this whenever the actual rate differs.
 * Good enough for speech (the engine's front-end is mel filterbanks, not a polyphase filter).
 */
export function resampleTo16k(samples: Float32Array, fromRate: number): Float32Array {
  if (!Number.isFinite(fromRate) || fromRate <= 0) return samples;
  if (Math.abs(fromRate - 16_000) < 1) return samples;
  const outLength = Math.floor((samples.length * 16_000) / fromRate);
  const out = new Float32Array(outLength);
  const step = fromRate / 16_000;
  for (let i = 0; i < outLength; i++) {
    const src = i * step;
    const j = Math.floor(src);
    const frac = src - j;
    const a = samples[j] ?? 0;
    const b = samples[Math.min(j + 1, samples.length - 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}
