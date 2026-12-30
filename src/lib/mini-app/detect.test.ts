import { describe, expect, it } from "vitest";
import { detectPlatform, sdkCandidates } from "./detect";

const tg = (initData: string) => ({ telegram: { WebApp: { initData } } });
const bale = (initData: string) => ({ bale: { WebApp: { initData } } });

describe("detectPlatform", () => {
  it("reports telegram only when its SDK carries a non-empty initData", () => {
    expect(detectPlatform(tg("a=b"))).toBe("telegram");
    expect(detectPlatform(tg(""))).toBeNull();
    expect(detectPlatform(tg(""))).toBeNull(); // SDK present but useless: still plain web
    expect(detectPlatform({ telegram: { WebApp: null } })).toBeNull();
  });

  it("reports bale only when its SDK carries a non-empty initData", () => {
    expect(detectPlatform(bale("a=b"))).toBe("bale");
    expect(detectPlatform(bale(""))).toBeNull();
    expect(detectPlatform({ bale: null })).toBeNull();
  });

  it("with both SDKs present, telegram wins — deterministic, and such a page does not ship both anyway", () => {
    expect(detectPlatform({ ...tg("t=1"), ...bale("b=1") })).toBe("telegram");
  });

  it("returns null for an ordinary browser", () => {
    expect(detectPlatform({})).toBeNull();
  });
});

describe("sdkCandidates", () => {
  const empty = { userAgent: "", referrer: "", hash: "", search: "" };

  it("looks for the telegram sdk from a telegram UA or referrer", () => {
    expect(sdkCandidates({ ...empty, userAgent: "Telegram-Android/10.14" })).toEqual(["telegram"]);
    expect(sdkCandidates({ ...empty, referrer: "https://web.telegram.org/" })).toEqual(["telegram"]);
  });

  it("looks for the bale sdk from bale.ai referrers", () => {
    expect(sdkCandidates({ ...empty, referrer: "https://web.bale.ai/" })).toEqual(["bale"]);
    expect(sdkCandidates({ ...empty, referrer: "https://ble.ir/" })).toEqual(["bale"]);
  });

  it("stays quiet for a plain website", () => {
    expect(sdkCandidates(empty)).toEqual([]);
    expect(sdkCandidates({ ...empty, userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/120" })).toEqual([]);
  });
});
