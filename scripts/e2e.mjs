/**
 * Browser QA against a running server.
 *   npm run build && npm start   # in another terminal
 *   CHROMIUM_PATH=/path/to/chromium npm run test:e2e
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
// Headless Chromium has no microphone and no audio device: this fake AudioContext/AudioWorkletNode
// stands in for them. Each node emits one 1024-sample (64 ms @16 kHz) frame every 50 ms — loud for the
// first ~28 frames (≈1.8 s, well past the 400 ms needed to count as speech), silent afterwards, so the
// in-browser energy VAD ends the turn exactly like it would in production. PCM buffers are transferred,
// not shared, so capture sees the same ownership rules as a real worklet.
const FAKE_AUDIO = `
window.__pcmNodes = [];
let __pcmTick = 0;
class FakeAudioWorkletNode {
  constructor(ctx, name) {
    this.ctx = ctx;
    this.name = name;
    this.dead = false;
    this.port = { onmessage: null };
    window.__pcmNodes.push(this);
  }
  connect() {}
  disconnect() {}
}
class FakeAudioContext {
  constructor(options) {
    this.sampleRate = options?.sampleRate ?? 48000;
    this.state = "running";
    this.destination = {};
    this.audioWorklet = { addModule: async () => {} };
  }
  async resume() { this.state = "running"; }
  async close() {
    this.state = "closed";
    for (const node of window.__pcmNodes) if (node.ctx === this) node.dead = true;
  }
  createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
  createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; }
}
window.AudioContext = FakeAudioContext;
window.webkitAudioContext = FakeAudioContext;
window.AudioWorkletNode = FakeAudioWorkletNode;
const __devices = (navigator.mediaDevices ?? {});
Object.defineProperty(navigator, "mediaDevices", {
  configurable: true,
  value: { ...__devices, getUserMedia: async () => new MediaStream() },
});
setInterval(() => {
  __pcmTick += 1;
  const loud = __pcmTick <= 28; // speak once per page load, then silence forever
  for (const node of window.__pcmNodes) {
    if (node.dead || !node.port.onmessage) continue;
    const samples = new Float32Array(1024);
    const amplitude = loud ? 0.08 : 0;
    for (let i = 0; i < samples.length; i++) samples[i] = amplitude * Math.sin(i * 0.37);
    node.port.onmessage({ data: { rms: loud ? 0.057 : 0, pcm: samples.buffer } });
  }
}, 50);
`;

const SHOTS = process.env.SHOTS_DIR ?? "test-results";
mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: "chrome" });

const ROUTES = [
  "/", "/chat", "/chat?c=seed_invest", "/voice", "/intake", "/power", "/areas", "/areas/salsabil", "/compare", "/scenario",
  "/market", "/consult", "/consult/status", "/courses", "/courses/first-smart-buy", "/courses/first-smart-buy/preview",
  "/checkout", "/checkout/success", "/my-courses", "/history", "/profile", "/profile/assets", "/settings", "/reports",
  "/plans", "/orders", "/support", "/saved", "/notifications", "/login", "/login/otp", "/login/telegram",
  "/admin", ...["dashboard", "chatbot", "chat-limit", "guardrails", "knowledge", "course-promo", "models", "playground", "ai-logs", "users", "orders", "tickets", "consults", "reports", "env"].map((s) => `/admin/${s}`),
];
const VIEWPORTS = { mobile: [390, 844], tablet: [820, 1180], desktop: [1440, 900] };

// Admin settings are product-wide and live on the server, so a test that changes
// them would leak into the next one. Every run starts from the shipped defaults.
const DEFAULT_ADMIN = {
  chatbot: {
    active: true,
    welcome: "سلام! برای خرید یا سرمایه‌گذاری در ملک دنبال چه کمکی هستی؟",
    instruction: "هدف و بودجه را بپرس؛ تاریخ و منبع قیمت را نشان بده و برآورد را از قیمت قطعی متمایز کن.",
    name: "vahidi ai",
    expertise: "مشاورهٔ خرید و سرمایه‌گذاری ملک",
    style: "کوتاه، صریح و محافظه‌کار؛ بدون تضمین سود و بدون حدس قیمت",
  },
  limit: { freeMessages: 5, warnAt: 1 },
  promo: { enabled: true, title: "اولین خرید هوشمند", text: "پیش از بازدید، بودجه و معیارهای انتخاب محله را یاد بگیر.", url: "https://example.com/course", button: "خرید در سایت دوره" },
  guardrails: { promptInjectionBlock: true, priceDisclaimer: true },
};
{
  const response = await fetch(`${BASE}/api/admin/settings`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(DEFAULT_ADMIN),
  });
  if (!response.ok) throw new Error(`cannot reset admin settings: ${response.status}`);
}

const problems = [];
function watch(page, label) {
  page.on("pageerror", (e) => problems.push(`${label} ${page.url()} pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    // Negative tests deliberately cause 4xx answers (a wrong code, a missing record);
    // and the Bale handshake answers 501 while no Bale bot token is configured —
    // both are the API answering honestly, not application bugs.
    if (/Failed to load resource.*\b(400|401|404|409|429|501)\b/.test(m.text())) return;
    // The mic-failure test deliberately makes the transcription server fail; that 502 is the test's payload.
    const url = m.location()?.url ?? "";
    if (/Failed to load resource.*\b502\b/.test(m.text()) && url.includes("/api/transcribe")) return;
    problems.push(`${label} ${page.url()} console: ${m.text()}`);
  });
}

async function open(viewport = "mobile", options = {}) {
  const [width, height] = VIEWPORTS[viewport];
  const context = await browser.newContext({ viewport: { width, height }, locale: "fa-IR", ...options });
  context.setDefaultTimeout(12_000);
  const page = await context.newPage();
  watch(page, viewport);
  return { context, page };
}

// The on-device recognizer downloads its model from /models/* on first use.
// Stub 404 there so the browser path fails fast and the server fallback is exercised
// deterministically — the CI runner may or may not have built the model.
const stubSttModels = (page) => page.route("**/models/**", (route) => route.fulfill({ status: 404, body: "not installed" }));
// Headless Chrome has a real SpeechRecognition constructor but no usable speech service. Replacing the
// constructor with one that fails instantly with "network" (defineProperty — plain assignment silently
// no-ops on window accessor properties) makes dictation fall back to TinyASR exactly as designed,
// and avoids depending on defineProperty(…, undefined) succeeding on a built-in.
const noBrowserStt = () => {
  class BrokenRecognition {
    constructor() {
      this.lang = "";
      this.interimResults = false;
      this.continuous = false;
      this.maxAlternatives = 1;
    }
    start() { setTimeout(() => this.onerror?.({ error: "network" }), 30); }
    stop() {}
    abort() {}
  }
  Object.defineProperty(window, "SpeechRecognition", { value: BrokenRecognition, configurable: true, writable: true });
  Object.defineProperty(window, "webkitSpeechRecognition", { value: BrokenRecognition, configurable: true, writable: true });
};
// A browser recognizer that just works: emits one final result, then ends (like a supported Chrome).
const fakeBrowserStt = (text) => {
  window.__srText = text;
  class FakeRecognition {
    constructor() {
      this.lang = "";
      this.interimResults = false;
      this.continuous = false;
      this.maxAlternatives = 1;
    }
    start() {
      setTimeout(() => {
        this.onsoundstart?.();
        this.onspeechstart?.();
        this.onresult?.({
          resultIndex: 0,
          results: [{ isFinal: true, 0: { transcript: window.__srText, confidence: 0.95 }, length: 1 }],
        });
        this.onend?.();
      }, 120);
    }
    stop() { this.onend?.(); }
    abort() {}
  }
  // Plain assignment no-ops on window accessor properties — the fake must be installed with defineProperty.
  Object.defineProperty(window, "SpeechRecognition", { value: FakeRecognition, configurable: true, writable: true });
  Object.defineProperty(window, "webkitSpeechRecognition", { value: FakeRecognition, configurable: true, writable: true });
};

const go = async (page, path) => {
  await page.goto(BASE + path, { waitUntil: "networkidle" });
};

let passed = 0;
let failed = 0;
async function test(name, fn, viewport, options) {
  const only = process.env.ONLY?.split(",").map((part) => part.trim()).filter(Boolean);
  if (only?.length && !only.some((part) => name.includes(part))) return;
  const { context, page } = await open(viewport, options);
  try {
    await fn(page, context);
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  ✗ ${name}\n    ${error.message.split("\n").slice(0, 6).join("\n    ")}`);
    await page.screenshot({ path: `${SHOTS}/fail-${failed}.png` });
  } finally {
    await context.close();
  }
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const link = (page, name) => page.getByRole("link", { name, exact: true });
const see = (page, text) => page.getByText(text).first().waitFor();
const status = (page, value) => page.locator(`[data-testid="voice-status"][data-status="${value}"]`).waitFor();

for (const viewport of Object.keys(VIEWPORTS)) {
  for (const scheme of viewport === "mobile" ? ["light", "dark"] : ["light"]) {
    await test(
      `all routes render without overflow (${viewport}, ${scheme})`,
      async (page) => {
        const bad = [];
        for (const route of ROUTES) {
          await go(page, route);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (overflow > 0) bad.push(`${route} overflows by ${overflow}px`);
          if ((await page.locator("h1").count()) !== 1) bad.push(`${route} has no single h1`);
          const slug = route.replace(/[/?=]+/g, "-").replace(/^-|-$/g, "") || "home";
          await page.screenshot({ path: `${SHOTS}/${viewport}-${scheme}-${slug}.png` });
        }
        assert.deepEqual(bad, []);
      },
      viewport,
      { colorScheme: scheme },
    );
  }
}

await test("home composer starts a chat; Shift+Enter adds a line, Enter sends, reply streams", async (page, context) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await go(page, "/");
  const box = page.getByLabel("پیام به vahidi ai");
  await box.fill("۵ میلیارد سرمایه دارم");
  await box.press("Shift+Enter");
  await box.pressSequentially("بخشی طلاست");
  assert.match(await box.inputValue(), /\n/);
  await box.press("Enter");
  await page.waitForURL(/\/chat\?c=/);
  await see(page, "با عددی که گفتی");
  await link(page, "بودجه‌ام را مشخص کنیم گام‌های کوتاه، داخل گفتگو").or(page.getByText("بودجه‌ام را مشخص کنیم")).first().waitFor();
  await page.getByRole("button", { name: "کپی پیام" }).first().click();
  await see(page, "پیام کپی شد");
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /سرمایه/);
  await button(page, "کدام محله به بودجه‌ام می‌خورد؟").click();
  await see(page, "دیدن پیشنهاد مناطق");
  await page.reload();
  await see(page, "دیدن پیشنهاد مناطق");
});

await test("chat error → retry, stop generating, new chat, history search and delete", async (page) => {
  await go(page, "/chat");
  await see(page, "گفتگوی تازه");
  const box = page.getByLabel("پیام به vahidi ai");
  await box.fill("خطا");
  await box.press("Enter");
  await button(page, "تلاش دوباره").click();
  await see(page, "در خدمتم");
  await button(page, "ارسال").waitFor();
  await box.fill("قدرت خرید");
  await box.press("Enter");
  await button(page, "توقف پاسخ").click();
  await see(page, "پاسخ متوقف شد.");
  await button(page, "گفتگوی تازه").click();
  await page.waitForURL(/\/chat$/);
  await go(page, "/history");
  await page.getByLabel("جستجو در گفتگوها").fill("ذخیره و نقدشوندگی");
  await page.getByText("مدیریت گفتگو").click();
  await button(page, "حذف گفتگو").click();
  await button(page, "بله، انجام شود").click();
  await see(page, "نتیجه‌ای پیدا نشد");
});

await test("intake wizard validates, computes buying power and can be edited", async (page) => {
  await go(page, "/intake");
  await button(page, "ادامه").click();
  await see(page, "گام ۲ از ۳");
  await button(page, "ادامه").click();
  await see(page, "حداقل یکی از دارایی‌ها را وارد کن");
  await page.getByLabel("نقدینگی (میلیون تومان)").fill("۳۰۰۰");
  await page.getByLabel("ارزش طلا (میلیون تومان)").fill("2000");
  await page.getByLabel("مبلغ قابل تبدیل از طلا و ارز (میلیون تومان)").fill("5000");
  await button(page, "ادامه").click();
  await see(page, "بیشتر از مجموع طلا و ارز است");
  await page.getByLabel("مبلغ قابل تبدیل از طلا و ارز (میلیون تومان)").fill("1000");
  await button(page, "ادامه").click();
  await page.getByLabel("ذخیره اضطراری (میلیون تومان)").fill("300");
  await page.getByLabel("هزینه معامله و جانبی (میلیون تومان)").fill("200");
  await page.getByText("با وام", { exact: true }).click();
  await button(page, "محاسبه قدرت خرید").click();
  await see(page, "مبلغ وام را وارد کن");
  await page.getByText("بدون وام", { exact: true }).click();
  await button(page, "محاسبه قدرت خرید").click();
  await page.waitForURL(/\/power$/);
  assert.equal(await page.getByTestId("buying-power").innerText(), "۳٫۵ میلیارد تومان");
  await link(page, "ویرایش اطلاعات").click();
  await page.getByLabel("نقدینگی (میلیون تومان)").fill("4000");
  await button(page, "ذخیره تغییرات").click();
  await see(page, "تغییرات ذخیره شد.");
  await go(page, "/power");
  assert.equal(await page.getByTestId("buying-power").innerText(), "۴٫۵ میلیارد تومان");
});

await test("voice (sample): listening → thinking → speaking, mute, pause, transcript, switch to chat", async (page) => {
  // `demo=1` plays the scripted sample: headless Chrome has no microphone and no speech service.
  await go(page, "/voice?start=1&demo=1");
  await see(page, "این دستگاه نمی‌تواند صدا را بشنود");
  await status(page, "listening");
  await page.screenshot({ path: `${SHOTS}/voice-listening.png` });
  await button(page, "بی‌صدا").click();
  await status(page, "muted");
  await page.screenshot({ path: `${SHOTS}/voice-muted.png` });
  await button(page, "وصل صدا").click();
  await status(page, "listening");
  await button(page, "مکث").click();
  await status(page, "paused");
  await button(page, "ادامه").click();
  await status(page, "listening");
  await status(page, "thinking");
  await page.screenshot({ path: `${SHOTS}/voice-thinking.png` });
  await status(page, "speaking");
  await page.screenshot({ path: `${SHOTS}/voice-speaking.png` });
  await button(page, "متن گفتگو").click();
  await page.getByRole("region", { name: "متن گفتگو" }).getByText("۵ میلیارد دارم").waitFor();
  await button(page, "توقف پاسخ").click();
  await status(page, "listening");
  await button(page, "متنی").click();
  await page.waitForURL(/\/chat\?c=/);
  await see(page, "۵ میلیارد دارم");
});

await test("voice: idle, disconnected on offline, reconnect, end", async (page, context) => {
  await go(page, "/voice?demo=1");
  await status(page, "idle");
  await page.screenshot({ path: `${SHOTS}/voice-idle.png` });
  await button(page, "شروع").click();
  await status(page, "listening");
  await context.setOffline(true);
  await status(page, "disconnected");
  await page.screenshot({ path: `${SHOTS}/voice-disconnected.png` });
  await context.setOffline(false);
  await button(page, "اتصال دوباره").click();
  await status(page, "listening");
  await button(page, "پایان").click();
  await status(page, "idle");
});

await test("voice: «تست صدا» says which voice will be used", async (page) => {
  // A device with a Persian voice and no tiny-ava models installed: the free device path must be the one that plays.
  await stubSttModels(page);
  await page.route("**/api/speech", (route) => route.fulfill({ status: 204 }));
  await page.addInitScript(() => {
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        getVoices: () => [{ lang: "fa-IR", name: "فارسی دستگاه" }],
        speak: (utterance) => setTimeout(() => utterance.onend?.(), 30),
        cancel() {},
        resume() {},
      },
    });
  });
  await go(page, "/voice?demo=1");
  await button(page, "تست صدا").click();
  await see(page, "با صدای خود دستگاه پخش شد");
});

