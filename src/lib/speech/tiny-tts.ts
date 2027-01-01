/**
 * tiny-ava v2 in the browser: Persian (and mixed Persian/English) text-to-speech on the user's device.
 *
 * Engine: tiny-ava v2 (ONNX Runtime Web, WebAssembly, single-threaded) inside a Web Worker at
 * /vendor/tiny-tts/worker.js. Models (~48 MB, fetched at build time into /models/tiny-tts/) are
 * downloaded only on the first read-aloud click, then held by Cache Storage — never re-downloaded,
 * never bundled into the server build, never leaving the device.
 *
 * Pipelining: speak() calls are chained through one synthesis gate, so multiple sentences are
 * synthesized in order inside the worker while earlier sentences are still playing. All scheduled
 * chunks share one 24 kHz AudioContext whose clock only moves forward, so sentences play back-to-back
 * with no gaps. The context is closed once the last pending sentence finishes or stops — no leaks.
 *
 * At most one reply is read at a time (callers create a new speaker per reply). Requesting the same
 * (text, voice, speed, pitch) twice concurrently returns the in-flight run instead of
 * re-generating.
 */

import { toSpeakableFa } from "./tiny-tts-text";

export type TinyTtsVoice = "parisa" | "mana";

export const TINY_TTS_VOICES: ReadonlyArray<{ id: TinyTtsVoice; label: string; hint: string }> = [
  { id: "parisa", label: "پریسا", hint: "زن · گرم" },
  { id: "mana", label: "مانا", hint: "زن · صدای واقعی استودیویی" },
];

export interface TinyTtsOptions {
  voice?: TinyTtsVoice;
  /** 0.7–1.4 (neural rate). Defaults to 1. */
  speed?: number;
  /** Semitones, −12…+12. Defaults to 0. */
  pitchShift?: number;
  /** Expressiveness, 0.7–1.4. Defaults to 1.05. */
  pitchRange?: number;
}

export interface TinyTtsStats {
  audioSec: number;
  totalSec: number;
  ttfbSec: number;
  g2pSec: number;
  ttsSec: number;
  sentences: number;
  voice: string;
}

export type TinyTtsResult =
  | { status: "done"; stats: TinyTtsStats | null }
  | { status: "stopped" };

export type TinyTtsStatus = "unsupported" | "idle" | "loading" | "ready" | "error";

export interface TinyTtsSnapshot {
  status: TinyTtsStatus;
  /** 0..1 while loading — weighted across the four assets (same weights as the upstream demo). */
  progress: number;
  /** Persian phase text from the worker while loading. */
  label: string | null;
  error: string | null;
  /** Whether the models are already stored in this browser's Cache Storage (null = not checked yet). */
  cached: boolean | null;
}

class TinyTtsError extends Error {
  readonly kind: "unsupported" | "load" | "speak" | "empty";
  constructor(kind: TinyTtsError["kind"], message: string) {
    super(message);
    this.name = "TinyTtsError";
    this.kind = kind;
  }
}
export { TinyTtsError };

const WORKER_URL = "/vendor/tiny-tts/worker.js";
const LOAD_TIMEOUT_MS = 180_000;
const SPEAK_WATCHDOG_MS = 150_000;
const SAMPLE_RATE = 24_000;

let snapshot: TinyTtsSnapshot = { status: "idle", progress: 0, label: null, error: null, cached: null };
const listeners = new Set<() => void>();
function setSnapshot(patch: Partial<TinyTtsSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  for (const listener of listeners) listener();
}
export function subscribeTinyTts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function getTinyTtsSnapshot(): TinyTtsSnapshot {
  return snapshot;
}

export function tinyTtsSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.isSecureContext ?? true) &&
    typeof Worker !== "undefined" &&
    typeof WebAssembly !== "undefined" &&
    typeof AudioContext !== "undefined" &&
    typeof caches !== "undefined"
  );
}

interface WorkerMessage {
  type: "status" | "ready" | "error" | "chunk" | "done" | "cache_status" | "cache_cleared";
  id?: number;
  text?: string;
  progress?: number | null;
  cached?: boolean;
  message?: string;
  audio?: Float32Array;
  sampleRate?: number;
  index?: number;
  total?: number;
  ttfbSec?: number;
  stats?: TinyTtsStats;
  phones?: string;
}

let worker: Worker | null = null;
let loadPromise: Promise<void> | null = null;
let nextId = 1;

