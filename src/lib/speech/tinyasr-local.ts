/**
 * TinyASR inside the browser (WebAssembly): Persian speech-to-text on the user's device.
 *
 * The recognizer (~0.9 MB WASM, vendored in /vendor/tinyasr/) and the Persian model
 * (~36 MB, downloaded at build time into /models/, never committed) are served by this same
 * origin, fetched once, and cached in the Cache Storage API. Audio never leaves the device.
 *
 * Any failure here (missing model, no WASM, worker crash, timeout) throws; the caller
 * falls back to POST /api/transcribe (the server-side TinyASR sidecar, when deployed).
 */
import { wordsToText, type TinyasrWord } from "./tinyasr-text";

const MODEL_URL = "/models/fa.tzf.gz";
const VAD_URL = "/models/silero_vad.onnx.gz";
const WORKER_URL = "/vendor/tinyasr/worker.js";
/** Both engines reload from Cache Storage on every page load; keep one worker per tab. */
const CACHE_NAME = "tinyasr-models-v1";
const LOAD_TIMEOUT_MS = 120_000;
const RUN_TIMEOUT_MS = 180_000;

export interface LocalTranscription {
  text: string;
  /** Language tag reported by the engine (expect "fa"), or null. */
  lang: string | null;
  /** Recognition time per second of audio (RTF), or null. */
  rtf: number | null;
}

/** receivedBytes/totalBytes (totalBytes null when the server didn't say). Fires only on real downloads — never on cache hits. */
export type ModelProgress = (receivedBytes: number, totalBytes: number | null) => void;

export function browserCanRunLocalStt(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.isSecureContext ?? true) &&
    typeof Worker !== "undefined" &&
    typeof WebAssembly !== "undefined" &&
    typeof DecompressionStream !== "undefined" &&
    typeof caches !== "undefined"
  );
}

async function gunzipIfNeeded(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const magic = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (magic[0] !== 0x1f || magic[1] !== 0x8b) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

/** Cache-aware fetch with download progress. Falls back to a plain arrayBuffer on unsupported streams. */
async function cachedArrayBuffer(url: string, onProgress?: ModelProgress): Promise<ArrayBuffer> {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(url);
  if (cached) return cached.arrayBuffer();
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  if (!response.body) return response.arrayBuffer();
  const total = Number(response.headers.get("content-length")) || null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    onProgress?.(received, total);
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  // Keep a copy for the next tab/session; the Cache Storage quota is plenty for ~38 MB.
  await cache.put(url, new Response(bytes.slice().buffer)).catch(() => undefined);
  return bytes.buffer;
}

interface WorkerDone {
  type: "done";
  words: TinyasrWord[];
  lang: string | null;
  seconds: number;
  ms: number;
}
interface WorkerError {
  type: "error";
  text: string;
}
type WorkerMessage = WorkerDone | WorkerError | { type: "ready"; ms: number } | { type: "progress"; done: number };

let worker: Worker | null = null;
let loadSettle: { resolve: (w: Worker) => void; reject: (e: Error) => void } | null = null;
let runSettle: {
  resolve: (value: WorkerMessage) => void;
  reject: (reason: Error) => void;
} | null = null;
let loadPromise: Promise<Worker> | null = null;

/** Tears the worker down after any failure so the next attempt starts from a clean state. */
function resetWorker(): void {
  worker?.terminate();
  worker = null;
  loadPromise = null;
  loadSettle = null;
  runSettle = null;
}

function failAll(error: Error): void {
  const load = loadSettle;
  const run = runSettle;
  resetWorker();
  load?.reject(error);
  run?.reject(error);
}

function attachHandlers(w: Worker): void {
  w.onmessage = (event: MessageEvent<WorkerMessage>) => {
    const m = event.data;
    if (m.type === "ready") {
      const settle = loadSettle;
      loadSettle = null;
      settle?.resolve(w);
      return;
    }
    if (m.type === "done" || m.type === "error") {
      if (m.type === "done") {
        const settle = runSettle;
        runSettle = null;
        settle?.resolve(m);
        return;
      }
      failAll(new Error(m.text));
    }
  };
  w.onerror = (event) => {
    failAll(new Error(event.message || "the recognition worker crashed"));
  };
}

async function ensureWorker(onProgress?: ModelProgress): Promise<Worker> {
  if (worker) return worker;
  if (loadPromise) return loadPromise;
  const promise = new Promise<Worker>((resolve, reject) => {
    loadSettle = { resolve, reject };
  });
  loadPromise = promise;
  const timeout = setTimeout(() => {
    failAll(new Error("loading the Persian model took too long"));
  }, LOAD_TIMEOUT_MS);
  try {
    const [modelGz, vadGz] = await Promise.all([
      cachedArrayBuffer(MODEL_URL, onProgress),
      cachedArrayBuffer(VAD_URL), // the VAD is 1.9 MB; only the big model drives the download bar
    ]);
    const [model, vad] = await Promise.all([gunzipIfNeeded(modelGz), gunzipIfNeeded(vadGz)]);
    const w = new Worker(WORKER_URL);
    worker = w;
    attachHandlers(w);
    w.postMessage({ type: "load", model, vad }, [model, vad]);
  } catch (error) {
    clearTimeout(timeout);
    failAll(error instanceof Error ? error : new Error(String(error)));
  }
  // `promise` always exists (and gets a handler here), so no rejection can escape as unhandled.
  return promise.finally(() => clearTimeout(timeout));
}

/** Transcribes a complete 16 kHz mono recording on the device. Throws on any failure; callers fall back to the server. */
export async function transcribeLocally(pcm: Float32Array, onProgress?: ModelProgress): Promise<LocalTranscription> {
  if (!browserCanRunLocalStt()) throw new Error("this browser cannot run the on-device recognizer");
  const w = await ensureWorker(onProgress);
  const done = await new Promise<WorkerDone>((resolve, reject) => {
    const timeout = setTimeout(() => {
      failAll(new Error("the on-device recognizer timed out"));
    }, RUN_TIMEOUT_MS);
    runSettle = {
      resolve: (m) => {
        clearTimeout(timeout);
        resolve(m as WorkerDone);
      },
      reject: (e) => {
        clearTimeout(timeout);
        reject(e);
      },
    };
    const copy = pcm.slice(); // keep the caller's buffer usable
    w.postMessage({ type: "transcribe", pcm: copy, lang: "fa" }, [copy.buffer]);
  });
  const text = wordsToText(done.words).trim();
  const rtf = done.seconds > 0 ? done.ms / 1000 / done.seconds : null;
  return { text, lang: done.lang, rtf };
}
