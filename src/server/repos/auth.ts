import { randomInt } from "node:crypto";
import { one, run } from "../db";

/** A code is short-lived and can only be guessed a few times. */
export const CODE_TTL_MS = 5 * 60 * 1000;
export const MAX_TRIES = 5;

export async function issueCode(phone: string) {
  const code = String(randomInt(10000, 100000));
  const expiresAt = Date.now() + CODE_TTL_MS;
  await run(
    `INSERT INTO otp_codes (phone, code, expires_at, tries) VALUES (?, ?, ?, 0)
     ON CONFLICT(phone) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at, tries = 0`,
    [phone, code, expiresAt],
  );
  return { code, expiresAt };
}

export type VerifyResult = { ok: true } | { ok: false; reason: "missing" | "expired" | "invalid" | "locked" };

export async function verifyCode(phone: string, code: string): Promise<VerifyResult> {
  const row = await one<{ code: string; expires_at: number; tries: number }>(
    "SELECT code, expires_at, tries FROM otp_codes WHERE phone = ?",
    [phone],
  );
  if (!row) return { ok: false, reason: "missing" };
  if (Number(row.tries) >= MAX_TRIES) return { ok: false, reason: "locked" };
  if (Number(row.expires_at) < Date.now()) {
    await run("DELETE FROM otp_codes WHERE phone = ?", [phone]);
    return { ok: false, reason: "expired" };
  }
  if (row.code !== code) {
    await run("UPDATE otp_codes SET tries = tries + 1 WHERE phone = ?", [phone]);
    return { ok: false, reason: "invalid" };
  }
  await run("DELETE FROM otp_codes WHERE phone = ?", [phone]);
  return { ok: true };
}
