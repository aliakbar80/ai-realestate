import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

/** Edge TTS is the free voice; the network call is replaced by a switch the tests can set. */
const edge = vi.hoisted(() => ({ audio: new Uint8Array([0xff, 0xfb, 0x90, 0x00]), error: null as Error | null, voices: [] as string[] }));

vi.mock("@andresaya/edge-tts", () => ({
  EdgeTTS: class {
    async generate(_text: string, voice: string) {
      edge.voices.push(voice);
      if (edge.error) throw edge.error;
      return { audio: edge.audio, format: "mp3" };
    }
  },
}));

type Bytes = Uint8Array<ArrayBuffer>;

const WAV: Bytes = new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0]); // "RIFF"
const MP3: Bytes = new Uint8Array([73, 68, 51, 4, 0, 0, 0, 0]); // "ID3"

const ask = (text = "سلام، این یک آزمون است") =>
  POST(new Request("http://app.local/api/speech", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }));

const respond = (body: Bytes, init: ResponseInit = {}) => new Response(body, init);

describe("speech route", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    edge.error = null;
    edge.voices = [];
    delete process.env.AI_API_KEY;
    delete process.env.AI_TTS_MODEL;
    delete process.env.AI_TTS_VOICE;
    delete process.env.TTSMAKER_API_KEY;
    delete process.env.TTSMAKER_VOICE_ID;
    delete process.env.TTS_PROVIDER;
    delete process.env.EDGE_TTS_VOICE;
  });

  it("speaks through the free Edge voice when no key is configured", async () => {
    const response = await ask();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(edge.voices).toEqual(["fa-IR-DilaraNeural"]);
  });

  it("follows EDGE_TTS_VOICE", async () => {
    process.env.EDGE_TTS_VOICE = "fa-IR-FaridNeural";
    expect((await ask()).status).toBe(200);
    expect(edge.voices).toEqual(["fa-IR-FaridNeural"]);
  });

  it("stays quiet only when every provider is off", async () => {
    process.env.TTS_PROVIDER = "off";
    expect((await ask()).status).toBe(204);
    expect(edge.voices).toEqual([]);
  });

  it("skips Edge when another provider is chosen", async () => {
    process.env.TTS_PROVIDER = "gapgpt";
    process.env.AI_API_KEY = "sk-test";
    vi.stubGlobal("fetch", vi.fn(async () => respond(WAV)));
    expect((await ask()).status).toBe(200);
    expect(edge.voices).toEqual([]);
  });

  it("asks the OpenAI-compatible route for wav when Edge is down", async () => {
    edge.error = new Error("edge down");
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
    edge.error = new Error("edge down");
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

  it("reads through TTSMaker when its key is set, and follows the temporary file", async () => {
    process.env.TTS_PROVIDER = "gapgpt";
    process.env.TTSMAKER_API_KEY = "tk-test";
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("get-voice-list")) return Response.json({ error_code: 0, voices_detailed_list: [{ id: 777, language: "fa" }] });
      if (String(url).includes("create-tts-order")) return Response.json({ error_code: 0, audio_download_url: "https://files.test/a.mp3" });
      if (String(url).startsWith("https://files.test/")) return respond(MP3);
      throw new Error(`unexpected ${url} ${init?.method}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await ask();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("audio/mpeg");
    const order = fetchMock.mock.calls.find(([url]) => String(url).includes("create-tts-order"));
    expect(JSON.parse(String(order?.[1]?.body))).toMatchObject({ voice_id: 777, audio_format: "mp3" });
  });

  it("falls back to GapGPT when TTSMaker refuses", async () => {
    process.env.TTS_PROVIDER = "gapgpt";
    process.env.TTSMAKER_API_KEY = "tk-test";
    process.env.TTSMAKER_VOICE_ID = "777";
    process.env.AI_API_KEY = "sk-test";
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (String(url).includes("create-tts-order")) return Response.json({ error_code: -1, error_summary: "API_KEY_VERIFICATION_ERROR" });
      return respond(WAV);
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await ask();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("audio/wav");
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/audio/speech"))).toBe(true);
  });

  it("still answers when only TTSMaker is configured", async () => {
    process.env.TTS_PROVIDER = "gapgpt";
    process.env.TTSMAKER_API_KEY = "tk-test";
    process.env.TTSMAKER_VOICE_ID = "777";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, _init?: RequestInit) =>
        String(url).includes("create-tts-order") ? Response.json({ error_code: 0, audio_download_url: "https://files.test/a.mp3" }) : respond(MP3),
      ),
    );
    expect((await ask()).status).toBe(200);
  });

  it("says why it failed, so the test button can show it", async () => {
    edge.error = new Error("edge 403");
    process.env.AI_API_KEY = "sk-test";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("model not found", { status: 404 })));

    const response = await ask();
    expect(response.status).toBe(502);
    const body = (await response.json()) as { reason: string };
    expect(body.reason).toContain("edge 403");
    expect(body.reason).toContain("model not found");
  });
});
