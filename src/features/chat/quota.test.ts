import { describe, expect, it } from "vitest";
import { chatQuota } from "./quota";

describe("chatQuota", () => {
  it("counts down the free messages and stops at zero", () => {
    expect(chatQuota("free", 4, 5)).toMatchObject({ remaining: 1, exhausted: false });
    expect(chatQuota("free", 5, 5)).toMatchObject({ remaining: 0, exhausted: true });
    expect(chatQuota("free", 9, 5)).toMatchObject({ used: 5, remaining: 0 });
  });

  it("does not limit subscribers", () => {
    expect(chatQuota("plus", 100, 5)).toMatchObject({ limited: false, exhausted: false });
  });
});
