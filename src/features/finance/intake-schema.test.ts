import { describe, expect, it } from "vitest";
import { DEMO_PROFILE } from "@/mocks/seed";
import { intakeSchema, profileToValues, valuesToProfile } from "./intake-schema";

describe("intakeSchema", () => {
  it("round-trips a profile", () => {
    const values = intakeSchema.parse(profileToValues(DEMO_PROFILE));
    expect(valuesToProfile(values)).toEqual(DEMO_PROFILE);
  });

  it("accepts Persian digits", () => {
    const values = intakeSchema.parse({ ...profileToValues(DEMO_PROFILE), cash: "۳۰۰۰" });
    expect(valuesToProfile(values).cash).toBe(3_000_000_000);
  });

  it("rejects impossible input", () => {
    const base = profileToValues(DEMO_PROFILE);
    expect(intakeSchema.safeParse({ ...base, convertible: "5000" }).success).toBe(false);
    expect(intakeSchema.safeParse({ ...base, areaMax: "20" }).success).toBe(false);
    expect(intakeSchema.safeParse({ ...base, cash: "abc" }).success).toBe(false);
    expect(intakeSchema.safeParse({ ...base, loan: "loan", loanAmount: "" }).success).toBe(false);
  });
});
