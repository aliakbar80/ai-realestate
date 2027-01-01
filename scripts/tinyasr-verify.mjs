/**
 * Persian verification harness for the TinyASR engine — proof that the model we ship actually
 * transcribes real Persian speech, run against the OFFICIAL upstream artifacts.
 *
 * Drives the official WebAssembly build (dkaraush/tinyasr, web/tinyasr.wasm, API v10) with the
 * official Persian model (models/fa.tzf.gz) and Silero VAD (models/silero_vad.onnx.gz), both from the
 * same pinned upstream ref (see TINYASR_ENGINE_REF in scripts/tinyasr-install.sh). No npm dependencies.
 *
 * How to obtain the artifacts (any mirror of the upstream repo works, e.g. via the GitHub CLI):
 *   gh api repos/dkaraush/tinyasr/contents/web/tinyasr.wasm -H 'Accept: application/vnd.github.raw' > tinyasr.wasm
 *   gh api repos/dkaraush/tinyasr/contents/models/fa.tzf.gz -H 'Accept: application/vnd.github.raw' | gunzip > fa.tzf
 *   gh api repos/dkaraush/tinyasr/contents/models/silero_vad.onnx.gz -H 'Accept: application/vnd.github.raw' | gunzip > silero_vad.onnx
 *
 * SHA-256 observed at the pinned ref (82df8aa, "main" @ 2027-01-01, API v10):
 *   fa.tzf            a80a02ad9ebf8d07b44ab748f7117a76406dab060b4db24d919095e4aab18d8e
 *   silero_vad.onnx   f6f4407b41e05e277e7f5cfd9b9ae957b1dfe763c6076a934734c0b448e09b31
 *   tinyasr.wasm      feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7
 *
 * Usage: node scripts/tinyasr-verify.mjs fa.tzf silero_vad.onnx sample.wav
 * The sample must be mono 16 kHz 16-bit WAV (e.g. a real Persian utterance). Exit 0 = engine loaded
 * and produced a transcript (an empty one for silence); exit 1 = hard failure.
 */
import { readFileSync } from "node:fs";

const [modelPath, vadPath, wavPath] = process.argv.slice(2);
if (!modelPath || !vadPath || !wavPath) {
  console.error("usage: node verify.mjs MODEL.tzf VAD.onnx SAMPLE.wav");
  process.exit(2);
}
const modelBytes = readFileSync(modelPath);
const vadBytes = readFileSync(vadPath);
const wavBytes = readFileSync(wavPath);

const wasmPath = process.argv[5] ?? new URL("./tinyasr.wasm", import.meta.url).pathname;
const wasm = readFileSync(wasmPath);
const { instance } = await WebAssembly.instantiate(wasm, { env: { now: () => Date.now() / 1000 } });
const ex = instance.exports;

const bytes = () => new Uint8Array(ex.memory.buffer);
const writeCString = (text) => {
  const buf = Buffer.from(text, "utf8");
  const ptr = ex.tinyasr_alloc(buf.length + 1);
  bytes().set(buf, ptr);
  bytes()[ptr + buf.length] = 0;
  return ptr;
};
const readCString = (ptr) => {
  if (!ptr) return null;
  const u8 = bytes();
  let end = ptr;
  while (u8[end] !== 0) end += 1;
  return Buffer.from(u8.slice(ptr, end)).toString("utf8");
};

function pcmFromWav(buf) {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") throw new Error("not a RIFF/WAVE file");
  let offset = 12;
  let fmt = null;
  let dataOff = -1;
  let dataLen = 0;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = view.getUint32(offset + 4, true);
    if (id === "fmt ") {
      fmt = { audioFormat: view.getUint16(offset + 8, true), channels: view.getUint16(offset + 10, true), sampleRate: view.getUint32(offset + 12, true), bits: view.getUint16(offset + 22, true) };
    } else if (id === "data") {
      dataOff = offset + 8;
      dataLen = size;
      break;
    }
    offset += 8 + size + (size % 2);
  }
  if (!fmt || dataOff < 0) throw new Error("fmt/data chunk missing");
  if (fmt.sampleRate !== 16_000 || fmt.channels !== 1 || fmt.bits !== 16) throw new Error(`unsupported: ${fmt.sampleRate} Hz, ${fmt.channels} ch, ${fmt.bits} bit — need 16 kHz mono 16-bit`);
  const samples = new Float32Array(dataLen >> 1);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.max(-1, Math.min(1, view.getInt16(dataOff + i * 2, true) / 32768));
  return samples;
}

const errPtr = ex.tinyasr_alloc(512);
const asrPtr = ex.tinyasr_alloc(modelBytes.length);
bytes().set(modelBytes, asrPtr);
const vadPtr = ex.tinyasr_alloc(vadBytes.length);
bytes().set(vadBytes, vadPtr);

console.log(`tinyasr_version() = ${ex.tinyasr_version()}`);
const started = Date.now();
const models = ex.tinyasr_load(asrPtr, modelBytes.length, vadPtr, vadBytes.length, errPtr, 512);
if (!models) {
  console.error("tinyasr_load failed:", readCString(errPtr));
  process.exit(1);
}
console.log(`model loaded in ${Date.now() - started} ms; languages: ${ex.tinyasr_lang_count(models)} (${Array.from({ length: ex.tinyasr_lang_count(models) }, (_, i) => readCString(ex.tinyasr_lang(models, i))).join(", ")}), chunk_ms=${ex.tinyasr_chunk_ms(models)}`);

const pcm = pcmFromWav(wavBytes);
console.log(`audio: ${(pcm.length / 16_000).toFixed(2)} s of mono 16 kHz float32`);

const langPtr = writeCString("fa");
new Uint8Array(ex.memory.buffer)[errPtr] = 0;
const file = ex.tinyasr_file_new(models, langPtr, 0, errPtr, 512);
if (!file) {
  console.error("tinyasr_file_new failed:", readCString(errPtr));
  process.exit(1);
}

const pcmPtr = ex.tinyasr_alloc(pcm.length * 4);
new Float32Array(ex.memory.buffer, pcmPtr, pcm.length).set(pcm);
const decodeStart = Date.now();
const STEP = 16_000;
for (let off = 0; off < pcm.length; off += STEP) {
  const n = Math.min(STEP, pcm.length - off);
  ex.tinyasr_file_push(file, pcmPtr + off * 4, n);
  for (;;) {
    const next = ex.tinyasr_file_next(file);
    if (!next) break;
    console.log("piece:", readCString(next));
  }
}
ex.tinyasr_file_finish(file);
let joined = "";
for (;;) {
  const next = ex.tinyasr_file_next(file);
  if (!next) break;
  console.log("final piece:", readCString(next));
  for (const word of JSON.parse(readCString(next))) {
    const text = String(word.text ?? "");
    joined += (word.join || joined === "" || text === "\n" || joined.endsWith("\n") ? "" : " ") + text;
  }
}
ex.tinyasr_file_free(file);
const seconds = pcm.length / 16_000;
console.log(`DECODE TIME: ${((Date.now() - decodeStart) / 1000).toFixed(2)} s (RTF ${(((Date.now() - decodeStart) / 1000) / seconds).toFixed(2)})`);
console.log("TRANSCRIPT:", JSON.stringify(joined.trim()));
process.exit(0);
