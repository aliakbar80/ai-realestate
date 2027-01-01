/**
 * Persian speech-to-text, fully server-side: the microphone is captured as raw mono
 * 16 kHz float32 PCM in the browser and written down by the TinyASR engine on our server
 * (Telegram's open-source recognizer, models on-device there). No Chrome/Edge recognition,
 * no external STT service, no key when the sidecar is installed.
 */
import { PcmCapture, browserCanCapture, hasMinimumSpeech } from "./pcm-capture";
import { PCM_CONTENT_TYPE } from "./pcm";

const ERRORS: Record<string, string> = {
  "not-allowed": "اجازه استفاده از میکروفون داده نشد.",
  "audio-capture": "میکروفونی پیدا نشد.",
  "no-speech": "صدایی نشنیدم؛ دوباره امتحان کن.",
};
const MAX_RECORDING = 60_000;

export type DictationError = "silent" | "blocked" | "unavailable";

interface Handlers {
  /** The words heard so far — server-side recognition reports words only at the end, so this fires once. */
  onText: (text: string) => void;
  /** Recording is over and is being turned into text. */
  onProcessing: () => void;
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

function record({ onText, onProcessing, onEnd, onError }: Handlers): Dictation {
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
      finished = true;
      onText(text.trim());
      onEnd(text.trim());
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
