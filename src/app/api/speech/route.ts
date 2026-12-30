import { z } from "zod";
import { resolveConfig } from "@/server/env-config";

const Body = z.object({ text: z.string().min(1).max(600) });

interface Attempt {
  model: string;
  voice: string;
}

/**
 * GapGPT speaks through the OpenAI-compatible `/audio/speech` route: Gemini TTS there takes a
 * voice name like «Charon», and `gpt-4o-mini-tts` works as a second try. Both read Persian text.
 */
type Config = Record<string, string | undefined>;

const attempts = (cfg: Config): Attempt[] => {
  const main = { model: cfg.AI_TTS_MODEL || "gemini-3.8-flash-tts", voice: cfg.AI_TTS_VOICE || "Charon" };
  const fallback = { model: cfg.AI_TTS_FALLBACK_MODEL || "gpt-4o-mini-tts", voice: cfg.AI_TTS_FALLBACK_VOICE || "alloy" };
  return fallback.model === main.model ? [main] : [main, fallback];
};

/** The provider may ignore `response_format`, so the type is read from the bytes themselves. */
function audioType(bytes: Uint8Array) {
  const head = String.fromCharCode(...bytes.subarray(0, 4));
  if (head === "RIFF") return "audio/wav";
  if (head === "OggS") return "audio/ogg";
  if (head === "fLaC") return "audio/flac";
  if (head.startsWith("ID3")) return "audio/mpeg";
  if (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0) return "audio/mpeg";
  return "audio/wav";
}

/* ---------- Edge TTS: Microsoft's free read-aloud voices, no key ---------- */

/** Edge's Persian neural voices are free to use, but the service is unofficial and may change. */
async function edgeClip(text: string, signal: AbortSignal, voice: string) {
  const { EdgeTTS } = await import("@andresaya/edge-tts");
  const tts = new EdgeTTS({ timeout: 12_000 });
  const { audio } = await tts.generate(text, voice, { signal, timeout: 12_000 });
  const bytes = new Uint8Array(audio);
  if (!bytes.length) throw new Error("edge: empty audio");
  return bytes;
}

/* ---------- TTSMaker: strong Persian voices, but a Pro plan is required ---------- */

const TTSMAKER = "https://api.ttsmaker.com/v2";
let ttsmakerVoiceCache: { forKey: string; voice: number } | null = null;

interface TtsmakerOrder {
  error_code?: number;
  error_summary?: string;
  msg?: string;
  audio_download_url?: string;
  audio_download_backup_url?: string;
  voices_detailed_list?: { id: number; language?: string; name?: string }[];
}

const ttsmakerError = (data: TtsmakerOrder) => `ttsmaker ${data.error_summary || data.msg || data.error_code}`;

