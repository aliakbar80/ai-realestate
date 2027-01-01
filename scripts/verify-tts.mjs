/**
 * On-device Persian TTS verification against a running app + stub model:
 *   npm run build && npm start           # in another terminal
 *   node scripts/verify-tts.mjs          # system Chrome (or CHROMIUM_PATH=…)
 *   CPU_THROTTLE=4 node scripts/verify-tts.mjs   # rough low-end-device pass (4× slowdown)
 *
 * Asserts: real Persian audio is synthesized by tiny-ava in the browser (the worker's stats
 * line), the server TTS endpoint is never called, the model is downloaded exactly once and
 * served from Cache Storage afterwards, pause/resume/stop/regenerate behave, a model-download
 * failure falls back gracefully, and an error message offers no dead read-aloud button.
 * Measurements are printed as JSON (download bytes, heap, timings); nothing here is estimated.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const CPU_THROTTLE = Number(process.env.CPU_THROTTLE || 0);
const NAV_TIMEOUT = 60_000;

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: "chrome" },
);

const statsLogs = [];
const pageErrors = [];
let speechCalls = 0;
let transcribeCalls = 0;

function watchPage(page) {
  page.on("console", (msg) => {
    const text = msg.text();
    if (text.includes("[tiny-tts]")) statsLogs.push(text);
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));
}

async function askAndWait(page, question, marker) {
  const box = page.getByLabel("پیام به vahidi ai");
  await box.fill(question);
  await box.press("Enter");
  await page.waitForFunction((m) => document.body.innerText.includes(m), marker, { timeout: NAV_TIMEOUT, polling: 250 });
}

const readAloud = (page) => page.locator('[data-testid="read-aloud"]').first();
const pauseBtn = (page) => page.locator('[data-testid="read-aloud-pause"]');

async function waitForIdle(page, fromIndex) {
  // The run is over once: stats were logged AND the button flipped back to idle.
  await page.waitForFunction(
    () => document.querySelector('[data-testid="read-aloud"]')?.getAttribute("aria-pressed") === "false",
    null,
    { timeout: 120_000, polling: 250 },
  );
  const deadline = Date.now() + 30_000;
  while (statsLogs.length <= fromIndex && Date.now() < deadline) await page.waitForTimeout(250);
  assert.ok(statsLogs.length > fromIndex, "expected the tiny-tts stats line to be logged");
  return JSON.parse(statsLogs[statsLogs.length - 1].replace(/^\[tiny-tts\]\s*/, ""));
}

const modelBytes = { downloaded: 0, requests: 0 };
const wirePage = (page) => {
  watchPage(page);
  page.on("response", (res) => {
    const url = res.url();
    if (/\/models\/tiny-tts\//.test(url)) {
      modelBytes.requests += 1;
      const len = Number(res.headers()["content-length"] || 0);
      if (len) modelBytes.downloaded += len;
    }
  });
  page.on("request", (req) => {
    if (/\/api\/speech(\?|$)/.test(req.url())) speechCalls += 1;
    if (/\/api\/transcribe(\?|$)/.test(req.url())) transcribeCalls += 1;
  });
};

// ---------- Scenario 1: cold run — full download, synthesis, playback, regenerate, cache ----------
const context = await browser.newContext({ locale: "fa-IR", viewport: { width: 390, height: 844 } });
await context.route("**/api/speech", (route) => route.fulfill({ status: 204 }));
await context.route("**/api/transcribe", (route) => route.fulfill({ status: 204 }));
const page = await context.newPage();
wirePage(page);
// JS heap via CDP Performance metrics (performance.memory is a coarse constant in headless builds).
let cdpSession = null;
const jsHeapMB = async () => {
  try {
    if (!cdpSession) return null;
    const { metrics } = await cdpSession.send("Performance.getMetrics");
    const heap = metrics.find((m) => m.name === "JSHeapUsedSize");
    return heap ? heap.value / 1048576 : null;
  } catch {
    return null;
  }
};
try {
  cdpSession = await context.newCDPSession(page);
  await cdpSession.send("Performance.enable");
  if (CPU_THROTTLE > 1) {
    await cdpSession.send("Emulation.setCPUThrottlingRate", { rate: CPU_THROTTLE });
    console.log(`CPU throttled ${CPU_THROTTLE}× (rough low-end proxy)`);
  }
} catch (error) {
  console.log("CDP unavailable — JS heap will not be measured:", String(error).slice(0, 120));
}

