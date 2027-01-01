import { transcribeWithTinyasr } from "@/server/tinyasr";
import { PCM_BYTES_PER_SECOND, PCM_CONTENT_TYPE } from "@/lib/speech/pcm";
import { isValidPcm, PCM_MAX_SECONDS } from "@/lib/speech/pcm";

/** 60 s of 16 kHz mono float32 is ~3.84 MB; cap a bit above that. */
const MAX_BYTES = PCM_BYTES_PER_SECOND * PCM_MAX_SECONDS + 1024;

/**
 * Persian speech-to-text. The only engine is TinyASR running on this machine
 * (Telegram's open-source on-device recognizer + Silero VAD) — no external service,
 * no key. When the sidecar is disabled (TINYASR_URL="") or unreachable the answer is
 * 204 so the client says "not set up"; when it answers with an error the answer is 502.
 */
export async function POST(request: Request) {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (type !== PCM_CONTENT_TYPE) {
    return Response.json({ error: `expected ${PCM_CONTENT_TYPE}` }, { status: 400 });
  }
  const buffer = Buffer.from(await request.arrayBuffer());
  if (!isValidPcm(buffer.byteLength) || buffer.byteLength > MAX_BYTES) {
    return Response.json({ error: "invalid audio" }, { status: 400 });
  }

  const started = Date.now();
  try {
    const text = await transcribeWithTinyasr(buffer, "fa", request.signal);
    if (text === null) return new Response(null, { status: 204 });
    return Response.json({ text, engine: "tinyasr", latencyMs: Date.now() - started });
  } catch (error) {
    if (!request.signal.aborted) {
      console.error("tinyasr request failed:", error instanceof Error ? error.message : error);
    }
    return Response.json({ error: "transcribe failed" }, { status: 502 });
  }
}