await test("voice keeps working when microphone permission is denied", async (page) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
  });
  await go(page, "/voice?demo=1");
  await button(page, "شروع").click();
  await button(page, "استفاده از میکروفون دستگاه (اختیاری)").click();
  await see(page, "اجازه میکروفون داده نشد.");
  await status(page, "thinking");
});

await test("voice (live): the microphone is written down, the answer is spoken and kept in the chat", async (page) => {
  // The real capture path (AudioWorklet + PCM + server-side TinyASR) with pretend hardware.
  await page.addInitScript(FAKE_AUDIO);
  await page.addInitScript(noBrowserStt);
  await stubSttModels(page);
  await page.route("**/api/voice", (route) => route.fulfill({ json: { stt: true, sttEngine: "tinyasr", tts: false } }));
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { text: "قدرت خرید من چقدر است", engine: "tinyasr" } }));
  // Track the status pill so we can assert on the order of the states (preparing before speaking).
  await page.addInitScript(() => {
    window.__voice = [];
    setInterval(() => {
      const status = document.querySelector('[data-testid="voice-status"]')?.getAttribute("data-status") ?? null;
      const preparing = Boolean(document.querySelector('[data-testid="voice-preparing"]'));
      const last = window.__voice.at(-1);
      if (!last || last.status !== status || last.preparing !== preparing) window.__voice.push({ status, preparing, t: Math.round(performance.now()) });
    }, 16);
  });
  // No spoken audio is needed here; the free Edge voice is a network call we don't want to wait for.
  await page.route("**/api/speech", (route) => route.fulfill({ status: 204 }));
  // `networkidle` would wait past the short answer; watch it happen instead.
  await page.goto(BASE + "/voice?start=1", { waitUntil: "domcontentloaded" });
  // `networkidle` would wait past the short answer, so watch the screen change instead.
  await page.waitForFunction(() => window.__voice?.some((step) => step.status === "speaking"), null, { timeout: 15_000 });
  const states = await page.evaluate(() => window.__voice);
  const waitedAt = states.findIndex((step) => step.preparing);
  const spokeAt = states.findIndex((step) => step.status === "speaking");
  // The words wait for the sound: first the screen says the answer is being prepared.
  assert.ok(waitedAt >= 0, "the preparing state is shown");
  assert.ok(waitedAt < spokeAt, "the preparing state comes before the answer is spoken");
  await see(page, "قدرت خرید");
  // After a silent pause the same conversation listens again instead of hanging up.
  await status(page, "listening");
  await button(page, "متن گفتگو").click();
  await page.getByRole("region", { name: "متن گفتگو" }).getByText("قدرت خرید من چقدر است").waitFor();
  await button(page, "متنی").click();
  await page.waitForURL(/\/chat\?c=/);
  await see(page, "قدرت خرید من چقدر است");
  // The tools of the text chat were used here too, and their card is kept in the history.
  await page.getByTestId("chat-power").first().waitFor();
});