interface PendingSpeak {
  resolve(result: TinyTtsResult): void;
  reject(error: Error): void;
  /** Resolves when the worker finishes synthesizing (before audio finishes playing) — the synthesis gate. */
  settle: Promise<void>;
  settleNow: () => void;
  sources: AudioBufferSourceNode[];
  sawChunk: boolean;
  watchdog: ReturnType<typeof setTimeout> | null;
  cancelled: boolean;
  stats: TinyTtsStats | null;
}
const pending = new Map<number, PendingSpeak>();
const inFlight = new Map<string, TinyTtsHandle>();
const idKeys = new Map<number, string>();

// One shared 24 kHz playback session for the whole reply: the clock only moves forward,
// which keeps sentences gapless even though synthesis is chained separately.
let sessionCtx: AudioContext | null = null;
let sessionNextStart = 0;

// Serializes synthesis inside the worker: one sentence is decoded at a time, in call order.
let synthChain: Promise<void> = Promise.resolve();

function ensureSessionCtx(): AudioContext {
  if (sessionCtx) return sessionCtx;
  const AudioCtor: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  sessionCtx = new AudioCtor({ sampleRate: SAMPLE_RATE });
  sessionNextStart = 0;
  return sessionCtx;
}

/** Closes the shared context once no sentence is pending anymore (called after stop/done/error). */
function maybeCloseSession() {
  if (pending.size > 0) return;
  const ctx = sessionCtx;
  sessionCtx = null;
  sessionNextStart = 0;
  if (ctx) void ctx.close().catch(() => {});
}

function stopEntrySources(entry: PendingSpeak) {
  for (const source of entry.sources) {
    try {
      source.onended = null;
      source.stop();
    } catch {
      /* already ended */
    }
  }
  entry.sources = [];
}

function failPending(id: number, error: Error) {
  const entry = pending.get(id);
  if (!entry) return;
  if (entry.watchdog) clearTimeout(entry.watchdog);
  stopEntrySources(entry);
  pending.delete(id);
  idKeys.delete(id);
  entry.settleNow();
  maybeCloseSession();
  entry.reject(error);
}

function keyOf(opts: { voice: string; speed: number; pitchShift: number; pitchRange: number }, speakable: string) {
  return [opts.voice, opts.speed.toFixed(2), opts.pitchShift, opts.pitchRange, speakable].join("|");
}

function workerOrNull(): Worker | null {
  if (worker) return worker;
  if (!tinyTtsSupported()) {
    setSnapshot({ status: "unsupported", error: "این مرورگر صدای داخل دستگاه را پشتیبانی نمی‌کند." });
    return null;
  }
  const instance = new Worker(WORKER_URL);
  instance.onmessage = (ev: MessageEvent<WorkerMessage>) => onWorkerMessage(ev.data);
  instance.onerror = () => {
    const error = new TinyTtsError("load", "موتور صدا در مرورگر خطا داد.");
    setSnapshot({ status: "error", error: error.message, label: null });
    resetWorker();
    settleLoadWaiters(error);
    for (const id of [...pending.keys()]) failPending(id, error);
  };
  worker = instance;
  return worker;
}

function resetWorker() {
  worker?.terminate();
  worker = null;
  loadPromise = null;
}

const loadWaiters = new Set<{ resolve: () => void; reject: (e: Error) => void }>();

function settleLoadWaiters(error?: Error) {
  const waiters = [...loadWaiters];
  loadWaiters.clear();
  for (const waiter of waiters) {
    try {
      if (error) waiter.reject(error);
      else waiter.resolve();
    } catch {
      /* already settled */
    }
  }
}

