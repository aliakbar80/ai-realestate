/*
 * TinyASR recognition worker (single-threaded, offline File API).
 *
 * Protocol with the main thread:
 *   → { type: "load", model: ArrayBuffer, vad: ArrayBuffer }      load fa.tzf + silero_vad.onnx
 *   → { type: "transcribe", pcm: Float32Array, lang: "fa" }        decode a complete 16 kHz mono recording
 *   → { type: "unload" }                                           free the loaded model
 *
 *   ← { type: "ready", ms }                                        wasm instantiated, model loaded
 *   ← { type: "progress", done: 0..1 }                             decode progress
 *   ← { type: "done", words, lang, rtf }                           words are raw TinyASR word objects
 *   ← { type: "error", text }
 *
 * The worker never imports or fetches anything by itself except the vendored
 * /vendor/tinyasr/tinyasr.wasm module (same origin, served as a static file).
 * Audio arrives via postMessage and never leaves the device.
 *
 * Layout mirrors the upstream demo (dkaraush/tinyasr web/index.html), reduced to
 * single-threaded full-file recognition: no SharedArrayBuffer, no COOP/COEP.
 */
"use strict";

const BEAM = 1; // greedy full-context pass (0 = the library's default beam 4; greedy is ~20% faster in wasm)
const CHUNK_SAMPLES = 80_000; // 5 s of audio per push, like upstream

let x = null; // wasm exports
let model = 0; // tinyasr_models pointer

const mem = () => new Uint8Array(x.memory.buffer);

function put(bytes) {
  const p = x.tinyasr_alloc(bytes.length);
  mem().set(bytes, p);
  return [p, bytes.length];
}
function free([p, n]) {
  x.tinyasr_dealloc(p, n);
}
function cstr(s) {
  return put(new TextEncoder().encode(s + "\0"));
}
function readStr(p) {
  if (!p) return null;
  const m = mem();
  let e = p;
  while (m[e]) e++;
  return new TextDecoder().decode(m.slice(p, e));
}
function allocZeroed(n) {
  const p = x.tinyasr_alloc(n);
  mem().fill(0, p, p + n);
  return p;
}
function withPcm(samples, f) {
  const p = x.tinyasr_alloc(samples.length * 4);
  new Float32Array(x.memory.buffer, p, samples.length).set(samples);
  try {
    return f(p);
  } finally {
    x.tinyasr_dealloc(p, samples.length * 4);
  }
}

function loadModel(modelBuf, vadBuf) {
  if (model) return; // already loaded
  const a = put(new Uint8Array(modelBuf));
  const v = put(new Uint8Array(vadBuf));
  const err = allocZeroed(256);
  const m = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 256);
  free(a);
  free(v);
  if (!m) {
    const e = readStr(err);
    x.tinyasr_dealloc(err, 256);
    throw new Error(e || "could not load the Persian model");
  }
  model = m;
}

async function instantiate() {
  if (x) return;
  if (typeof WebAssembly === "undefined") throw new Error("WebAssembly is not supported in this browser");
  const response = await fetch("/vendor/tinyasr/tinyasr.wasm");
  if (!response.ok) throw new Error(`tinyasr.wasm: ${response.status}`);
  const bytes = await response.arrayBuffer();
  const now = () => performance.now() / 1000;
  // The BufferSource overload resolves to { module, instance } — not to the exports.
  const { instance } = await WebAssembly.instantiate(bytes, { env: { now } });
  x = instance.exports;
}

function transcribe(pcm, lang) {
  if (!model) throw new Error("the model is not loaded yet");
  const started = performance.now();
  const totalSec = pcm.length / 16000;
  const l = cstr(lang || "fa");
  const err = allocZeroed(512);
  const f = x.tinyasr_file_new(model, l[0], BEAM, err, 512);
  free(l);
  if (!f) {
    const e = readStr(err);
    x.tinyasr_dealloc(err, 512);
    throw new Error(e || "could not start recognition");
  }
  x.tinyasr_dealloc(err, 512);
  const words = [];
  const drain = () => {
    for (let p; (p = x.tinyasr_file_next(f)); ) {
      const json = readStr(p);
      if (json) words.push(...JSON.parse(json));
    }
  };
  for (let off = 0; off < pcm.length; off += CHUNK_SAMPLES) {
    const chunk = pcm.subarray(off, Math.min(off + CHUNK_SAMPLES, pcm.length));
    withPcm(chunk, (p) => x.tinyasr_file_push(f, p, chunk.length));
    drain();
    postMessage({ type: "progress", done: Math.min(1, (off + CHUNK_SAMPLES) / pcm.length) });
  }
  x.tinyasr_file_finish(f);
  drain();
  const langPtr = x.tinyasr_file_lang(f);
  const langOut = langPtr ? readStr(langPtr) : null;
  x.tinyasr_file_free(f);
  postMessage({ type: "done", words, lang: langOut, rtf: totalSec > 0 ? performance.now() - started : 0, seconds: totalSec });
}

onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === "load") {
      const t = performance.now();
      await instantiate();
      loadModel(m.model, m.vad);
      postMessage({ type: "ready", ms: performance.now() - t });
    } else if (m.type === "transcribe") {
      transcribe(m.pcm, m.lang);
    } else if (m.type === "unload") {
      // No tinyasr_unload export in the File API path; dropping references is all we can do.
      model = 0;
      postMessage({ type: "unloaded" });
    }
  } catch (err) {
    postMessage({ type: "error", text: String((err && err.stack) || err) });
  }
};