await test("areas: detail, save, saved list, compare, scenario, market", async (page) => {
  await go(page, "/areas");
  await link(page, "جزئیات سلسبیل").click();
  await button(page, "ذخیره محله").click();
  await button(page, "ذخیره شده").waitFor();
  await go(page, "/saved");
  await button(page, "حذف سلسبیل").click();
  await see(page, "هنوز محله‌ای ذخیره نکرده‌ای");
  await go(page, "/compare");
  await page.getByLabel("محله دوم").selectOption("haft-chenar");
  await page.getByRole("columnheader", { name: "هفت‌چنار" }).waitFor();
  await go(page, "/scenario");
  const before = await page.getByTestId("scenario-power").innerText();
  await button(page, "نمی‌فروشم").click();
  assert.notEqual(await page.getByTestId("scenario-power").innerText(), before);
  await page.getByRole("switch", { name: /با وام/ }).click();
  await go(page, "/market");
  await see(page, "دلار آزاد");
  await button(page, "تازه‌سازی").click();
  await see(page, "دلار آزاد");
});

await test("courses: spotplayer preview, buy, result, my courses, orders", async (page) => {
  await go(page, "/courses");
  await page.getByRole("link", { name: /اولین خرید هوشمند/ }).click();
  await link(page, "دیدن نمونه رایگان").click();
  // Videos live in Spotplayer, so the page hands over the license instead of a player.
  await see(page, "تماشا در اسپات‌پلیر");
  assert.equal(await page.locator("video").count(), 0);
  assert.match(await page.getByTestId("spot-license").innerText(), /^SPDEMO-/);
  assert.equal(await link(page, "باز کردن اسپات‌پلیر").getAttribute("href"), "https://app.spotplayer.ir/");
  await button(page, "کپی کلید").click();
  await see(page, "کلید کپی شد");
  await link(page, "خرید دوره برای دیدن همهٔ درس‌ها").click();
  await button(page, "خرید دوره").click();
  await button(page, "پرداخت آزمایشی").click();
  await see(page, "پرداخت آزمایشی موفق بود");
  await link(page, "رفتن به دوره‌های من").click();
  await page.getByRole("link", { name: /اولین خرید هوشمند/ }).click();
  await see(page, "این دوره را داری");
  // A paid lesson opens too, with the same license.
  await page.getByRole("link", { name: /محاسبهٔ توان خرید/ }).click();
  await see(page, "تماشا در اسپات‌پلیر");
  await go(page, "/orders");
  await see(page, "پرداخت‌شده");
});