function onWorkerMessage(msg: WorkerMessage) {
  switch (msg.type) {
    case "status":
      setSnapshot({ status: "loading", progress: typeof msg.progress === "number" ? msg.progress : snapshot.progress, label: msg.text ?? null });
      return;
    case "ready":
      setSnapshot({ status: "ready", progress: 1, label: null, error: null });
      settleLoadWaiters();
      return;
    case "cache_status": {
      const cached = Boolean(msg.cached);
      setSnapshot({ cached });
      return;
    }
    case "cache_cleared":
      setSnapshot({ status: "idle", progress: 0, cached: false, label: null, error: null });
      return;
    case "chunk": {
      if (typeof msg.id !== "number" || !msg.audio) return;
      const entry = pending.get(msg.id);
      if (!entry || entry.cancelled) return;
      scheduleChunk(entry, msg.audio, msg.sampleRate ?? SAMPLE_RATE);
      entry.sawChunk = true;
      armWatchdog(msg.id, entry);
      return;
    }
    case "done": {
      if (typeof msg.id !== "number") return;
      const doneId = msg.id;
      const entry = pending.get(doneId);
      if (!entry) return;
      if (entry.watchdog) clearTimeout(entry.watchdog);
      const stats = msg.stats ?? null;
      entry.stats = stats;
      entry.settleNow();
      if (stats) console.info("[tiny-tts]", JSON.stringify(stats));
      if (entry.cancelled) {
        stopEntrySources(entry);
        pending.delete(doneId);
        idKeys.delete(doneId);
        inFlight.delete(keyOfEntry(doneId));
        maybeCloseSession();
        entry.resolve({ status: "stopped" });
        return;
      }
      // Let the last AudioBufferSource play out, then release the sentence.
      const remaining = entry.sources.length;
      const finish = () => {
        pending.delete(doneId);
        idKeys.delete(doneId);
        inFlight.delete(keyOfEntry(doneId));
        maybeCloseSession();
        entry.resolve({ status: "done", stats });
      };
      if (remaining === 0) finish();
      else {
        let left = remaining;
        for (const source of entry.sources) {
          source.onended = () => {
            left -= 1;
            if (left === 0) finish();
          };
        }
      }
      return;
    }
    case "error": {
      const message = mapWorkerError(msg.message);
      if (typeof msg.id === "number" && pending.has(msg.id)) {
        const failedId = msg.id;
        failPending(failedId, new TinyTtsError("speak", message));
        inFlight.delete(keyOfEntry(failedId));
        return;
      }
      // Load-time error (no speak id).
      const error = new TinyTtsError("load", message);
      setSnapshot({ status: "error", error: message, label: null });
      settleLoadWaiters(error);
      resetWorker();
      return;
    }
  }
}

function mapWorkerError(message: string | undefined): string {
  const raw = (message ?? "").trim();
  if (!raw) return "صدا ساخته نشد؛ یک بار دیگر تلاش کن.";
  if (/enter text/i.test(raw)) return "متنی برای خواندن نیست.";
  if (/nothing pronounceable/i.test(raw)) return "چیزی برای تلفظ پیدا نشد؛ متن دیگری بده.";
  if (/fetch|http|network/i.test(raw)) return "مدل صدا دانلود نشد؛ اتصال را بررسی کن و دوباره تلاش کن.";
  return raw.slice(0, 160);
}

function armWatchdog(id: number, entry: PendingSpeak) {
  if (entry.watchdog) clearTimeout(entry.watchdog);
  entry.watchdog = setTimeout(() => {
    if (pending.get(id) === entry) {
      worker?.postMessage({ type: "cancel", id });
      failPending(id, new TinyTtsError("speak", "ساخت صدا بیش از حد طول کشید و متوقف شد."));
      inFlight.delete(keyOfEntry(id));
    }
  }, SPEAK_WATCHDOG_MS);
}

function scheduleChunk(entry: PendingSpeak, samples: Float32Array, sampleRate: number) {
  const ctx = ensureSessionCtx();
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  const buffer = ctx.createBuffer(1, samples.length, sampleRate);
  buffer.getChannelData(0).set(samples);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  const startAt = Math.max(ctx.currentTime + 0.01, sessionNextStart);
  source.start(startAt);
  sessionNextStart = startAt + buffer.duration + 0.1;
  entry.sources.push(source);
}

// Track the speak key per id so de-dupe entries can be cleaned up when the run finishes.
const keyOfEntry = (id: number) => idKeys.get(id) ?? "";

/** Whether the models are already in Cache Storage (does not start a download). */
export function checkTinyTtsCache(): void {
  const instance = workerOrNull();
  instance?.postMessage({ type: "check_cache" });
}

/** Removes the cached model files from this browser (frees ~48 MB). */
export function clearTinyTtsCache(): void {
  const instance = workerOrNull();
  instance?.postMessage({ type: "clear_cache" });
}

/** Loads the worker + models once per session. Rejects with TinyTtsError("load") on failure. */
export function ensureTinyTtsReady(): Promise<void> {
  if (snapshot.status === "ready") return Promise.resolve();
  if (loadPromise) return loadPromise;
  const instance = workerOrNull();
  if (!instance) return Promise.reject(new TinyTtsError("unsupported", "این مرورگر صدای داخل دستگاه را پشتیبانی نمی‌کند."));
  setSnapshot({ status: "loading", progress: 0, label: "در حال آماده‌سازی…", error: null });
  loadPromise = new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      const error = new TinyTtsError("load", "آماده‌سازی صدا بیش از حد طول کشید؛ دوباره تلاش کن.");
      settleLoadWaiters(error);
      resetWorker();
      setSnapshot({ status: "error", error: error.message, label: null });
    }, LOAD_TIMEOUT_MS);
    loadWaiters.add({
      resolve: () => {
        clearTimeout(timeout);
        resolve();
      },
      reject: (error) => {
        clearTimeout(timeout);
        reject(error);
      },
    });
    instance.postMessage({ type: "load" });
  }).finally(() => {
    loadPromise = null;
  });
  return loadPromise;
}

