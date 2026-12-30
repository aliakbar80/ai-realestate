import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { validateInitData } from "./init-data";
import { baleDisplayName } from "./bale";
import { telegramDisplayName } from "./telegram";

const BALE_BOT = "777:bale-bot-token";
const TG_BOT = "888:telegram-bot-token";
const NOW = 1_767_600_000_000;
const fresh = (offsetSeconds = 0) => String(Math.floor(NOW / 1000) + offsetSeconds);
const userField = JSON.stringify({ id: 555000111, first_name: "آذین", username: "azin", photo_url: "https://example.com/p.jpg" });

function sign(fields: Record<string, string>, token: string): string {
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const dataCheck = Object.entries(fields)
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join("\n");
  const hash = createHmac("sha256", secret).update(dataCheck).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

describe("bale initData validation (docs.bale.ai/miniapp)", () => {
  it("accepts a correctly signed payload with the Bale token", () => {
    const raw = sign({ auth_date: fresh(), query_id: "BALE-Q1", user: userField, chat_type: "private" }, BALE_BOT);
    const result = validateInitData(raw, BALE_BOT, 3600, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.user?.id).toBe(555000111);
      expect(result.data.user?.photo_url).toBe("https://example.com/p.jpg");
      expect(result.data.queryId).toBe("BALE-Q1");
    }
  });

  it("refuses data signed for the Telegram bot — one token per platform", () => {
    const telegramSigned = sign({ auth_date: fresh(), user: userField }, TG_BOT);
    const result = validateInitData(telegramSigned, BALE_BOT, 3600, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("bad-signature");
  });

  it("refuses Bale-signed data checked against the Telegram token", () => {
    const baleSigned = sign({ auth_date: fresh(), user: userField }, BALE_BOT);
    const result = validateInitData(baleSigned, TG_BOT, 3600, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("bad-signature");
  });

  it("enforces freshness of auth_date", () => {
    const stale = sign({ auth_date: fresh(-7200), user: userField }, BALE_BOT);
    const result = validateInitData(stale, BALE_BOT, 3600, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("expired");
  });
});

describe("messenger display names", () => {
  it("bale: first_name, then @username, then a generic label (no last_name in WebAppUser)", () => {
    expect(baleDisplayName({ id: 1, first_name: "آذین" })).toBe("آذین");
    expect(baleDisplayName({ id: 1, first_name: " ", username: "azin" })).toBe("@azin");
    expect(baleDisplayName(null)).toBe("کاربر بله");
  });

  it("telegram: full name, then @username, then a generic label", () => {
    expect(telegramDisplayName({ id: 1, first_name: "آذین", last_name: "ترابی" })).toBe("آذین ترابی");
    expect(telegramDisplayName({ id: 1, first_name: " ", username: "azin" })).toBe("@azin");
    expect(telegramDisplayName(null)).toBe("کاربر تلگرام");
  });
});