await test("consult form validates, submits and can be cancelled; support ticket", async (page) => {
  await go(page, "/consult");
  await button(page, "ثبت درخواست").click();
  await see(page, "برای ارسال باید تأیید کنی");
  await see(page, "روز را انتخاب کن");
  await page.getByLabel("خلاصه درخواست").fill("برای انتخاب محله راهنمایی می‌خواهم");
  await page.getByLabel("روز").selectOption("شنبه");
  await page.getByText("۱۰ تا ۱۲", { exact: true }).click();
  await page.getByLabel("شماره موبایل").fill("۰۹۱۲۰۰۰۰۰۰۰");
  await page.getByRole("checkbox").check();
  await button(page, "ثبت درخواست").click();
  await link(page, "پیگیری درخواست").click();
  await button(page, "لغو درخواست").click();
  await button(page, "بله، انجام شود").click();
  await see(page, "لغو شده");
  await go(page, "/support");
  await button(page, "ارسال پیام").click();
  await see(page, "حداقل ۱۰ نویسه بنویس");
  await page.getByLabel("پیام", { exact: true }).fill("سلام، یک سؤال درباره دوره دارم");
  await button(page, "ارسال پیام").click();
  await see(page, "پیامت ثبت شد.");
});

await test("auth: one-tap demo login enters without typing the code", async (page) => {
  await go(page, "/login");
  await page.getByLabel("شماره موبایل").fill("09130000000");
  await button(page, "دریافت کد").click();
  await page.getByTestId("otp-demo-code").waitFor();
  await page.getByRole("button", { name: /ورود خودکار/ }).click();
  await page.waitForURL(BASE + "/");
  // The demo account signs out again so later tests start clean.
  await go(page, "/profile");
  await button(page, "خروج از حساب").click();
  await page.getByRole("link", { name: "ورود", exact: true }).waitFor();
});