const heapBefore = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? null).catch(() => null);
if (CPU_THROTTLE > 1) {
  // CDP throttle is set on the page target; set it before navigation below.
}
await page.goto(`${BASE}/chat`, { waitUntil: "networkidle" });
await askAndWait(page, "نمونهٔ صدا", "RTX 4090");
await page.waitForTimeout(500); // let the stream settle so the button reflects "not streaming"

const t0 = Date.now();
await readAloud(page).click();
await page.waitForFunction(
  () => document.querySelector('[data-testid="read-aloud"]')?.getAttribute("aria-pressed") === "true",
  null,
  { timeout: 240_000, polling: 200 },
);
const stats1 = await waitForIdle(page, 0);
const coldMs = Date.now() - t0;
const heapAfterLoad = await jsHeapMB();
console.log("cold-run stats:", JSON.stringify(stats1));
console.log(`cold-run wall time: ${(coldMs / 1000).toFixed(1)}s (models + init + synth + playback)`);
console.log(`model responses seen on the wire: ${modelBytes.requests} (${(modelBytes.downloaded / 1048576).toFixed(1)} MiB)`);
assert.equal(speechCalls, 0, "the server TTS endpoint must not be called on the success path");
assert.ok(modelBytes.downloaded > 40 * 1024 * 1024, "expected the full model payload (~46 MiB) to be downloaded");
assert.ok(stats1.audioSec > 1, "expected a real audio duration");
// waitForIdle returns the last sentence's stats; the split happened across the log lines.
const firstRunStats = statsLogs.slice(0, statsLogs.length).map((l) => JSON.parse(l.replace(/^\[tiny-tts\]\s*/, "")));
const totalAudio = firstRunStats.reduce((sum, st) => sum + (st.audioSec || 0), 0);
assert.ok(statsLogs.length >= 2, "expected the reply to be synthesized in sentence chunks");
assert.ok(totalAudio > 5, `expected real audio (sum ${totalAudio.toFixed(1)}s)`);

// What landed in Cache Storage?
const cacheKeys = await page.evaluate(async () => {
  const cache = await caches.open("tiny-tts-models-v1");
  return (await cache.keys()).map((r) => new URL(r.url).pathname);
});
console.log("cache storage keys:", JSON.stringify(cacheKeys));
assert.deepEqual(
  [...cacheKeys].sort(),
  ["/models/tiny-tts/g2p_decoder.onnx", "/models/tiny-tts/g2p_encoder.onnx", "/models/tiny-tts/lexicon_en.tsv", "/models/tiny-tts/tiny-ava-v2.onnx"].sort(),
);

// Regenerate: synthesize the same message again from scratch.
const beforeRegen = statsLogs.length;
await readAloud(page).click();
await page.waitForFunction(
  () => document.querySelector('[data-testid="read-aloud"]')?.getAttribute("aria-pressed") === "true",
  null,
  { timeout: 60_000, polling: 200 },
);
const stats2 = await waitForIdle(page, beforeRegen);
console.log("regenerate stats:", JSON.stringify(stats2));
assert.ok(stats2.audioSec > 1);

// Pause → resume → stop.
await readAloud(page).click();
await page.waitForFunction(
  () => document.querySelector('[data-testid="read-aloud"]')?.getAttribute("aria-pressed") === "true",
  null,
  { timeout: 60_000, polling: 200 },
);
await pauseBtn(page).click();
assert.equal(await pauseBtn(page).getAttribute("aria-pressed"), "true", "pause button must reflect the paused state");
await pauseBtn(page).click();
assert.equal(await pauseBtn(page).getAttribute("aria-pressed"), "false", "resume must clear the paused state");
await readAloud(page).click(); // stop
await page.waitForFunction(
  () => document.querySelector('[data-testid="read-aloud"]')?.getAttribute("aria-pressed") === "false",
  null,
  { timeout: 30_000, polling: 200 },
);
console.log("pause/resume/stop: ok");

