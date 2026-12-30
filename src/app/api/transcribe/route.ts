import OpenAI, { toFile } from "openai";
import { resolveConfig } from "@/server/env-config";

const MAX_BYTES = 3 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4", "audio/mpeg": "mp3", "audio/wav": "wav" };

/** Persian speech-to-text for browsers that can't do it themselves. Paid per minute. */
export async function POST(request: Request) {
  const cfg = Object.fromEntries((await resolveConfig()).map((entry) => [entry.def.key, entry.value]));
  const apiKey = cfg.AI_API_KEY;
  if (!apiKey) return new Response(null, { status: 204 });
  const type = request.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
  const extension = EXTENSIONS[type];
  if (!extension || Number(request.headers.get("content-length")) > MAX_BYTES) return Response.json({ error: "invalid audio" }, { status: 400 });
  const audio = await request.arrayBuffer();
  if (!audio.byteLength || audio.byteLength > MAX_BYTES) return Response.json({ error: "invalid audio" }, { status: 400 });

  const client = new OpenAI({ apiKey, baseURL: cfg.AI_BASE_URL || "https://api.gapgpt.ir/v1", timeout: 30_000, maxRetries: 0 });
  try {
    const result = await client.audio.transcriptions.create(
      { file: await toFile(audio, `speech.${extension}`, { type }), model: cfg.AI_STT_MODEL || "gapgpt/whisper-1", language: "fa" },
      { signal: request.signal },
    );
    return Response.json({ text: result.text.trim() });
  } catch (error) {
    if (!request.signal.aborted) console.error("transcribe request failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "transcribe failed" }, { status: 502 });
  }
}
