/**
 * Persian speech-to-text. Chrome and Edge recognise Persian themselves (free). Safari and
 * iPhone have no Persian recognition, and Firefox's needs a large download with no promised
 * Persian quality, so those record the sound and our server writes it down.
 */
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

const ERRORS: Record<string, string> = {
  "not-allowed": "اجازه استفاده از میکروفون داده نشد.",
  "audio-capture": "میکروفونی پیدا نشد.",
  "no-speech": "صدایی نشنیدم؛ دوباره امتحان کن.",
};
/** The browser's recognition can't work here: record instead from now on. */
const UNUSABLE = ["network", "service-not-allowed", "language-not-supported"];
const MAX_RECORDING = 60_000;

let nativeBroken = false;

/**
 * - `silent`: nothing was said before the stop (browsers end on silence); just listen again.
 * - `blocked`: no microphone or no permission; asking again will not help.
 * - `unavailable`: the recogniser or the server failed; worth one more try, and worth telling.
 */
export type DictationError = "silent" | "blocked" | "unavailable";

interface Handlers {
  /** The words heard so far (only the browser's own recognition reports them live). */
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

/** Starts listening, or returns null when the browser can't. */
export function dictate(handlers: Handlers): Dictation | null {
  const source = window as RecognitionWindow;
  const Engine = source.SpeechRecognition ?? source.webkitSpeechRecognition;
  const chromium = navigator.vendor === "Google Inc.";
  if (Engine && chromium && !nativeBroken) {
    const native = recognise(new Engine(), handlers);
    if (native) return native;
  }
  return record(handlers);
}

function recognise(recognition: Recognition, { onText, onEnd, onError }: Handlers): Dictation | null {
  recognition.lang = "fa-IR";
  recognition.interimResults = true;
  let text = "";
  let failed = false;
  recognition.onresult = ({ results }) => {
    text = Array.from(results, (result) => result[0]?.transcript ?? "").join("").trim();
    onText(text);
  };
  recognition.onerror = ({ error }) => {
    failed = true;
    if (error === "aborted") return;
    if (error === "no-speech") return onError(ERRORS["no-speech"]!, "silent");
    if (error === "not-allowed" || error === "audio-capture") return onError(ERRORS[error]!, "blocked");
    if (UNUSABLE.includes(error)) {
      nativeBroken = true;
      onError("تشخیص گفتار مرورگر در دسترس نیست؛ از این به بعد صدایت ضبط و متن می‌شود.", "unavailable");
    } else onError("تشخیص گفتار ناموفق بود.", "unavailable");
  };
  recognition.onend = () => onEnd(failed ? "" : text);
  try {
    recognition.start();
  } catch {
    return null;
  }
  return { stop: () => recognition.stop(), abort: () => ((failed = true), recognition.abort()) };
}

function record({ onProcessing, onEnd, onError }: Handlers): Dictation | null {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return null;
  let recorder: MediaRecorder | null = null;
  let stopped = false;
  let aborted = false;
  const request = new AbortController();
  const fail = (message: string, kind: DictationError) => {
    if (aborted) return;
    onError(message, kind);
    onEnd("");
  };

  const stop = () => {
    stopped = true;
    if (recorder?.state === "recording") recorder.stop();
  };

  const start = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      return fail((error as Error).name === "NotAllowedError" ? ERRORS["not-allowed"]! : ERRORS["audio-capture"]!, "blocked");
    }
    const release = () => stream.getTracks().forEach((track) => track.stop());
    // Tapped again (or left) while the permission prompt was open.
    if (stopped) return (release(), aborted ? undefined : onEnd(""));
    const chunks: Blob[] = [];
    recorder = new MediaRecorder(stream);
    const limit = setTimeout(stop, MAX_RECORDING);
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.onstop = async () => {
      clearTimeout(limit);
      release();
      if (aborted) return;
      onProcessing();
      try {
        const body = new Blob(chunks, { type: recorder!.mimeType });
        const response = await fetch("/api/transcribe", { method: "POST", headers: { "Content-Type": body.type }, body, signal: request.signal });
        if (response.status === 204) return fail("تبدیل صدا به متن روی سرور راه‌اندازی نشده است؛ پیامت را بنویس.", "blocked");
        if (!response.ok) throw new Error(`transcribe ${response.status}`);
        const { text } = (await response.json()) as { text: string };
        if (!text) return fail(ERRORS["no-speech"]!, "silent");
        onEnd(text);
      } catch {
        fail("تبدیل صدا به متن ناموفق بود.", "unavailable");
      }
    };
    recorder.start();
  };
  void start().catch(() => fail("ضبط صدا ممکن نشد.", "blocked"));

  return {
    stop,
    abort: () => {
      aborted = true;
      request.abort();
      stop();
    },
  };
}
