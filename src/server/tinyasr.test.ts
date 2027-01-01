import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PCM_BYTES_PER_SECOND, PCM_CONTENT_TYPE } from "@/lib/speech/pcm";
import { resetTinyasrHealthCache, tinyasrHealth, tinyasrUrl, transcribeWithTinyasr } from "./tinyasr";

const ORIGINAL_URL = process.env.TINYASR_URL;

beforeEach(() => {
  resetTinyasrHealthCache();
  delete process.env.TINYASR_URL;
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (ORIGINAL_URL === undefined) delete process.env.TINYASR_URL;
  else process.env.TINYASR_URL = ORIGINAL_URL;
  resetTinyasrHealthCache();
});

describe("tinyasrUrl", () => {
  it("defaults to the local sidecar", () => {
    expect(tinyasrUrl()).toBe("http://127.0.0.1:8731");
  });

  it("an empty string disables the engine", () => {
    process.env.TINYASR_URL = "   ";
    expect(tinyasrUrl()).toBeNull();
  });

  it("strips trailing slashes", () => {
    process.env.TINYASR_URL = "http://engine.internal:9000/";
    expect(tinyasrUrl()).toBe("http://engine.internal:9000");
  });
});

describe("transcribeWithTinyasr", () => {
  const pcm = Buffer.alloc(PCM_BYTES_PER_SECOND, 1); // 1 s of audio

  it("returns null without calling fetch when the engine is disabled", async () => {
    process.env.TINYASR_URL = "";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await transcribeWithTinyasr(pcm)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the raw PCM and returns trimmed text", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ text: "  سلام  " }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const text = await transcribeWithTinyasr(pcm, "fa");
    expect(text).toBe("سلام");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:8731/transcribe?lang=fa");
    expect((init.headers as Record<string, string>)["content-type"]).toBe(PCM_CONTENT_TYPE);
    expect(init.method).toBe("POST");
  });

  it("throws on sidecar errors so the route can answer 502", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("boom", { status: 500 })));
    await expect(transcribeWithTinyasr(pcm)).rejects.toThrow("tinyasr 500");
  });

  it("returns the empty string for a silent clip (not an error)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ text: "" }), { status: 200 })));
    expect(await transcribeWithTinyasr(pcm)).toBe("");
  });
});

describe("tinyasrHealth", () => {
  it("reports ok=false when disabled, without fetching", async () => {
    process.env.TINYASR_URL = "";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await tinyasrHealth()).toEqual({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("parses a healthy sidecar and caches it briefly", async () => {
    const body = { ok: true, version: 10, languages: ["fa"], vad: true };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await tinyasrHealth()).toEqual(body);
    expect(await tinyasrHealth()).toEqual(body);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports ok=false when the sidecar is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("connection refused"))));
    expect(await tinyasrHealth()).toEqual({ ok: false });
  });
});
