/**
 * Shared validation for messenger Mini App `initData` strings.
 *
 * Telegram and Bale use the SAME wire format and the SAME HMAC scheme (Bale's
 * docs.bale.ai/miniapp pseudo-code mirrors Telegram exactly):
 *   secret_key  = HMAC_SHA256(key = "WebAppData", msg = bot_token)
 *   data_check  = every key=value pair except `hash`, sorted by key, joined by \n
 *   signature   = hex(HMAC_SHA256(key = secret_key, msg = data_check))
 * plus an `auth_date` freshness check. The platforms stay separate in practice
 * because the bot tokens are different secrets — a Telegram-signed string never
 * validates against the Bale token, and vice versa.
 *
 * initDataUnsafe on the client is never trusted — everything here comes from
 * the raw string.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export interface MessengerUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  photo_url?: string;
  allows_write_to_pm?: boolean;
}

export interface MessengerInitData {
  user: MessengerUser | null;
  authDate: number;
  queryId: string | null;
  /** The start_param / tgWebAppStartParam payload, when the mini app was deep-linked. */
  startParam: string | null;
  /** Raw fields, for anything the schema above does not model. */
  fields: Record<string, string>;
}

export type ValidateResult =
  | { ok: true; data: MessengerInitData }
  | { ok: false; reason: "malformed" | "missing-hash" | "bad-signature" | "expired" | "too-old" | "not-a-number" };

/** 24 hours by default; Mini Apps re-sign on every launch. */
export const DEFAULT_MAX_AGE_SECONDS = 24 * 60 * 60;

export function validateInitData(raw: string, botToken: string, maxAgeSeconds = DEFAULT_MAX_AGE_SECONDS, now = Date.now()): ValidateResult {
  if (!raw || typeof raw !== "string") return { ok: false, reason: "malformed" };
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return { ok: false, reason: "malformed" };
  }
  const hash = params.get("hash");
  if (!hash) return { ok: false, reason: "missing-hash" };

  const lines: string[] = [];
  const fields: Record<string, string> = {};
  for (const [key, value] of params) {
    if (key === "hash") continue;
    fields[key] = value;
    lines.push(`${key}=${value}`);
  }
  lines.sort();
  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", secretKey).update(lines.join("\n")).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(hash, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, reason: "bad-signature" };

  const authDateRaw = fields.auth_date;
  if (!authDateRaw || !/^\d+$/.test(authDateRaw)) return { ok: false, reason: "not-a-number" };
  const authDate = Number(authDateRaw);
  // Refuse data signed in the future or older than `maxAgeSeconds`.
  if (authDate * 1000 > now + 60_000 || now - authDate * 1000 > maxAgeSeconds * 1000) return { ok: false, reason: "expired" };

  let user: MessengerUser | null = null;
  if (fields.user) {
    try {
      const parsed = JSON.parse(fields.user) as MessengerUser;
      if (parsed && typeof parsed.id === "number" && typeof parsed.first_name === "string") user = parsed;
    } catch {
      return { ok: false, reason: "malformed" };
    }
  }
  return { ok: true, data: { user, authDate, queryId: fields.query_id ?? null, startParam: fields.start_param ?? null, fields } };
}
