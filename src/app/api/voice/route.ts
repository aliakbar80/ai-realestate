import { resolveConfig } from "@/server/env-config";
import { tinyasrHealth } from "@/server/tinyasr";

/**
 * What the voice page can do on this server, without any secret in the answer.
 * Speech-to-text: the local TinyASR sidecar (the only engine; no key).
 * Read-aloud: device voices, Edge (free), or the configured TTS providers.
 */
export async function GET() {
  const cfg = Object.fromEntries((await resolveConfig()).map((entry) => [entry.def.key, entry.value]));
  const configured = Boolean(cfg.AI_API_KEY);
  const edge = (cfg.TTS_PROVIDER || "edge").toLowerCase() === "edge";
  const tinyasr = await tinyasrHealth().catch(() => ({ ok: false }));
  return Response.json(
    {
      stt: tinyasr.ok,
      sttEngine: tinyasr.ok ? "tinyasr" : null,
      tts: edge || configured || Boolean(cfg.TTSMAKER_API_KEY),
      // Shown by the «تست صدا» button so a wrong model name is easy to see.
      ttsModel: configured ? cfg.AI_TTS_MODEL || "gemini-3.8-flash-tts" : null,
      // Which service reads the reply aloud, so the sound check can say it.
      ttsProvider: edge ? "edge" : cfg.TTSMAKER_API_KEY ? "ttsmaker" : configured ? "gapgpt" : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
