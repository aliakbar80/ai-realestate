import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

type Bytes = Uint8Array<ArrayBuffer>;

const WAV: Bytes = new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0]); // "RIFF"
const MP3: Bytes = new Uint8Array([73, 68, 51, 4, 0, 0, 0, 0]); // "ID3"

const ask = (text = "سلام، این یک آزمون است") =>
  POST(new Request("http://app.local/api/speech", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }));

const respond = (body: Bytes, init: ResponseInit = {}) => new Response(body, init);

describe("speech route", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.AI_API_KEY;
    delete process.env.AI_TTS_MODEL;
    delete process.env.AI_TTS_VOICE;
  });

  it("stays quiet when there is no key", async () => {
    expect((await ask()).status).toBe(204);
  });

  it("asks the OpenAI-compatible route for wav", async () => {
    process.env.AI_API_KEY = "sk-test";
    const fetchMock = vi.fn(async () => respond(WAV));
    vi.stubGlobal("fetch", fetchMock);

    const response = await ask();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("audio/wav");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.gapgpt.ir/v1/audio/speech");
    expect(JSON.parse(String(init.body))).toMatchObject({ model: "gemini-3.8-flash-tts", voice: "Charon", response_format: "wav" });
  });

  it("falls back to the second voice model, and trusts the bytes over the header", async () => {
    process.env.AI_API_KEY = "sk-test";
    process.env.AI_TTS_MODEL = "gemini-3.8-flash-tts";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(new Uint8Array(), { status: 404 }))
      .mockResolvedValueOnce(respond(MP3));
    vi.stubGlobal("fetch", fetchMock);

    const response = await ask();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("audio/mpeg");
    const models = fetchMock.mock.calls.map(([, init]) => JSON.parse(String((init as RequestInit).body)).model);
    expect(models).toEqual(["gemini-3.8-flash-tts", "gpt-4o-mini-tts"]);
  });

  it("says why it failed, so the test button can show it", async () => {
    process.env.AI_API_KEY = "sk-test";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("model not found", { status: 404 })));

    const response = await ask();
    expect(response.status).toBe(502);
    const body = (await response.json()) as { reason: string };
    expect(body.reason).toContain("404");
    expect(body.reason).toContain("model not found");
  });
});
