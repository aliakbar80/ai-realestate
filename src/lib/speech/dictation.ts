/**
 * Persian speech-to-text, browser first: by default the browser's own SpeechRecognition
 * engine (Chrome/Edge — fa-IR) hears the microphone (product decision, 2027-01-01).
 * When the browser doesn't provide that engine — or it errors out because the vendor's
 * speech service is unreachable — dictation falls back to the on-device TinyASR engine:
 * raw mono 16 kHz float32 PCM captured here and decoded on the same device by TinyASR
 * (Telegram's open-source recognizer, WebAssembly build — see docs/tinyasr-migration.md).
 * If TinyASR is unavailable or fails too, the recording falls back to the server-side
 * TinyASR engine (POST /api/transcribe). No external STT service, no key when the
 * sidecar is installed.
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

/** Minimal structural typings for the browser SpeechRecognition API (absent from lib.dom in some TS setups). */
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  readonly 0?: { transcript?: string } | undefined;
  readonly length: number;
}
interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onsoundstart?: (() => void) | null;
  onspeechstart?: (() => void) | null;
  onresult?: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror?: ((event: { error?: string }) => void) | null;
  onend?: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const speechRecognitionCtor = (): SpeechRecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** True when the browser ships a SpeechRecognition engine (Chrome/Edge family). */
export const browserSttSupported = (): boolean => speechRecognitionCtor() !== null;

/** Flipped for the rest of the page session when the browser engine errors out (e.g. no speech service
 *  reachable), so later taps go straight to the on-device engine instead of stalling on every mic tap. */
let browserSttBroken = false;

/** Service-side SpeechRecognition failures — the engine exists but cannot do Persian for this device. */
const SERVICE_ERRORS = new Set(["network", "service-not-allowed", "bad-grammar", "language-not-supported"]);

/** Starts listening, or returns null when this device can't capture microphone audio at all. */
export function dictate(handlers: Handlers): Dictation | null {
  // 1) The browser's own recognizer, when it provides one (product default).
  if (browserSttSupported() && !browserSttBroken) return listenWithBrowser(handlers);
  // 2) The on-device TinyASR engine (and the server sidecar behind it).
  if (!browserCanCapture()) return null;
  return record(handlers);
}

/**
 * Browser SpeechRecognition path (fa-IR). If the service fails before a single word was detected —
 * typically "network"/"service-not-allowed" on devices/regions where the vendor's speech service is
 * unreachable — the dictation transparently hands over to the on-device TinyASR path. If speech was
 * already heard, the audio is gone and cannot be re-decoded: the turn fails honestly, and later
 * dictations go straight to TinyASR (browserSttBroken).
 */
function listenWithBrowser(handlers: Handlers): Dictation {
  const Ctor = speechRecognitionCtor();
  // Narrow alias so a synchronous failure can fall back to the TinyASR path before anything started.
  const makeTiny = (): Dictation | null => (browserCanCapture() ? record(handlers) : null);
  if (!Ctor) {
    const tiny = makeTiny();
    if (tiny) return tiny;
    handlers.onError("این مرورگر تشخیص گفتار ندارد؛ پیامت را بنویس.", "unavailable");
    handlers.onEnd("");
    return { stop: () => {}, abort: () => {} };
  }
  const sr = new Ctor();
  sr.lang = "fa-IR";
  sr.interimResults = false;
  sr.continuous = false;
  sr.maxAlternatives = 1;
  let speechSeen = false;
  let finalText = "";
  let finished = false;
  /** When set, the browser engine gave up before speech and TinyASR took over for this turn. */
  let active: Dictation | null = null;

  sr.onsoundstart = () => {
    speechSeen = true;
  };
  sr.onspeechstart = () => {
    speechSeen = true;
  };
  sr.onresult = (event) => {
    speechSeen = true; // any result (even an isFinal=false one) proves audio flowed
    let text = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (!result?.isFinal) continue;
      const transcript = (result as { 0?: SpeechRecognitionAlternativeLike })[0]?.transcript;
      if (transcript) text += transcript;
    }
    const clean = text.trim();
    if (clean) finalText = finalText ? `${finalText} ${clean}` : clean;
  };
  const fail = (message: string, kind: DictationError) => {
    if (finished) return;
    finished = true;
    handlers.onError(message, kind);
    handlers.onEnd("");
  };
  sr.onerror = (event) => {
    if (finished || active) return; // handed over to TinyASR already — stay quiet
    const code = event?.error ?? "unknown";
    if (code === "aborted") {
      // Cancelled by us (page navigated away / stop): end silently.
      finished = true;
      handlers.onEnd("");
      return;
    }
    if (SERVICE_ERRORS.has(code)) {
      browserSttBroken = true; // don't stall every tap on a dead service
      if (!speechSeen) {
        // Nothing captured yet — hand over to TinyASR seamlessly for this very turn.
        console.warn("[dictation] browser speech service failed before speech; switching to the on-device recognizer:", code);
        active = record(handlers);
        return;
      }
      return fail("تبدیل صدا در مرورگر ممکن نشد؛ دفعهٔ بعد از موتور داخلی استفاده می‌شود.", "unavailable");
    }
    if (code === "not-allowed") return fail(ERRORS["not-allowed"]!, "blocked");
    if (code === "audio-capture") return fail(ERRORS["audio-capture"]!, "blocked");
    if (code === "no-speech") return fail(ERRORS["no-speech"]!, "silent");
    browserSttBroken = true;
    return fail("تبدیل صدا در مرورگر ناموفق بود؛ دفعهٔ بعد از موتور داخلی استفاده می‌شود.", "unavailable");
  };
  sr.onend = () => {
    if (finished || active) return;
    const text = finalText.trim();
    if (!text) return fail(ERRORS["no-speech"]!, "silent");
    finished = true;
    handlers.onProcessing();
    handlers.onText(text);
    handlers.onEnd(text);
  };
  // The facade delegates to the tiny path once it has taken over mid-turn (browser service failed early).
  const facade: Dictation = {
    stop: () => {
      if (active) return active.stop();
      try {
        sr.stop();
      } catch {
        // already stopped/errored
      }
    },
    abort: () => {
      if (active) return active.abort();
      finished = true;
      try {
        sr.abort();
      } catch {
        // already stopped/errored
      }
    },
  };
  try {
    sr.start();
  } catch (error) {
    console.warn("[dictation] browser speech service failed to start; switching to the on-device recognizer:", error);
    browserSttBroken = true;
    const tiny = makeTiny();
    if (tiny) {
      active = tiny;
      return facade;
    }
    handlers.onError("این مرورگر تشخیص گفتار ندارد؛ پیامت را بنویس.", "unavailable");
    handlers.onEnd("");
  }
  return facade;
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