export interface TinyTtsHandle {
  /** Cancels synthesis of any not-yet-generated chunks and stops all scheduled audio of this sentence. */
  stop(): void;
  /** Suspends the shared playback audio context (sound freezes mid-sentence). */
  pause(): Promise<void>;
  /** Resumes a suspended playback audio context. */
  resume(): Promise<void>;
  done(): Promise<TinyTtsResult>;
}

/**
 * Speaks `text` aloud. Reuses the in-flight run for the same text+voice+settings;
 * sentences are synthesized in call order and scheduled back-to-back on one shared clock.
 */
export async function speakTinyTts(rawText: string, options: TinyTtsOptions = {}): Promise<TinyTtsHandle> {
  const text = (rawText ?? "").replace(/\s+/g, " ").trim();
  if (!text) throw new TinyTtsError("empty", "متنی برای خواندن نیست.");
  const speakable = toSpeakableFa(text);
  const opts = {
    voice: options.voice ?? "parisa",
    speed: clamp(options.speed ?? 1, 0.7, 1.4),
    pitchShift: clamp(options.pitchShift ?? 0, -12, 12),
    pitchRange: clamp(options.pitchRange ?? 1.05, 0.7, 1.4),
  };
  const key = keyOf(opts, speakable);
  const existing = inFlight.get(key);
  if (existing) return existing;

  // The models load lazily on the first ever call; later calls reuse the ready session.
  await ensureTinyTtsReady();
  const instance = workerOrNull();
  if (!instance) throw new TinyTtsError("unsupported", "این مرورگر صدای داخل دستگاه را پشتیبانی نمی‌کند.");

  const id = nextId++;
  let settleNow!: () => void;
  const settle = new Promise<void>((resolve) => {
    settleNow = resolve;
  });
  const entry: PendingSpeak = {
    resolve: () => {},
    reject: () => {},
    settle,
    settleNow: () => settleNow(),
    sources: [],
    sawChunk: false,
    watchdog: null,
    cancelled: false,
    stats: null,
  };

  const donePromise = new Promise<TinyTtsResult>((resolve, reject) => {
    entry.resolve = resolve;
    entry.reject = reject;
  });

  pending.set(id, entry);
  idKeys.set(id, key);

  // Queue the synthesis behind the previous sentence(s); playback scheduling is separate,
  // so the next sentence decodes while the current one is still sounding.
  synthChain = synthChain.then(async () => {
    if (entry.cancelled || pending.get(id) !== entry) return;
    entry.watchdog = setTimeout(() => armWatchdog(id, entry), SPEAK_WATCHDOG_MS);
    instance.postMessage({ type: "speak", id, text: speakable, voice: opts.voice, speed: opts.speed, pitchShift: opts.pitchShift, pitchRange: opts.pitchRange });
    await entry.settle;
  });

  const handle: TinyTtsHandle = {
    stop() {
      const target = pending.get(id);
      if (!target || target.cancelled) return;
      target.cancelled = true;
      if (target.watchdog) clearTimeout(target.watchdog);
      worker?.postMessage({ type: "cancel", id });
      stopEntrySources(target);
      pending.delete(id);
      idKeys.delete(id);
      target.settleNow();
      inFlight.delete(key);
      maybeCloseSession();
      target.resolve({ status: "stopped" });
    },
    async pause() {
      if (sessionCtx && sessionCtx.state === "running") await sessionCtx.suspend();
    },
    async resume() {
      if (sessionCtx && sessionCtx.state === "suspended") await sessionCtx.resume();
    },
    done() {
      return donePromise;
    },
  };
  inFlight.set(key, handle);
  return handle;
}

/** Stops ALL pending/active tiny-ava playback (used by the global stop). */
export function stopTinyTts(): void {
  for (const id of [...pending.keys()]) {
    const entry = pending.get(id);
    if (!entry || entry.cancelled) continue;
    entry.cancelled = true;
    if (entry.watchdog) clearTimeout(entry.watchdog);
    worker?.postMessage({ type: "cancel", id });
    stopEntrySources(entry);
    pending.delete(id);
    idKeys.delete(id);
    entry.settleNow();
    entry.resolve({ status: "stopped" });
  }
  inFlight.clear();
  maybeCloseSession();
}

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}