await test("auth: phone validation, wrong code, sign in, sign out, telegram", async (page) => {
  await go(page, "/login");
  await button(page, "دریافت کد").click();
  await see(page, "شماره موبایل معتبر وارد کن");
  await page.getByLabel("شماره موبایل").fill("09120000000");
  await button(page, "دریافت کد").click();
  // The server issued the code; with no SMS gateway it is shown on the page.
  const issued = await page.getByTestId("otp-demo-code").getAttribute("data-code");
  assert.match(issued ?? "", /^\d{5}$/);
  await page.getByLabel("کد ۵ رقمی").fill("00000");
  await button(page, "تأیید و ورود").click();
  await see(page, "کد واردشده درست نیست.");
  await page.getByLabel("کد ۵ رقمی").fill(issued);
  await button(page, "تأیید و ورود").click();
  await page.waitForURL(BASE + "/");
  await link(page, "حساب من").click();
  await page.waitForURL(/\/profile$/);
  // The session is a real cookie, so it survives a reload.
  await page.reload({ waitUntil: "networkidle" });
  await button(page, "خروج از حساب").waitFor();
  await button(page, "خروج از حساب").click();
  await go(page, "/login/telegram");
  await button(page, "شبیه‌سازی تأیید").click();
  await page.waitForURL(BASE + "/");
});

await test("reports, plans, notifications", async (page) => {
  await go(page, "/reports");
  await button(page, "ساخت گزارش").click();
  await see(page, "گزارش ساخته شد");
  await link(page, "افزایش اعتبار").click();
  await button(page, "انتخاب (پرداخت آزمایشی)").first().click();
  await see(page, "طرح فعلی");
  await go(page, "/notifications");
  await button(page, "همه را خوانده‌شده کن").click();
  assert.equal(await page.getByRole("img", { name: "خوانده‌نشده" }).count(), 0);
});

await test("settings: dark theme persists, export, history switch, delete account", async (page) => {
  await go(page, "/settings");
  await page.getByText("تاریک", { exact: true }).click();
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
  const [download] = await Promise.all([page.waitForEvent("download"), button(page, "دریافت داده‌ها").click()]);
  assert.equal(download.suggestedFilename(), "melkara-data.json");
  await page.getByRole("switch", { name: /ذخیره تاریخچه/ }).click();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("melkara.chats.v1")).state.conversations.length), 0);
  await button(page, "حذف حساب").click();
  await button(page, "بله، انجام شود").click();
  await page.waitForURL(BASE + "/");
  await button(page, "حالت تاریک").click();
  await button(page, "حالت روشن").waitFor();
});

await test("desktop sidebar navigates; unknown route shows 404", async (page) => {
  await go(page, "/");
  await page.getByRole("navigation", { name: "ناوبری اصلی" }).getByRole("link", { name: "تنظیمات" }).click();
  await page.waitForURL(/\/settings$/);
  const response = await page.goto(`${BASE}/areas/nope`);
  assert.equal(response.status(), 404);
  await see(page, "صفحه پیدا نشد");
}, "desktop");

await test("free chat stops at the limit, plan purchase returns to the same conversation", async (page) => {
  await go(page, "/chat");
  const box = page.getByLabel("پیام به vahidi ai");
  for (let i = 0; i < 5; i += 1) {
    await box.fill(`محله ${i}`);
    await box.press("Enter");
    await button(page, "توقف پاسخ").waitFor();
    await button(page, "توقف پاسخ").waitFor({ state: "detached" });
    if (i === 3) await see(page, "۱ پیام رایگان باقی مانده است.");
  }
  await see(page, "سهمیه رایگان تمام شد");
  assert.equal(await box.count(), 0);
  assert.equal(await page.getByText("پیشنهاد تبلیغاتی").count(), 1);
  const chatUrl = page.url();
  await page.screenshot({ path: `${SHOTS}/chat-paused.png` });
  await go(page, "/voice");
  assert.equal(await button(page, "شروع").isDisabled(), true);
  await button(page, "مشاهده و خرید اشتراک").click();
  await page.waitForURL(chatUrl);
  await page.getByTestId("chat-panel").waitFor();
  await button(page, "انتخاب (پرداخت آزمایشی)").first().click();
  await box.waitFor();
  assert.equal(page.url(), chatUrl);
});

