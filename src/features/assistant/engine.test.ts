import { describe, expect, it } from "vitest";
import { DEMO_PROFILE } from "@/mocks/seed";
import { detectIntent, matchAreas, scenarioBlock } from "./engine";

describe("assistant engine", () => {
  it("routes a question to the right calculation", () => {
    expect(detectIntent("کدام محله به بودجه‌ام می‌خورد؟")).toBe("areas");
    expect(detectIntent("۵ میلیارد دارم، بخشی طلاست")).toBe("power");
    expect(detectIntent("طلا را نگه دارم یا ملک بخرم؟")).toBe("market");
  });

  it("puts affordable areas first and flags a budget that is too small", () => {
    const areas = matchAreas(3_500_000_000, 45);
    expect(areas.map((a) => a.fits)).toEqual([...areas.map((a) => a.fits)].sort((a, b) => Number(b) - Number(a)));
    expect(matchAreas(1_000_000_000, 45).every((a) => !a.fits)).toBe(true);
  });

  it("never reports less buying power for converting more", () => {
    const powers = scenarioBlock(DEMO_PROFILE).rows.map((r) => r.power);
    expect(powers).toEqual([...powers].sort((a, b) => a - b));
  });
});