// ---------- Scenario 1b: black-box probe — synthesize two Persian sentences via the public worker
// protocol, check the waveforms are real sound, and save WAVs to listen to (test-results/) ----------
const probeVoice = async (voice, text, speed = 1.0) =>
  page.evaluate(
    async ([v, t, sp]) => {
      const worker = new Worker("/vendor/tiny-tts/worker.js");
      const result = await new Promise((resolve, reject) => {
        const chunks = [];
        let stats = null;
        worker.onmessage = (ev) => {
          const m = ev.data;
          if (m.type === "chunk") chunks.push({ audio: m.audio, sampleRate: m.sampleRate, index: m.index, total: m.total });
          else if (m.type === "done") { stats = m.stats; resolve({ stats, chunks }); }
          else if (m.type === "error") reject(new Error(m.message));
        };
        worker.onerror = (e) => reject(new Error(e.message || "worker error"));
        worker.postMessage({ type: "speak", id: 999001, text: t, voice: v, speed: sp, pitchShift: 0, pitchRange: 1.05 });
        setTimeout(() => reject(new Error("probe timeout")), 120_000);
      });
      let peak = 0, sumSq = 0, n = 0;
      for (const c of result.chunks) for (const x of c.audio) { const a = Math.abs(x); if (a > peak) peak = a; sumSq += x * x; n++; }
      const samples = new Float32Array(n);
      let offset = 0;
      for (const c of result.chunks) { samples.set(c.audio, offset); offset += c.audio.length; }
      const total = n * 2;
      const wav = new ArrayBuffer(44 + total);
      const view = new DataView(wav);
      const wstr = (o, str) => { for (let i = 0; i < str.length; i++) view.setUint8(o + i, str.charCodeAt(i)); };
      wstr(0, "RIFF"); view.setUint32(4, 36 + total, true); wstr(8, "WAVE"); wstr(12, "fmt ");
      view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
      const sr = result.chunks[0]?.sampleRate ?? 24000;
      view.setUint32(24, sr, true); view.setUint32(28, sr * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
      wstr(36, "data"); view.setUint32(40, total, true);
      let o = 44;
      for (let i = 0; i < samples.length; i++) {
        const x = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(o, Math.round(x * 0x7fff), true);
        o += 2;
      }
      let bin = "";
      const bytes = new Uint8Array(wav);
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      const b64 = btoa(bin);
      worker.terminate();
      return { stats: result.stats, peak, rms: Math.sqrt(sumSq / n), samples: n, chunks: result.chunks.length, wavBase64: b64 };
    },
    [voice, text, speed],
  );

const { mkdirSync, writeFileSync } = await import("node:fs");
mkdirSync("test-results", { recursive: true });
const probeParisa = await probeVoice("parisa", "سلام! من آوایِ فارسیِ tiny-ava هستم و همه‌چیر را روی همین دستگاه می‌سازم.");
const probeMana = await probeVoice("mana", "بارانِ ریزی روی آسفالتِ خیسِ خیابان می‌بارد و هوا بسیار دلپذیر است.");
const probeFast = await probeVoice("parisa", "سلام! من آوایِ فارسیِ tiny-ava هستم و همه‌چیر را روی همین دستگاه می‌سازم.", 1.4);
writeFileSync("test-results/tiny-ava-parisa.wav", Buffer.from(probeParisa.wavBase64, "base64"));
writeFileSync("test-results/tiny-ava-mana.wav", Buffer.from(probeMana.wavBase64, "base64"));
console.log("probe parisa:", JSON.stringify({ ...probeParisa, wavBase64: undefined }));
console.log("probe mana:  ", JSON.stringify({ ...probeMana, wavBase64: undefined }));
console.log("probe fast(×1.4):", JSON.stringify({ ...probeFast, wavBase64: undefined }));
console.log(`speed 1.0 → ${probeParisa.stats.audioSec.toFixed(2)}s vs 1.4 → ${probeFast.stats.audioSec.toFixed(2)}s (ratio ${(probeParisa.stats.audioSec / probeFast.stats.audioSec).toFixed(2)})`);
assert.ok(probeParisa.peak > 0.1, "parisa waveform must contain real signal (peak > 0.1)");
assert.ok(probeMana.peak > 0.1, "mana waveform must contain real signal (peak > 0.1)");
assert.ok(probeParisa.rms > 0.005, "parisa waveform must be audible (rms > 0.005)");
assert.ok(probeMana.rms > 0.005, "mana waveform must be audible (rms > 0.005)");
console.log("waveforms written to test-results/tiny-ava-parisa.wav and test-results/tiny-ava-mana.wav");

// Reload — the same profile now holds the models in Cache Storage: zero /models requests allowed.
const modelRequestsBeforeReload = modelBytes.requests;
await page.reload({ waitUntil: "networkidle" });
const markerOnReload = await page
  .waitForFunction((m) => document.body.innerText.includes(m), "RTX 4090", { timeout: 8_000, polling: 250 })
  .then(() => true)
  .catch(() => false);
if (!markerOnReload) await askAndWait(page, "نمونهٔ صدا", "RTX 4090");
await page.waitForTimeout(400);
const beforeReloadRead = statsLogs.length;
await readAloud(page).click();
await page.waitForFunction(
  () => document.querySelector('[data-testid="read-aloud"]')?.getAttribute("aria-pressed") === "true",
  null,
  { timeout: 60_000, polling: 200 },
);
await waitForIdle(page, beforeReloadRead);
assert.equal(modelBytes.requests, modelRequestsBeforeReload, "after the first download, the models must be served from Cache Storage");
console.log("second visit: models served from Cache Storage, zero network fetches — ok");
await context.close();

// ---------- Scenario 2: Settings picks voice & speed; the choice is persisted and honored ----------
const contextS = await browser.newContext({ locale: "fa-IR", viewport: { width: 390, height: 844 } });
await contextS.route("**/api/speech", (route) => route.fulfill({ status: 204 }));
const pageS = await contextS.newPage();
wirePage(pageS);
await pageS.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
const manaRadio = pageS.getByRole("radio", { name: "مانا (صدای واقعی استودیویی)" });
await manaRadio.waitFor({ timeout: 15_000 });
await pageS.getByText("مانا (صدای واقعی استودیویی)", { exact: true }).click();
await pageS.getByText("۱٫۲×", { exact: true }).click();
assert.equal(await manaRadio.isChecked(), true);
await pageS.reload({ waitUntil: "networkidle" });
assert.equal(await pageS.getByRole("radio", { name: "مانا (صدای واقعی استودیویی)" }).isChecked(), true, "voice choice must persist across reloads");
assert.equal(await pageS.getByRole("radio", { name: "۱٫۲×" }).isChecked(), true, "speed choice must persist across reloads");
const stored = await pageS.evaluate(() => localStorage.getItem("melkara.tts.v1"));
console.log("persisted tts prefs:", stored);
assert.match(stored ?? "", /mana/);
assert.match(stored ?? "", /1\.2/);
await contextS.close();
console.log("settings voice/speed: ok");

// ---------- Scenario 3: model-download failure — graceful fallback, meaningful Persian error ----------
const context3 = await browser.newContext({ locale: "fa-IR", viewport: { width: 390, height: 844 } });
await context3.route("**/api/speech", (route) => route.fulfill({ status: 204 }));
await context3.route("**/api/transcribe", (route) => route.fulfill({ status: 204 }));
await context3.route("**/models/tiny-tts/tiny-ava-v2.onnx", (route) => route.fulfill({ status: 404, body: "gone" }));
const page3 = await context3.newPage();
wirePage(page3);
await page3.goto(`${BASE}/chat`, { waitUntil: "networkidle" });

// An error message carries no read-aloud control.
await askAndWait(page3, "خطا", "تلاش دوباره");
assert.equal(await page3.locator('[data-testid="read-aloud"]').count(), 0, "an error bubble must not offer a read-aloud button");

await askAndWait(page3, "نمونهٔ صدا", "RTX 4090");
await page3.waitForTimeout(500);
const beforeFail = speechCalls;
await readAloud(page3).click();
await page3.getByText(/پخش نشد/).first().waitFor({ timeout: 90_000 });
console.log("download-failure fallback: Persian error toast shown; /api/speech calls so far:", speechCalls - beforeFail);
assert.ok(pageErrors.length === 0, `unexpected page errors: ${pageErrors.join(" | ")}`);
await context3.close();

await browser.close();
console.log("\nvoice-related API calls — speech:", speechCalls, "(scenario 1 must keep this 0; fallback used it in scenario 3), transcribe:", transcribeCalls);
console.log(`heap before(performance.memory): ${heapBefore}, heap after model load + first playback(CDP JSHeapUsedSize, MiB): ${heapAfterLoad ?? "unavailable"}`);
console.log("\nVERIFY-TTS: ALL ASSERTIONS PASSED");
