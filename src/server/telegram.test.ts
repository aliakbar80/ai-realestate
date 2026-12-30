import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { telegramDisplayName, validateInitData } from "./telegram";

const BOT = "123456:test-token-for-tests";
const NOW = 1_767_600_000_000; // 2026-12-22, fixed so freshness is deterministic
const fresh = (offsetSeconds = 0) => String(Math.floor(NOW / 1000) + offsetSeconds);
const userField = JSON.stringify({ id: 4242, first_name: "آزاده", last_name: "ترابی", username: "azadeh" });

/** Signs fields exactly the way Telegram does (sorted key=value, HMAC with WebAppData key). */
function sign(fields: Record<string, string>, token = BOT): string {
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const dataCheck = Object.entries(fields)
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join("\n");
  const hash = createHmac("sha256", secret).update(dataCheck).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

describe("validateInitData", () => {
  it("accepts a correctly signed payload and reads the user", () => {
    const raw = sign({ auth_date: fresh(), query_id: "QID123", user: userField });
    const result = validateInitData(raw, BOT, 3600, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.user?.id).toBe(4242);
      expect(result.data.user?.first_name).toBe("آزاده");
      expect(result.data.queryId).toBe("QID123");
      expect(result.data.authDate).toBe(Math.floor(NOW / 1000));
    }
  });

  it("rejects a tampered signature", () => {
    const raw = sign({ auth_date: fresh(), user: userField });
    const flipped = raw.slice(0, -1) + (raw.endsWith("a") ? "b" : "a");
    const result = validateInitData(flipped, BOT, 3600, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("bad-signature");
  });

  it("rejects a payload signed by a different bot token", () => {
    const raw = sign({ auth_date: fresh(), user: userField }, "999999:someone-elses-token");
    const result = validateInitData(raw, BOT, 3600, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("bad-signature");
  });

  it("rejects data without a hash", () => {
    const result = validateInitData(new URLSearchParams({ auth_date: fresh() }).toString(), BOT, 3600, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("missing-hash");
  });

  it("rejects expired data even when the signature is valid", () => {
    const raw = sign({ auth_date: fresh(-2 * 24 * 3600), user: userField });
    const result = validateInitData(raw, BOT, 3600, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("expired");
  });

  it("rejects data signed in the future", () => {
    const raw = sign({ auth_date: fresh(2 * 3600), user: userField });
    const result = validateInitData(raw, BOT, 3600, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("expired");
  });

  it("rejects a non-numeric auth_date", () => {
    // A real Telegram client never sends this, but a hand-rolled payload signed with
    // a leaked token could: the signature passes and the freshness check must not.
    const raw = sign({ auth_date: "abc", user: userField });
    const result = validateInitData(raw, BOT, 3600, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("not-a-number");
  });

  it("rejects input that is not a query string at all", () => {
    expect(validateInitData("", BOT, 3600, NOW).ok).toBe(false);
    expect(validateInitData("not valid init data", BOT, 3600, NOW).ok).toBe(false);
  });

  it("keeps the account usable when the payload is signed but carries no user", () => {
    const raw = sign({ auth_date: fresh(), query_id: "Q1" });
    const result = validateInitData(raw, BOT, 3600, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.user).toBeNull();
  });
});

describe("telegramDisplayName", () => {
  it("prefers the full name, then the username, then a generic label", () => {
    expect(telegramDisplayName({ id: 1, first_name: "آزاده", last_name: "ترابی" })).toBe("آزاده ترابی");
    expect(telegramDisplayName({ id: 1, first_name: " ", username: "azadeh" })).toBe("@azadeh");
    expect(telegramDisplayName(null)).toBe("کاربر تلگرام");
  });
});
