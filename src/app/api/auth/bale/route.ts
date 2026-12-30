import { z } from "zod";
import { HttpError, endpoint, json, readBody } from "@/server/http";
import { currentUser } from "@/server/session";
import { resolveConfig } from "@/server/env-config";
import { run } from "@/server/db";
import { signInWithMessenger, messengerSessionResponse } from "@/server/messenger-auth";

export const dynamic = "force-dynamic";

const body = z.object({ initData: z.string().max(8192).optional() }).strict();

/**
 * Bale Mini App sign-in. Unlike the Telegram route there is NO implicit demo:
 * without BALE_BOT_TOKEN this endpoint answers 501 unless BALE_DEMO=on is set
 * explicitly. With the token set, only a correctly signed initData is accepted
 * (docs.bale.ai/miniapp: HMAC-SHA256 with key HMAC("WebAppData", bot_token)),
 * checked for freshness via auth_date. initDataUnsafe is never read.
 */
export const POST = endpoint(async (request: Request) => {
  const { initData } = await readBody(request, body).catch(() => ({ initData: undefined }) as { initData?: string });
  const cfg = Object.fromEntries((await resolveConfig()).map((entry) => [entry.def.key, entry.value]));
  const botToken = cfg.BALE_BOT_TOKEN?.trim();

  if (botToken) {
    if (!initData) throw new HttpError(400, "این نسخه داخل بله باز می‌شود؛ دادهٔ ورود بله یافت نشد.");
    const maxAge = Number(cfg.BALE_AUTH_MAX_AGE ?? 24 * 60 * 60);
    const user = await signInWithMessenger("bale", botToken, initData, Number.isFinite(maxAge) && maxAge > 0 ? maxAge : undefined);
    return json({ user: messengerSessionResponse(user) });
  }

  // --- Explicit demo only; a real Bale deployment must set BALE_BOT_TOKEN. ---
  if (cfg.BALE_DEMO === "on") {
    const user = await currentUser();
    await run("UPDATE users SET kind = 'phone', name = ? WHERE id = ? AND phone IS NULL", ["کاربر بله", user.id]);
    return json({ user: { name: "کاربر بله", phone: null, signedIn: true } });
  }
  throw new HttpError(501, "اتصال بله پیکربندی نشده است.");
});
