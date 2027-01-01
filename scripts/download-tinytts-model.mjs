/**
 * Makes the on-device (browser/WASM) tiny-ava Persian TTS assets ready at build time.
 *   npm run build  →  prebuild (after the TinyASR one)
 *
 * 1. Verifies the vendored runtime (public/vendor/tiny-tts/worker.js + ONNX Runtime Web WASM
 *    + LICENSE/NOTICE, committed, Apache-2.0 / MIT / CC-BY-4.0 attribution).
 * 2. Ensures the tiny-ava v2 models exist in public/models/tiny-tts/ (~48 MB, NOT committed,
 *    gitignored). Every file is SHA-256 checked against the pin below before it is used.
 *
 * Env:
 *   TINYTTS_MODEL_SKIP=1   skip the model download entirely (the app then falls back to the
 *                          device's own voice / POST /api/speech)
 *   On CI and Vercel (CI / VERCEL env) a failed download FAILS the build — shipping a voice-less
 *   build silently is worse than a red deploy. Locally it only warns.
 */
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODEL_DIR = join(ROOT, "public", "models", "tiny-tts");
/** mallahyari/tiny-ava @ 188fd27c7df8a3672f06ccc172885916256b87e6 — the commit the integration was verified against. */
const PIN = "188fd27c7df8a3672f06ccc172885916256b87e6";

const FILES = [
  { name: "g2p_encoder.onnx", path: "demo/assets/g2p/g2p_encoder.onnx", sha256: "aa22db88525e657f1c1d44ba55ebb1e7e08d8693dcc6a5a22a5c053b518a600f", mb: 3.3 },
  { name: "g2p_decoder.onnx", path: "demo/assets/g2p/g2p_decoder.onnx", sha256: "8d6635098a78d9c3c6af4fb0d01f7b6a5f3d4396fc10b0e61959b384c237a4bc", mb: 5.1 },
  { name: "lexicon_en.tsv", path: "demo/assets/lexicon_en.tsv", sha256: "3fc930345c6b3cabc533981c4b212fa309eec83913fcdbd42919338270d64b06", mb: 3.3 },
  { name: "tiny-ava-v2.onnx", path: "demo/assets/tiny-ava-v2.onnx", sha256: "ee49d4f51882cd7acbcd28ce7ace570e47897018d03db410b6b883bcc818bed2", mb: 34.4 },
];
const BAKED = [
  { rel: "public/vendor/tiny-tts/worker.js", sha256: null }, // adapted file — presence and sanity only
  { rel: "public/vendor/tiny-tts/ort.wasm.min.js", sha256: "e66568724f8848e57cc2a56e4bea3a5b86ce3ff81b2da11eac8ed7ab02b27bd4" },
  { rel: "public/vendor/tiny-tts/ort-wasm-simd-threaded.wasm", sha256: "207d02be4591c156b0a98f024f3d58005b5b04c92274d759fb390338c63559ea" },
  { rel: "public/vendor/tiny-tts/ort-wasm-simd-threaded.mjs", sha256: "745eb7c0ce6f18a6aa521971b2877babc7ffb27eecb58ab3bc6e5ef4692672e8" },
];

const sources = (file) => [
  `https://raw.githubusercontent.com/mallahyari/tiny-ava/${PIN}/${file.path}`,
  `https://huggingface.co/mehdi-hf/tiny-ava/resolve/main/${file.path}`,
];

const sha256File = (path) =>
  new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    createReadStream(path)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolve(hash.digest("hex")));
  });

/** Streams to <dest>.tmp while hashing; swaps into place only on SHA-256 match. Returns true on success. */
async function fetchToFile(url, dest, expectedSha256) {
  const tmp = `${dest}.tmp`;
  try {
    const response = await fetch(url, { redirect: "follow" });
    if (!response.ok || !response.body) throw new Error(`${response.status} ${response.statusText}`);
    const hash = createHash("sha256");
    const out = createWriteStream(tmp);
    for await (const chunk of response.body) {
      hash.update(chunk);
      if (!out.write(chunk)) await new Promise((r) => out.once("drain", r));
    }
    await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
    const got = hash.digest("hex");
    if (got !== expectedSha256) throw new Error(`sha256 mismatch (got ${got.slice(0, 12)}…)`);
    renameSync(tmp, dest);
    return true;
  } catch (error) {
    rmSync(tmp, { force: true });
    console.warn(`  ↳ ${url}\n    failed: ${error.message}`);
    return false;
  }
}

async function ensureFile(file) {
  const dest = join(MODEL_DIR, file.name);
  if (existsSync(dest) && (await sha256File(dest)) === file.sha256) {
    console.log(`  ✓ ${file.name} (cached, ${file.mb} MB)`);
    return true;
  }
  rmSync(dest, { force: true });
  console.log(`  ↓ ${file.name} (${file.mb} MB)`);
  for (const url of sources(file)) {
    if (await fetchToFile(url, dest, file.sha256)) {
      console.log(`  ✓ ${file.name} (sha256 ok)`);
      return true;
    }
  }
  return false;
}

let bakedOk = true;
let failed = false;

// 1) vendored runtime — committed to the repo, so a mismatch means a broken checkout: always fatal.
for (const item of BAKED) {
  const path = join(ROOT, item.rel);
  if (!existsSync(path)) {
    console.error(`✗ ${item.rel} is missing; restore it from mallahyari/tiny-ava @ ${PIN}`);
    bakedOk = false;
    continue;
  }
  if (item.sha256 && (await sha256File(path)) !== item.sha256) {
    console.error(`✗ ${item.rel} is corrupt; restore it from mallahyari/tiny-ava @ ${PIN}`);
    bakedOk = false;
    continue;
  }
  console.log(`  ✓ ${item.rel} (vendored)`);
}
if (!bakedOk) process.exit(1);

// 2) models — build-time download, never committed.
if (process.env.TINYTTS_MODEL_SKIP === "1") {
  console.log("TINYTTS_MODEL_SKIP=1: skipping the model download (read-aloud will use the device/server voices).");
} else {
  mkdirSync(MODEL_DIR, { recursive: true });
  for (const file of FILES) {
    if (!(await ensureFile(file))) failed = true;
  }
}

if (failed) {
  const strict = process.env.VERCEL === "1" || process.env.CI === "true";
  const message =
    "tiny-ava browser assets are not ready. On-device Persian text-to-speech will not work; the app will fall back to the device/server voices.";
  if (strict) {
    console.error(`✗ ${message}`);
    process.exit(1);
  }
  console.warn(`⚠ ${message}`);
} else {
  console.log("tiny-ava browser assets ready.");
}
