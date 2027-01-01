import { describe, expect, it } from "vitest";
import { speakTinyTts, TinyTtsError } from "./tiny-tts";

describe("speakTinyTts", () => {
  it("rejects empty and whitespace-only input before touching the browser", async () => {
    await expect(speakTinyTts("")).rejects.toMatchObject({ kind: "empty", name: "TinyTtsError" });
    await expect(speakTinyTts("   \n  ")).rejects.toMatchObject({ kind: "empty" });
  });

  it("throws a typed error the UI can distinguish from crashes", async () => {
    const error = await speakTinyTts("").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TinyTtsError);
  });
});