await test("action cards open inside the chat: intake, areas, course purchase", async (page) => {
  await go(page, "/chat");
  const box = page.getByLabel("پیام به vahidi ai");
  const panel = page.getByTestId("chat-panel");
  const ask = async (text) => {
    await box.fill(text);
    await box.press("Enter");
    await button(page, "توقف پاسخ").waitFor();
    await button(page, "توقف پاسخ").waitFor({ state: "detached" });
  };
  await ask("قدرت خرید");
  const chatUrl = page.url();
  await page.getByRole("button", { name: /بودجه‌ام را مشخص کنیم/ }).click();
  await panel.getByRole("button", { name: "ادامه", exact: true }).click();
  await panel.getByText("گام ۲ از ۳").waitFor();
  await panel.getByLabel("نقدینگی (میلیون تومان)").fill("4000");
  await panel.getByRole("button", { name: "ادامه", exact: true }).click();
  await panel.getByRole("button", { name: "محاسبه قدرت خرید" }).click();
  // The form hands over to the assistant, which calculates and comments in the chat.
  await page.getByText("اطلاعاتت را گرفتم").waitFor();
  await page.getByText("قدم بعدی: دو گزینهٔ اول").waitFor();
  assert.equal(await page.getByTestId("chat-power").count(), 2);
  assert.match(await page.getByTestId("chat-power").last().innerText(), /میلیارد/);
  await button(page, "توقف پاسخ").waitFor({ state: "detached" });
  await page.screenshot({ path: `${SHOTS}/chat-analysis.png` });

  await ask("کدام محله");
  await page.getByRole("button", { name: /دیدن پیشنهاد مناطق/ }).last().click();
  await panel.getByRole("link", { name: "جزئیات سلسبیل" }).click();
  await panel.getByRole("button", { name: "ذخیره محله" }).waitFor();
  await panel.getByRole("button", { name: "مرحله قبل" }).click();
  await panel.getByRole("link", { name: "جزئیات سلسبیل" }).waitFor();

  await ask("آموزش");
  await page.getByRole("button", { name: /آموزش‌های مرتبط/ }).click();
  await panel.getByRole("link", { name: /اولین خرید هوشمند/ }).click();
  await panel.getByRole("button", { name: "خرید دوره" }).click();
  await panel.getByRole("button", { name: "پرداخت آزمایشی" }).click();
  await panel.getByText("پرداخت آزمایشی موفق بود").waitFor();
  await page.screenshot({ path: `${SHOTS}/chat-inline-purchase.png` });
  assert.equal(page.url(), chatUrl);
  assert.equal(await panel.count(), 1);
  await page.reload({ waitUntil: "networkidle" });
  await panel.getByText("پرداخت آزمایشی موفق بود").waitFor();
  await panel.getByRole("button", { name: "بستن" }).click();
  await panel.waitFor({ state: "detached" });
});

await test("assistant tools: typed numbers, capabilities, loan, checklist", async (page) => {
  await go(page, "/chat");
  const box = page.getByLabel("پیام به vahidi ai");
  const done = async () => {
    await button(page, "توقف پاسخ").waitFor();
    await button(page, "توقف پاسخ").waitFor({ state: "detached" });
  };
  const ask = async (text) => {
    await box.fill(text);
    await box.press("Enter");
    await done();
  };
  await button(page, "چه کارهایی بلدی؟").click();
  await done();
  await page.locator("summary", { hasText: "وام و اقساط" }).click();
  await page.screenshot({ path: `${SHOTS}/chat-capabilities.png` });
  await page.getByRole("button", { name: /قسط وام ۸۰۰ میلیون ۵ ساله/ }).click();
  await done();
  await see(page, "کل بازپرداخت");
  // The words of the reply come above the card that holds the tool result.
  const words = await page.getByText("نتیجه:").last().boundingBox();
  const card = await page.getByText("کل بازپرداخت").last().boundingBox();
  assert.ok(words && card && words.y < card.y, "the reply text should be above the tool card");
  await ask("۴ میلیارد نقد دارم");
  await see(page, "با عددی که گفتی");
  await ask("۶۰ متر در جیحون چقدر می‌شود؟");
  await see(page, "بودجه: ۴ میلیارد تومان");
  await page.screenshot({ path: `${SHOTS}/chat-tools.png` });
  await ask("چک‌لیست بازدید خانه");
  await page.getByLabel("سند و نام مالک").check();
});

await test("a card the model writes inside its own words becomes a real card", async (page) => {
  // Some models put the JSON in the text instead of calling the tool; the brackets must never show.
  await go(page, "/chat");
  const box = page.getByLabel("پیام به vahidi ai");
  await box.fill("برنامه خرید");
  await box.press("Enter");
  await button(page, "توقف پاسخ").waitFor();
  await button(page, "توقف پاسخ").waitFor({ state: "detached" });
  await see(page, "از هدف تا برنامه");
  await see(page, "بعد با هم متراژ ممکن را حساب می‌کنیم.");
  await see(page, "برای چیدن برنامه");
  // The reply is rendered as Markdown: bold and the list marker are structure, not literal characters.
  assert.equal(await page.locator("strong", { hasText: "برای چیدن برنامه" }).count(), 1);
  assert.equal(await page.getByText("**").count(), 0);
  assert.equal(await page.getByText("[[کارت").count(), 0);
  assert.equal(await page.getByText("kind").count(), 0);
  await page.screenshot({ path: `${SHOTS}/chat-inline-card.png` });
});

await test("speak in the chat: words are transcribed, the reply is written and read aloud", async (page) => {
  // Default engine now: the browser's own SpeechRecognition (faked here). The server STT must NOT be called.
  let transcribeCalls = 0;
  await page.route("**/api/transcribe", (route) => { transcribeCalls += 1; return route.fulfill({ status: 204 }); });
  // Keep TTS off the on-device engine so the fake device Persian voice reads the reply and window.spoken fills;
  // with a real AudioContext tiny-ava would read it inaudibly instead (measured: it does synthesize and plays).
  await page.route("**/models/tiny-tts/**", (route) => route.fulfill({ status: 404, body: "not installed" }));
  await page.addInitScript(fakeBrowserStt, "کدام محله به بودجه‌ام می‌خورد؟");
  await page.addInitScript(() => {
    window.spoken = [];
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        getVoices: () => [{ lang: "fa-IR" }],
        speak: (u) => {
          if (u.text) window.spoken.push(u.text);
          setTimeout(() => u.onend?.(), 50);
        },
        cancel() {},
      },
    });
  });
  await go(page, "/chat");
  const chatOnly = page.url();
  await button(page, "صحبت کن").click();
  await see(page, "محله‌ها با بودجهٔ تو");
  await button(page, "توقف پاسخ").waitFor({ state: "detached" });
  await page.waitForFunction(() => window.spoken.join(" ").includes("قدم بعدی"));
  assert.match(await page.evaluate(() => window.spoken.join(" ")), /تحلیل من/);
  assert.equal(new URL(page.url()).pathname, new URL(chatOnly).pathname);
  await button(page, "پخش صوتی").last().click();
  await page.waitForFunction(() => window.spoken.length > 2);
  assert.equal(transcribeCalls, 0, "the browser recognizer must answer without touching /api/transcribe");
});

