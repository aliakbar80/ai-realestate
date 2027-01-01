import OpenAI from "openai";
import { z } from "zod";
import { endpoint, json, readBody } from "@/server/http";
import { requireAdmin } from "@/server/admin-guard";
import { peekCurrentUserId } from "@/server/session";
import { envList, masterKeyState, panelConfigEnabled, resolveConfig } from "@/server/env-config";
import { tinyasrHealth } from "@/server/tinyasr";
import { logAdminAction } from "@/server/repos/audit";

export const dynamic = "force-dynamic";

const actor = async () => (await peekCurrentUserId()) ?? (process.env.ADMIN_TOKEN ? "token" : "demo/local");

/** The model-related subset of the environment — same storage, curated view. */
const MODEL_KEYS = new Set([
  "AI_API_KEY",
  "AI_BASE_URL",
  "AI_MODEL",
  "AI_FALLBACK_MODEL",
  "TTS_PROVIDER",
  "EDGE_TTS_VOICE",
  "AI_TTS_MODEL",
  "AI_TTS_VOICE",
  "AI_TTS_FALLBACK_MODEL",
  "AI_TTS_FALLBACK_VOICE",
  "TTSMAKER_API_KEY",
  "TTSMAKER_VOICE_ID",
]);

export const GET = endpoint(async (request: Request) => {
  await requireAdmin(request);
  const keys = (await envList()).filter((item) => MODEL_KEYS.has(item.key));
  const state = await masterKeyState();
  return json({ masterKeyConfigured: Boolean(state), masterKeySource: state?.source ?? null, overridesEnabled: await panelConfigEnabled(), keys });
});

const scrub = (text: string) => text.replace(/Bearer\s+\S+/gi, "Bearer ***").replace(/sk-[\w-]+/gi, "sk-***").slice(0, 300);

/** GPT-5/6 refuse `max_tokens`; same capability rule as the chat path. */
const probeTuning = (model: string) =>
  /^gpt-[56]/.test(model) ? { max_completion_tokens: 8, reasoning_effort: "none" as const } : { max_tokens: 8 };

