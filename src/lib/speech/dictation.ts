/**
 * Persian speech-to-text, on-device first: the microphone is captured as raw mono
 * 16 kHz float32 PCM in the browser and decoded on the same device by TinyASR
 * (Telegram's open-source recognizer, WebAssembly build — see docs/tinyasr-migration.md).
 * If the local recognizer is unavailable or fails, the recording falls back to the
 * server-side TinyASR engine (POST /api/transcribe). No Chrome/Edge recognition,
 * no external STT service, no key when the sidecar is installed.
 */
import { PcmCapture, browserCanCapture, hasMinimumSpeech } from "./pcm-capture";
import { PCM_CONTENT_TYPE } from "./pcm";
import { transcribeLocally, type ModelProgress } from "./tinyasr-local";

const ERRORS: Record<string, string> = {
  "not-allowed": "اجازه استفاده از میکروفون داده نشد.",
  "audio-capture": "میکروفونی پیدا نشد.",
  "no-speech": "صدایی نشنیدم؛ دوباره امتحان کن.",
};
const MAX_RECORDING = 60_000;

export type DictationError = "silent" | "blocked" | "unavailable";

interface Handlers {
  /** The words heard — recognition reports words only at the end, so this fires once. */
  onText: (text: string) => void;
  /** Recording is over and is being turned into text. */
  onProcessing: () => void;
  /** Download progress of the on-device model (~36 MB, once per device); absent afterwards. */
  onModelProgress?: ModelProgress;
  onEnd: (text: string) => void;
  onError: (message: string, kind: DictationError) => void;
}

export interface Dictation {
  stop: () => void;
  abort: () => void;
}

/** Starts listening, or returns null when this device can't capture microphone audio at all. */
export function dictate(handlers: Handlers): Dictation | null {
  if (!browserCanCapture()) return null;
  return record(handlers);
}

function record({ onText, onProcessing, onModelProgress, onEnd, onError }: Handlers): Dictation {
  const capture = new PcmCapture();
  capture.onEndpoint = () => stop();
  let stopped = false;
  let aborted = false;
  let finished = false;
  let processing = false;
  const request = new AbortController();
  const limit = setTimeout(() => stop(), MAX_RECORDING);

  const fail = (message: string, kind: DictationError) => {
    if (aborted || finished) return;
    finished = true;
    clearTimeout(limit);
    onError(message, kind);
    onEnd("");
  };

  const finish = async () => {
    if (processing || finished) return;
    processing = true;
    clearTimeout(limit);
    const pcm = await capture.stop().catch(() => null);
    if (aborted || finished) return;
    if (!pcm || !hasMinimumSpeech(pcm.length)) return fail(ERRORS["no-speech"]!, "silent");
    onProcessing();
    const complete = (text: string) => {
      finished = true;
      onText(text);
      onEnd(text);
    };
    // 1) On-device recognizer (privacy: the audio never leaves this device).
    try {
      const local = await transcribeLocally(pcm, onModelProgress);
      const text = local.text.trim();
      if (text) return complete(text);
      // An empty decode is not proof of silence — fall through to the server engine.
    } catch (error) {
      // Any failure (missing model, old browser, timeout): fall through to the server engine.
      console.warn("[dictation] on-device recognizer unavailable, falling back to the server engine:", error);
    }
    // 2) Server-side TinyASR sidecar, when one is deployed.
    try {
      const response = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": PCM_CONTENT_TYPE },
        body: pcm.buffer as ArrayBuffer,
        signal: request.signal,
      });
      if (response.status === 204) return fail("تبدیل صدا به متن روی سرور راه‌اندازی نشده است؛ پیامت را بنویس.", "blocked");
      if (response.status === 400) return fail("فرمت صدا نامعتبر بود.", "unavailable");
      if (!response.ok) throw new Error(`transcribe ${response.status}`);
      const { text } = (await response.json()) as { text: string };
      if (!text?.trim()) return fail(ERRORS["no-speech"]!, "silent");
      return complete(text.trim());
    } catch {
      fail("تبدیل صدا به متن ناموفق بود.", "unavailable");
    }
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(limit);
    void finish();
  };

  void capture
    .start()
    .then(() => {
      // Tapped "stop" while the permission prompt was open.
      if (stopped) void finish();
    })
    .catch((error: unknown) => {
      const name = (error as { name?: string })?.name;
      fail(name === "NotAllowedError" ? ERRORS["not-allowed"]! : ERRORS["audio-capture"]!, "blocked");
    });

  return {
    stop,
    abort: () => {
      aborted = true;
      request.abort();
      clearTimeout(limit);
      capture.abort();
      finished = true;
    },
  };
}
