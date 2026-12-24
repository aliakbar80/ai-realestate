import { describe, expect, it } from "vitest";
import { takeSentences } from "./sentences";

describe("takeSentences", () => {
  it("waits for a full sentence and keeps decimals together", () => {
    expect(takeSentences("سقف خرید ۳.۵ میلیارد است", 5)).toEqual({ ready: [], rest: "سقف خرید ۳.۵ میلیارد است" });
    expect(takeSentences("اول سلسبیل. بعد جیحون", 5)).toEqual({ ready: ["اول سلسبیل."], rest: " بعد جیحون" });
  });

  it("cuts very long text so the voice doesn't stall", () => {
    const { ready, rest } = takeSentences("کلمه ".repeat(50), 5, 100);
    expect(ready.length).toBeGreaterThan(1);
    expect(rest.length).toBeLessThanOrEqual(100);
  });
});
