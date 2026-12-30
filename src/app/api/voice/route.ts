import { resolveConfig } from "@/server/env-config";

/**
 * What the voice page can do on this server, without any secret in the answer.
 * The browser writes speech down for free in Chrome and Edge; elsewhere the server needs a key.
 */
export async function GET() {
  const cfg = Object.fromEntries((await resolveConfig()).map((entry) => [entry.def.key, entry.value]));
  const configured = Boolean(cfg.AI_API_KEY);
  const edge = (cfg.TTS_PROVIDER || "edge").toLowerCase() === "edge";
  return Response.json(
    {
      stt: configured,
      tts: edge || configured || Boolean(cfg.TTSMAKER_API_KEY),
      // Shown by the «تست صدا» button so a wrong model name is easy to see.
      ttsModel: configured ? cfg.AI_TTS_MODEL || "gemini-3.8-flash-tts" : null,
      // Which service reads the reply aloud, so the sound check can say it.
      ttsProvider: edge ? "edge" : cfg.TTSMAKER_API_KEY ? "ttsmaker" : configured ? "gapgpt" : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
