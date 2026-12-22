import { describe, expect, it } from "vitest";
import { DEMO_PROFILE } from "@/mocks/seed";
import { areaRange, calculateBuyingPower } from "./buying-power";

describe("calculateBuyingPower", () => {
  it("matches the Figma sample scenario (5B assets → 3.5B power)", () => {
    const result = calculateBuyingPower(DEMO_PROFILE);
    expect(result.totalAssets).toBe(5_000_000_000);
    expect(result.usable).toBe(4_000_000_000);
    expect(result.power).toBe(3_500_000_000);
  });

  it("never counts more convertible than owned and never goes negative", () => {
    const result = calculateBuyingPower({ ...DEMO_PROFILE, cash: 0, gold: 100, currency: 0, convertible: 999 });
    expect(result.usable).toBe(100);
    expect(result.power).toBe(0);
  });

  it("adds a loan only when selected", () => {
    expect(calculateBuyingPower({ ...DEMO_PROFILE, loanAmount: 500_000_000 }).power).toBe(3_500_000_000);
    expect(calculateBuyingPower({ ...DEMO_PROFILE, loan: "loan", loanAmount: 500_000_000 }).power).toBe(4_000_000_000);
  });

  it("derives an area range from a price band", () => {
    expect(areaRange(3_500_000_000, 78_000_000, 85_000_000)).toEqual({ min: 41, max: 44 });
  });
});