export const POST = endpoint(async (request: Request) => {
  await requireAdmin(request);
  const { action } = await readBody(request, z.object({ action: z.enum(["test-text", "test-tts", "test-stt", "list-models"]) }));
  const cfg = Object.fromEntries((await resolveConfig()).map((entry) => [entry.def.key, entry.value]));
  const actorId = await actor();
  await logAdminAction(actorId, "admin.config.test", { action });

  if (action === "list-models") {
    // The account's REAL model list, straight from the provider — not a suggestion.
    if (!cfg.AI_API_KEY) return json({ ok: false, message: "کلید سرویس هوش مصنوعی تنظیم نشده." });
    try {
      const client = new OpenAI({ apiKey: cfg.AI_API_KEY, baseURL: cfg.AI_BASE_URL || "https://api.gapgpt.ir/v1", timeout: 30_000, maxRetries: 0 });
      const page = await client.models.list();
      const models = (page.data ?? []).map((model) => model.id).sort();
      return json({ ok: true, count: models.length, models: models.slice(0, 500) });
    } catch (error) {
      return json({ ok: false, message: scrub(error instanceof Error ? error.message : String(error)) });
    }
  }

  if (action === "test-stt") {
    const started = Date.now();
    const health = await tinyasrHealth().catch(() => ({ ok: false as const }));
    if (!health.ok) return json({ ok: false, message: "سایدکار TinyASR بالا نیست (یا TINYASR_URL خالی است). نصب: scripts/tinyasr-install.sh؛ صفحهٔ «گفتگوی صوتی» برای تست با صدای واقعی.", latencyMs: Date.now() - started });
    return json({ ok: true, engine: "tinyasr", version: health.version ?? null, languages: health.languages ?? null, vad: health.vad ?? null, latencyMs: Date.now() - started, message: "موتور TinyASR بالاست؛ مدل فارسی و Silero VAD بارگذاری شده‌اند. تبدیل صدا را با صفحهٔ «گفتگوی صوتی» تأیید کن." });
  }

  if (action === "test-text") {
    if (!cfg.AI_API_KEY) return json({ ok: false, message: "کلید سرویس هوش مصنوعی تنظیم نشده؛ از این صفحه یا /admin/env بگذار." });
    const client = new OpenAI({ apiKey: cfg.AI_API_KEY, baseURL: cfg.AI_BASE_URL || "https://api.gapgpt.ir/v1", timeout: 45_000, maxRetries: 0 });
    const candidates = [cfg.AI_MODEL || "gpt-6-luna", cfg.AI_FALLBACK_MODEL || "gapgpt/deepseek-v4.1-flash"].filter((value, index, all) => all.indexOf(value) === index);
    const attempts: { model: string; ok: boolean; latencyMs: number; error?: string }[] = [];
    for (const model of candidates) {
      const started = Date.now();
      try {
        await client.chat.completions.create({ model, messages: [{ role: "user", content: "فقط عدد ۲ را جواب بده." }], ...probeTuning(model) } as never);
        attempts.push({ model, ok: true, latencyMs: Date.now() - started });
        return json({ ok: true, tested: model, latencyMs: Date.now() - started, attempts });
      } catch (error) {
        attempts.push({ model, ok: false, latencyMs: Date.now() - started, error: scrub(error instanceof Error ? error.message : String(error)) });
      }
    }
    return json({ ok: false, message: "هیچ‌کدام از مدل‌ها پاسخ ندادند؛ جزئیات در attempts است.", attempts });
  }

  // action === "test-tts"
  const provider = (cfg.TTS_PROVIDER || "edge").toLowerCase();
  if (provider === "off") return json({ ok: false, skipped: true, message: "TTS_PROVIDER=off؛ خواندن پاسخ با صدا خاموش است." });
  const started = Date.now();

  if (provider === "edge") {
    try {
      const { EdgeTTS } = await import("@andresaya/edge-tts");
      const voice = cfg.EDGE_TTS_VOICE || "fa-IR-DilaraNeural";
      const tts = new EdgeTTS({ timeout: 12_000 });
      const { audio } = await tts.generate("سلام", voice, { timeout: 12_000 });
      return json({ ok: true, provider: "edge", voice, bytes: audio.length, latencyMs: Date.now() - started });
    } catch (error) {
      return json({ ok: false, provider: "edge", message: scrub(error instanceof Error ? error.message : String(error)), latencyMs: Date.now() - started });
    }
  }

  if (provider === "ttsmaker") {
    if (!cfg.TTSMAKER_API_KEY) return json({ ok: false, provider: "ttsmaker", message: "کلید TTSMaker تنظیم نشده." });
    try {
      // Free check only: validates the key and lists the account's voices; does not spend characters.
      const response = await fetch(`https://api.ttsmaker.com/v2/get-voice-list?language=fa&api_key=${encodeURIComponent(cfg.TTSMAKER_API_KEY)}`, { signal: AbortSignal.timeout(15_000) });
      const data = (await response.json()) as { error_code?: number; error_summary?: string; voices_detailed_list?: unknown[] };
      if (data.error_code !== 0) return json({ ok: false, provider: "ttsmaker", message: scrub(data.error_summary ?? `error_code ${data.error_code}`) });
      return json({ ok: true, provider: "ttsmaker", voices: data.voices_detailed_list?.length ?? 0, message: "کلید معتبر است و فهرست صداها خوانده شد (بدون هزینه). تست شنیداری: صفحهٔ گفتگوی صوتی.", latencyMs: Date.now() - started });
    } catch (error) {
      return json({ ok: false, provider: "ttsmaker", message: scrub(error instanceof Error ? error.message : String(error)), latencyMs: Date.now() - started });
    }
  }

  // gapgpt / OpenAI-compatible TTS
  if (!cfg.AI_API_KEY) return json({ ok: false, provider: "gapgpt", message: "کلید سرویس هوش مصنوعی تنظیم نشده." });
  const base = (cfg.AI_BASE_URL || "https://api.gapgpt.ir/v1").replace(/\/$/, "");
  const model = cfg.AI_TTS_MODEL || "gemini-3.8-flash-tts";
  const voice = cfg.AI_TTS_VOICE || "Charon";
  try {
    const response = await fetch(`${base}/audio/speech`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.AI_API_KEY}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({ model, voice, input: "سلام", response_format: "wav" }),
    });
    if (!response.ok) return json({ ok: false, provider: "gapgpt", model, message: `${response.status}: ${scrub(await response.text())}`, latencyMs: Date.now() - started });
    const bytes = (await response.arrayBuffer()).byteLength;
    return json({ ok: true, provider: "gapgpt", model, voice, bytes, latencyMs: Date.now() - started });
  } catch (error) {
    return json({ ok: false, provider: "gapgpt", model, message: scrub(error instanceof Error ? error.message : String(error)), latencyMs: Date.now() - started });
  }
});