/** The first Persian voice of the account, so only the key has to be set. */
async function ttsmakerVoiceId(key: string, configured?: string) {
  if (configured) {
    const parsed = Number(configured);
    if (!Number.isInteger(parsed) || parsed <= 0) throw new Error("ttsmaker: TTSMAKER_VOICE_ID is not a positive number");
    return parsed;
  }
  if (ttsmakerVoiceCache?.forKey === key) return ttsmakerVoiceCache.voice;
  const response = await fetch(`${TTSMAKER}/get-voice-list?language=fa&api_key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(15_000) });
  const data = (await response.json()) as TtsmakerOrder;
  if (data.error_code !== 0) throw new Error(ttsmakerError(data));
  const voice = data.voices_detailed_list?.find((v) => (v.language ?? "fa") === "fa") ?? data.voices_detailed_list?.[0];
  if (!voice) throw new Error("ttsmaker: no Persian voice in the account");
  ttsmakerVoiceCache = { forKey: key, voice: voice.id };
  return voice.id;
}

/** TTSMaker answers with a temporary file URL, so the audio is fetched here and streamed through. */
async function ttsmakerClip(text: string, key: string, signal: AbortSignal, configuredVoiceId?: string) {
  const voiceId = await ttsmakerVoiceId(key, configuredVoiceId);
  const order = await fetch(`${TTSMAKER}/create-tts-order`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
    body: JSON.stringify({ api_key: key, text, voice_id: voiceId, audio_format: "mp3", audio_high_quality: 1 }),
  });
  const data = (await order.json()) as TtsmakerOrder;
  const url = data.audio_download_url ?? data.audio_download_backup_url;
  if (data.error_code !== 0 || !url) throw new Error(ttsmakerError(data));
  const audio = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!audio.ok) throw new Error(`ttsmaker file ${audio.status}`);
  const bytes = new Uint8Array(await audio.arrayBuffer());
  if (!bytes.length) throw new Error("ttsmaker: empty audio");
  return bytes;
}

/** Persian text-to-speech for devices without a Persian voice. Paid per use. */
export async function POST(request: Request) {
  // Panel overrides (encrypted in the database) win over the environment, per key.
  const cfg = Object.fromEntries((await resolveConfig()).map((entry) => [entry.def.key, entry.value]));
  const apiKey = cfg.AI_API_KEY;
  // Edge speaks for free by default; another provider can be chosen on purpose.
  const edge = (cfg.TTS_PROVIDER || "edge").toLowerCase() === "edge";
  // Not an error for the browser: the reply just stays text.
  if (!edge && !apiKey && !cfg.TTSMAKER_API_KEY) return new Response(null, { status: 204 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid request" }, { status: 400 });

  const base = (cfg.AI_BASE_URL || "https://api.gapgpt.ir/v1").replace(/\/$/, "");
  const errors: string[] = [];
  const gapgptKey = apiKey;

  // The free voice first: Microsoft's Persian read-aloud voices need no key.
  if (edge) {
    try {
      const bytes = await edgeClip(body.data.text, request.signal, cfg.EDGE_TTS_VOICE || "fa-IR-DilaraNeural");
      return new Response(bytes, { headers: { "Content-Type": audioType(bytes), "Cache-Control": "no-store" } });
    } catch (error) {
      if (request.signal.aborted) return new Response(null, { status: 499 });
      errors.push(error instanceof Error ? error.message : String(error));
      console.error("edge voice failed, trying the next:", errors.at(-1));
    }
  }

  // TTSMaker next, when it is configured: its Persian voices are the most natural.
  const ttsmakerKey = cfg.TTSMAKER_API_KEY;
  if (ttsmakerKey) {
    try {
      const bytes = await ttsmakerClip(body.data.text, ttsmakerKey, request.signal, cfg.TTSMAKER_VOICE_ID);
      return new Response(bytes, { headers: { "Content-Type": audioType(bytes), "Cache-Control": "no-store" } });
    } catch (error) {
      if (request.signal.aborted) return new Response(null, { status: 499 });
      errors.push(error instanceof Error ? error.message : String(error));
      console.error("ttsmaker failed, trying the next voice:", errors.at(-1));
    }
  }
  for (const attempt of gapgptKey ? attempts(cfg) : []) {
    try {
      const response = await fetch(`${base}/audio/speech`, {
        method: "POST",
        headers: { Authorization: `Bearer ${gapgptKey}`, "Content-Type": "application/json" },
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]),
        body: JSON.stringify({ model: attempt.model, voice: attempt.voice, input: body.data.text, response_format: "wav" }),
      });
      if (!response.ok) throw new Error(`${attempt.model} ${response.status}: ${(await response.text()).slice(0, 160)}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!bytes.length) throw new Error(`${attempt.model}: empty audio`);
      return new Response(bytes, { headers: { "Content-Type": audioType(bytes), "Cache-Control": "no-store" } });
    } catch (error) {
      if (request.signal.aborted) break;
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (!request.signal.aborted) console.error("speech request failed:", errors.join(" | "));
  // The reason goes back so the «تست صدا» button can say what is wrong.
  return Response.json({ error: "speech failed", reason: errors.join(" | ").slice(0, 300) }, { status: 502 });
}
