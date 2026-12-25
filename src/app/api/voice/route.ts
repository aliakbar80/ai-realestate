/**
 * What the voice page can do on this server, without any secret in the answer.
 * The browser writes speech down for free in Chrome and Edge; elsewhere the server needs a key.
 */
export function GET() {
  const configured = Boolean(process.env.AI_API_KEY);
  const edge = (process.env.TTS_PROVIDER || "edge").toLowerCase() === "edge";
  return Response.json(
    {
      stt: configured,
      tts: edge || configured || Boolean(process.env.TTSMAKER_API_KEY),
      // Shown by the «تست صدا» button so a wrong model name is easy to see.
      ttsModel: configured ? process.env.AI_TTS_MODEL || "gemini-3.8-flash-tts" : null,
      // Which service reads the reply aloud, so the sound check can say it.
      ttsProvider: edge ? "edge" : process.env.TTSMAKER_API_KEY ? "ttsmaker" : configured ? "gapgpt" : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