await test("chat mic: a failing transcription server keeps the chat usable", async (page) => {
  // TinyASR sidecar down ⇒ /api/transcribe answers 502; the composer must recover, not wedge.
  await page.addInitScript(FAKE_AUDIO);
  await page.addInitScript(noBrowserStt);
  await stubSttModels(page);
  await page.route("**/api/transcribe", (route) => route.fulfill({ status: 502, json: { error: "transcribe failed" } }));
  await go(page, "/chat");
  await button(page, "صحبت کن").click();
  // Speech ends via the energy VAD (~2.5–4 s of fake frames), then the server fails.
  await see(page, "تبدیل صدا به متن ناموفق بود.");
  // The composer recovered: a typed message still goes out and the chat still answers.
  const box = page.getByLabel("پیام به vahidi ai");
  await box.fill("۴ میلیارد نقد دارم");
  await box.press("Enter");
  await see(page, "با عددی که گفتی");
  await button(page, "توقف پاسخ").waitFor({ state: "detached" });
});

await test("chat mic: on-device model missing and no server engine answers 204 — the honest toast, chat unharmed", async (page) => {
  // The Vercel case with no sidecar deployed: local STT can't load its model (404 above), the server
  // reports the engine is not configured; the user must be told plainly, not left with a wedged mic.
  await page.addInitScript(FAKE_AUDIO);
  await page.addInitScript(noBrowserStt);
  await stubSttModels(page);
  await page.route("**/api/transcribe", (route) => route.fulfill({ status: 204 }));
  await go(page, "/chat");
  await button(page, "صحبت کن").click();
  await see(page, "تبدیل صدا به متن روی سرور راه‌اندازی نشده است");
  const box = page.getByLabel("پیام به vahidi ai");
  await box.fill("سلام");
  await box.press("Enter");
  await see(page, "با عددی که گفتی");
  await button(page, "توقف پاسخ").waitFor({ state: "detached" });
});

await test("without Persian support in the browser: the voice is recorded, transcribed and the reply played", async (page) => {
  // Acts like Safari/Firefox with no Persian voice; the microphone is faked and our two voice routes are stand-ins.
  await page.addInitScript(FAKE_AUDIO);
  await page.addInitScript(noBrowserStt);
  await stubSttModels(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "vendor", { get: () => "Apple Computer, Inc." });
    Object.defineProperty(window, "speechSynthesis", { value: undefined });
  });
  let spoken = 0;
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { text: "کدام محله به بودجه‌ام می‌خورد؟" } }));
  await page.route("**/api/speech", (route) => {
    spoken += 1;
    // 0.1 s of silence as a real WAV file.
    const wav = Buffer.alloc(1644);
    wav.write("RIFF", 0);
    wav.writeUInt32LE(1636, 4);
    wav.write("WAVEfmt ", 8);
    [[16, 16], [24, 8000], [28, 16000], [40, 1600]].forEach(([at, value]) => wav.writeUInt32LE(value, at));
    [[20, 1], [22, 1], [32, 2], [34, 16]].forEach(([at, value]) => wav.writeUInt16LE(value, at));
    wav.write("data", 36);
    return route.fulfill({ contentType: "audio/wav", body: wav });
  });
  await go(page, "/chat");
  await button(page, "صحبت کن").click();
  await page.waitForTimeout(1_500); // let the fake microphone collect enough speech frames
  await button(page, "پایان صحبت و ارسال").click();
  await see(page, "محله‌ها با بودجهٔ تو");
  await button(page, "توقف پاسخ").waitFor({ state: "detached" });
  await button(page, "توقف صدا").waitFor({ state: "detached" });
  assert.ok(spoken > 0);
  assert.equal(await page.getByText("پخش صدای فارسی ممکن نشد").count(), 0);
});

await test("admin: separate shell; settings change the chat", async (page) => {
  await go(page, "/admin");
  assert.equal(await page.getByRole("navigation", { name: "ناوبری اصلی" }).count(), 0);
  const nav = page.getByRole("navigation", { name: "ناوبری مدیریت" });
  assert.equal(await nav.getByRole("link").count(), 15);
  await nav.getByRole("link", { name: "داشبورد" }).click();
  await page.waitForURL(/\/admin\/dashboard$/);
  await see(page, "داشبورد مدیریت vahidi ai");
  await nav.getByRole("link", { name: "سقف گفتگو" }).click();
  await page.getByLabel("تعداد پیام رایگان").fill("۱");
  await button(page, "ذخیرهٔ سقف چت").click();
  await see(page, "هشدار باید کمتر");
  await page.getByLabel("نمایش هشدار وقتی این تعداد پیام باقی مانده").fill("0");
  await button(page, "ذخیرهٔ سقف چت").click();
  await see(page, "ذخیره شد");
  await nav.getByRole("link", { name: "معرفی دوره", exact: true }).click();
  await page.getByLabel("عنوان کارت").fill("دورهٔ آزمایشی ادمین");
  await page.getByLabel("نشانی صفحهٔ خرید").fill("javascript:alert(1)");
  await button(page, "ذخیرهٔ معرفی دوره").click();
  await see(page, "باید با https شروع شود");
  await page.getByLabel("نشانی صفحهٔ خرید").fill("https://example.com/x");
  await button(page, "ذخیرهٔ معرفی دوره").click();
  await see(page, "ذخیره شد");
  await go(page, "/chat");
  await page.getByLabel("پیام به vahidi ai").fill("بودجه من");
  await page.getByLabel("پیام به vahidi ai").press("Enter");
  await see(page, "دورهٔ آزمایشی ادمین");
  assert.equal(await page.getByRole("link", { name: "خرید در سایت دوره" }).getAttribute("href"), "https://example.com/x");
  await see(page, "سهمیه رایگان تمام شد");
  // Put the product back the way it was, so the next run starts clean.
  const reset = await page.request.put(`${BASE}/api/admin/settings`, { data: DEFAULT_ADMIN });
  assert.equal(reset.ok(), true);
}, "desktop");

