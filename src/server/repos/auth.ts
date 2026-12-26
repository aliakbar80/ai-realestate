import { randomInt } from "node:crypto";
import { getDb } from "../db";

/** A code is short-lived and can only be guessed a few times. */
export const CODE_TTL_MS = 5 * 60 * 1000;
export const MAX_TRIES = 5;

export function issueCode(phone: string) {
  const code = String(randomInt(10000, 100000));
  const expiresAt = Date.now() + CODE_TTL_MS;
  getDb()
    .prepare(
      `INSERT INTO otp_codes (phone, code, expires_at, tries) VALUES (?, ?, ?, 0)
       ON CONFLICT(phone) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at, tries = 0`,
    )
    .run(phone, code, expiresAt);
  return { code, expiresAt };
}

export type VerifyResult = { ok: true } | { ok: false; reason: "missing" | "expired" | "invalid" | "locked" };

export function verifyCode(phone: string, code: string): VerifyResult {
  const db = getDb();
  const row = db.prepare("SELECT code, expires_at, tries FROM otp_codes WHERE phone = ?").get(phone) as
    | { code: string; expires_at: number; tries: number }
    | undefined;
  if (!row) return { ok: false, reason: "missing" };
  if (row.tries >= MAX_TRIES) return { ok: false, reason: "locked" };
  if (row.expires_at < Date.now()) {
    db.prepare("DELETE FROM otp_codes WHERE phone = ?").run(phone);
    return { ok: false, reason: "expired" };
  }
  if (row.code !== code) {
    db.prepare("UPDATE otp_codes SET tries = tries + 1 WHERE phone = ?").run(phone);
    return { ok: false, reason: "invalid" };
  }
  db.prepare("DELETE FROM otp_codes WHERE phone = ?").run(phone);
  return { ok: true };
}
