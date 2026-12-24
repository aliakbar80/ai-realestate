import { z } from "zod";
import { toPlayable } from "@/lib/speech/wav";

const Body = z.object({ text: z.string().min(1).max(600) });

interface Generated {
  candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[];
}

/** Persian text-to-speech (Gemini TTS) for devices without a Persian voice. Paid per use. */
export async function POST(request: Request) {
  const apiKey = process.env.AI_API_KEY;
  // Not an error for the browser: the reply just stays text.
  if (!apiKey) return new Response(null, { status: 204 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid request" }, { status: 400 });

  const base = (process.env.AI_BASE_URL || "https://api.gapgpt.ir/v1").replace(/\/$/, "");
  const model = process.env.AI_TTS_MODEL || "gemini-3.8-flash-tts";
  try {
    const response = await fetch(`${base}/models/${model}:generateContent`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]),
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Say cheerfully: ${body.data.text}` }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: process.env.AI_TTS_VOICE || "Kore" } } },
        },
      }),
    });
    if (!response.ok) throw new Error(`${response.status} ${(await response.text()).slice(0, 200)}`);
    const audio = ((await response.json()) as Generated).candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData;
    if (!audio?.data) throw new Error("no audio in the response");
    const clip = toPlayable(Buffer.from(audio.data, "base64"), audio.mimeType);
    return new Response(clip.bytes, { headers: { "Content-Type": clip.type, "Cache-Control": "no-store" } });
  } catch (error) {
    if (!request.signal.aborted) console.error("speech request failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "speech failed" }, { status: 502 });
  }
}