// Inside a real Telegram client the SDK is injected by Telegram; here we stub the exact
// surface the Mini App uses, before any page script runs, and check the host chrome wins.
await test("telegram mini app: native chrome, no sidebar, auto sign-in", async (page) => {
  await page.addInitScript(() => {
    const calls = [];
    window.__tgCalls = calls;
    window.Telegram = {
      WebApp: {
        initData: "e2e-demo-init-data",
        initDataUnsafe: { user: { id: 424242, first_name: "آزاده" }, start_param: "" },
        version: "8.0",
        platform: "tdesktop",
        colorScheme: "dark",
        themeParams: { bg_color: "#1b2e66", header_bg_color: "#1b2e66" },
        isExpanded: true,
        viewportHeight: 860,
        viewportStableHeight: 860,
        ready: () => calls.push("ready"),
        expand: () => calls.push("expand"),
        close: () => calls.push("close"),
        onEvent: () => {},
        offEvent: () => {},
        setHeaderColor: () => {},
        setBackgroundColor: () => {},
        BackButton: {
          isVisible: false,
          show() { this.isVisible = true; calls.push("back:show"); },
          hide() { this.isVisible = false; calls.push("back:hide"); },
          onClick() {},
          offClick() {},
        },
        MainButton: {
          isVisible: false,
          setText(text) { calls.push(`main:text:${text}`); },
          setParams() {},
          show() { calls.push("main:show"); },
          hide() { calls.push("main:hide"); },
          onClick() {},
          offClick() {},
          showProgress() {},
          hideProgress() {},
        },
        HapticFeedback: {
          impactOccurred: () => calls.push("haptic"),
          notificationOccurred: () => calls.push("haptic:notify"),
          selectionChanged: () => calls.push("haptic:selection"),
        },
      },
    };
  });
  await go(page, "/consult");
  await page.waitForSelector("form");
  const calls = await page.evaluate(() => window.__tgCalls);
  assert.ok(calls.includes("ready"), "ready() was called");
  assert.ok(calls.includes("expand"), "expand() was called");
  assert.ok(calls.includes("main:text:ثبت درخواست"), "MainButton was labelled");
  assert.ok(calls.includes("main:show"), "MainButton was shown");
  assert.ok(calls.includes("back:show"), "native BackButton was shown");
  assert.equal(await page.locator("aside").count(), 0, "the desktop sidebar stays hidden inside Telegram");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
  assert.equal(await page.getByRole("link", { name: "بازگشت" }).count(), 0, "the web back link is replaced");
  // With no bot token the server answers the initData with the demo session.
  await go(page, "/profile");
  await see(page, "وارد شده با تلگرام");
}, "desktop");

// Same idea for Bale: window.Bale.WebApp is stubbed before any page script runs.
// Bale has NO MainButton (its docs expose BackButton/SettingsButton only), so the
// consult form must keep its regular web submit button there.
await test("bale mini app: native chrome, no sidebar, no MainButton, guest without a token", async (page) => {
  await page.addInitScript(() => {
    const calls = [];
    window.__baleCalls = calls;
    window.Bale = {
      WebApp: {
        initData: "e2e-bale-init-data",
        initDataUnsafe: { user: { id: 777888, first_name: "آذین", username: "azin" } },
        version: "1.5",
        colorScheme: "dark",
        themeParams: { bg_color: "#1b2e66", header_bg_color: "#1b2e66", bottom_bar_bg_color: "#1b2e66" },
        isIframe: true,
        isMiniAppSupported: true,
        ready: () => calls.push("ready"),
        expand: () => calls.push("expand"),
        close: () => calls.push("close"),
        onEvent: () => {},
        offEvent: () => {},
        setHeaderColor: () => {},
        setBackgroundColor: () => {},
        BackButton: {
          isVisible: false,
          show() { this.isVisible = true; calls.push("back:show"); },
          hide() { this.isVisible = false; calls.push("back:hide"); },
          onClick() {},
          offClick() {},
        },
        HapticFeedback: {
          impactOccurred: () => calls.push("haptic"),
          notificationOccurred: () => {},
          selectionChanged: () => {},
        },
      },
    };
  });
  await go(page, "/consult");
  await page.waitForSelector("form");
  const calls = await page.evaluate(() => window.__baleCalls);
  assert.ok(calls.includes("ready"), "ready() was called");
  assert.ok(calls.includes("expand"), "expand() was called");
  assert.ok(calls.includes("back:show"), "native BackButton was shown");
  assert.ok(!calls.some((c) => String(c).startsWith("main:")), "Bale exposes no MainButton");
  assert.equal(await page.locator("aside").count(), 0, "the desktop sidebar stays hidden inside Bale");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
  assert.equal(await page.getByRole("button", { name: "ثبت درخواست", exact: true }).count(), 1, "the web submit button stays on Bale");
  // Without a Bale bot token the server refuses the handshake: the visitor stays a guest.
  await go(page, "/profile");
  await see(page, "کاربر مهمان");
}, "desktop");

await browser.close();
const relevant = problems.filter((p) => !p.includes("status of 404") && !p.includes("ERR_INTERNET_DISCONNECTED"));
if (relevant.length) console.log(`\nBrowser errors:\n${[...new Set(relevant)].join("\n")}`);
console.log(`\n${passed} passed, ${failed} failed, ${relevant.length} browser errors`);
process.exit(failed || relevant.length ? 1 : 0);
