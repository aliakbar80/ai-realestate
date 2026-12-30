import { z } from "zod";
import { HttpError, endpoint, json, readBody } from "@/server/http";
import { currentUser } from "@/server/session";
import { resolveConfig } from "@/server/env-config";
import { run } from "@/server/db";
import { signInWithMessenger, messengerSessionResponse } from "@/server/messenger-auth";

export const dynamic = "force-dynamic";

const body = z.object({ initData: z.string().max(8192).optional() }).strict();

/**
 * Two ways in:
 * - Real: the Mini App posts Telegram's raw `initData`; we verify it against the
 *   bot token (HMAC-SHA256 + freshness) and sign that person in, creating or
 *   linking their account. The token never leaves this file; initDataUnsafe is
 *   never read. Without a bot token the demo below is the honest fallback.
 * - Demo (no TELEGRAM_BOT_TOKEN): `TELEGRAM_DEMO=on` marks the current account
 *   as signed in without any proof — a placeholder for local demos only.
 */
export const POST = endpoint(async (request: Request) => {
  // The body is optional; a wrong one is simply "no initData".
  const { initData } = await readBody(request, body).catch(() => ({ initData: undefined }) as { initData?: string });
  const cfg = Object.fromEntries((await resolveConfig()).map((entry) => [entry.def.key, entry.value]));
  const botToken = cfg.TELEGRAM_BOT_TOKEN?.trim();

  if (botToken) {
    if (!initData) throw new HttpError(400, "این نسخه داخل تلگرام باز می‌شود؛ دادهٔ ورود تلگرام یافت نشد.");
    const maxAge = Number(cfg.TELEGRAM_AUTH_MAX_AGE ?? 24 * 60 * 60);
    const user = await signInWithMessenger("telegram", botToken, initData, Number.isFinite(maxAge) && maxAge > 0 ? maxAge : undefined);
    return json({ user: messengerSessionResponse(user) });
  }

  // --- Demo fallback: intentionally proofs nothing, and refuses when told to. ---
  if (cfg.TELEGRAM_DEMO === "off") throw new HttpError(501, "اتصال تلگرام پیکربندی نشده است.");
  const user = await currentUser();
  await run("UPDATE users SET kind = 'phone', name = ? WHERE id = ? AND phone IS NULL", ["نازنین", user.id]);
  return json({ user: { name: "نازنین", phone: null, signedIn: true } });
});
