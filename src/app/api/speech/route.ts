import { z } from "zod";

const Body = z.object({ text: z.string().min(1).max(600) });

interface Attempt {
  model: string;
  voice: string;
}

/**
 * GapGPT speaks through the OpenAI-compatible `/audio/speech` route: Gemini TTS there takes a
 * voice name like «Charon», and `gpt-4o-mini-tts` works as a second try. Both read Persian text.
 */
const attempts = (): Attempt[] => {
  const main = { model: process.env.AI_TTS_MODEL || "gemini-3.8-flash-tts", voice: process.env.AI_TTS_VOICE || "Charon" };
  const fallback = { model: process.env.AI_TTS_FALLBACK_MODEL || "gpt-4o-mini-tts", voice: process.env.AI_TTS_FALLBACK_VOICE || "alloy" };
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

/** Persian text-to-speech for devices without a Persian voice. Paid per use. */
export async function POST(request: Request) {
  const apiKey = process.env.AI_API_KEY;
  // Not an error for the browser: the reply just stays text.
  if (!apiKey) return new Response(null, { status: 204 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid request" }, { status: 400 });

  const base = (process.env.AI_BASE_URL || "https://api.gapgpt.ir/v1").replace(/\/$/, "");
  const errors: string[] = [];
  for (const attempt of attempts()) {
    try {
      const response = await fetch(`${base}/audio/speech`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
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
