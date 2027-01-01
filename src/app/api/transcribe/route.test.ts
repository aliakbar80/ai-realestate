import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PCM_BYTES_PER_SECOND, PCM_CONTENT_TYPE } from "@/lib/speech/pcm";
import { POST } from "./route";

const ORIGINAL_URL = process.env.TINYASR_URL;
const ORIGINAL_KEY = process.env.AI_API_KEY;

beforeEach(() => {
  delete process.env.TINYASR_URL;
  delete process.env.AI_API_KEY;
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (ORIGINAL_URL === undefined) delete process.env.TINYASR_URL;
  else process.env.TINYASR_URL = ORIGINAL_URL;
  if (ORIGINAL_KEY === undefined) delete process.env.AI_API_KEY;
  else process.env.AI_API_KEY = ORIGINAL_KEY;
});

const audioRequest = (bytes: number, contentType = PCM_CONTENT_TYPE) =>
  new Request("http://localhost/api/transcribe", {
    method: "POST",
    headers: { "content-type": contentType },
    body: new Uint8Array(bytes),
  });

describe("POST /api/transcribe", () => {
  it("rejects non-PCM content types", async () => {
    const response = await POST(audioRequest(PCM_BYTES_PER_SECOND, "audio/webm"));
    expect(response.status).toBe(400);
  });

  it("rejects empty and sub-sample bodies", async () => {
    expect((await POST(audioRequest(0))).status).toBe(400);
    expect((await POST(audioRequest(2))).status).toBe(400);
  });

  it("rejects more than 60 s of audio", async () => {
    const response = await POST(audioRequest(PCM_BYTES_PER_SECOND * 60 + 4));
    expect(response.status).toBe(400);
  });

  it("answers 204 when TinyASR is disabled — never a silent Whisper fallback", async () => {
    process.env.TINYASR_URL = "";
    process.env.AI_API_KEY = "sk-must-not-be-used";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(audioRequest(PCM_BYTES_PER_SECOND));
    expect(response.status).toBe(204);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns the Persian text from the sidecar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ text: "قدرت خرید من" }), { status: 200 })),
    );
    const response = await POST(audioRequest(PCM_BYTES_PER_SECOND));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { text: string; engine: string; latencyMs: number };
    expect(body.text).toBe("قدرت خرید من");
    expect(body.engine).toBe("tinyasr");
    expect(typeof body.latencyMs).toBe("number");
  });

  it("answers 502 when the sidecar errors", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("boom", { status: 500 })));
    const response = await POST(audioRequest(PCM_BYTES_PER_SECOND));
    expect(response.status).toBe(502);
  });
});
