/**
 * Makes the on-device (browser/WASM) TinyASR assets ready at build time.
 *   npm run build  →  prebuild
 *
 * 1. Verifies the vendored WASM recognizer (public/vendor/tinyasr/tinyasr.wasm, committed, Apache-2.0).
 * 2. Ensures the Persian model + Silero VAD exist in public/models/ (~38 MB, NOT committed, gitignored).
 *    Download order: Hugging Face (TelegramMessenger/TinyASR, the official channel) → raw.githubusercontent.com
 *    at the pinned commit. Every file is SHA-256 checked against the pin below.
 *
 * Env:
 *   TINYASR_MODEL_SKIP=1   skip the model download entirely (the app then falls back to POST /api/transcribe)
 *   On CI and Vercel (CI / VERCEL env) a failed download FAILS the build — shipping a voice-less build
 *   silently is worse than a red deploy. Locally it only warns.
 */
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODEL_DIR = join(ROOT, "public", "models");
/** dkaraush/tinyasr @ 82df8aaa266baacd80f54f80459028dd24e55b31 — the commit everything was verified against. */
const PIN = "82df8aaa266baacd80f54f80459028dd24e55b31";

const FILES = [
  { name: "fa.tzf.gz", sha256: "aaec798b1752cac92070a21f76ade1eb5773d118990345006f92891978a81514", mb: 35.8 },
  { name: "silero_vad.onnx.gz", sha256: "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13", mb: 1.9 },
];
const BAKED = [{ rel: "public/vendor/tinyasr/tinyasr.wasm", sha256: "feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7" }];

const sources = (name) => [
  `https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/${name}`,
  `https://raw.githubusercontent.com/dkaraush/tinyasr/${PIN}/models/${name}`,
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
  for (const url of sources(file.name)) {
    if (await fetchToFile(url, dest, file.sha256)) {
      console.log(`  ✓ ${file.name} (sha256 ok)`);
      return true;
    }
  }
  return false;
}

let vendorOk = true;
let failed = false;

// 1) vendored recognizer — committed to the repo, so a mismatch means a broken checkout: always fatal.
for (const item of BAKED) {
  const path = join(ROOT, item.rel);
  if (!existsSync(path) || (await sha256File(path)) !== item.sha256) {
    console.error(`✗ ${item.rel} is missing or corrupt; restore it from dkaraush/tinyasr @ ${PIN}`);
    vendorOk = false;
  } else {
    console.log(`  ✓ ${item.rel} (sha256 ok, vendored)`);
  }
}
if (!vendorOk) process.exit(1);

// 2) models — build-time download, never committed.
if (process.env.TINYASR_MODEL_SKIP === "1") {
  console.log("TINYASR_MODEL_SKIP=1: skipping the model download (on-device STT will fall back to the server).");
} else {
  mkdirSync(MODEL_DIR, { recursive: true });
  for (const file of FILES) {
    if (!(await ensureFile(file))) failed = true;
  }
}

if (failed) {
  const strict = process.env.VERCEL === "1" || process.env.CI === "true";
  const message =
    "TinyASR browser assets are not ready. On-device Persian speech-to-text will not work; the app will fall back to the server engine.";
  if (strict) {
    console.error(`✗ ${message}`);
    process.exit(1);
  }
  console.warn(`⚠ ${message}`);
} else {
  console.log("TinyASR browser assets ready.");
}
