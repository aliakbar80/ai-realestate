/**
 * The one place the "messenger Mini App posts its raw initData" flow lives.
 * Used by both /api/auth/telegram and /api/auth/bale — the only differences
 * are the platform, the bot token and the display-name fallback.
 *
 * Security contract (both platforms):
 * - The raw initData string is verified with the platform's bot token and an
 *   HMAC-SHA256; nothing from initDataUnsafe is ever read here.
 * - Identity is the verified messenger id mapped to `users.telegram_id` /
 *   `users.bale_id`. Accounts are never merged by name or phone.
 * - One messenger id maps to one Vahidi AI account, forever (unique index).
 */
import { randomUUID } from "node:crypto";
import { HttpError } from "./http";
import { currentUser, switchSession } from "./session";
import {
  attachBale,
  attachTelegram,
  createUser,
  findUser,
  findUserByBaleId,
  findUserByTelegramId,
  type UserRow,
} from "./repos/users";
import { validateInitData, DEFAULT_MAX_AGE_SECONDS } from "./init-data";
import { telegramDisplayName } from "./telegram";
import { baleDisplayName } from "./bale";

export type MessengerPlatform = "telegram" | "bale";

const LABEL: Record<MessengerPlatform, string> = { telegram: "تلگرام", bale: "بله" };

export async function signInWithMessenger(platform: MessengerPlatform, botToken: string, initData: string, maxAgeSeconds?: number): Promise<UserRow> {
  const result = validateInitData(initData, botToken, maxAgeSeconds ?? DEFAULT_MAX_AGE_SECONDS);
  if (!result.ok) {
    const message = result.reason === "expired" ? `ورود ${LABEL[platform]} منقضی شده؛ Mini App را دوباره باز کن.` : `اعتبارسنجی ${LABEL[platform]} ناموفق بود.`;
    throw new HttpError(401, message);
  }
  if (!result.data.user) throw new HttpError(401, `دادهٔ کاربر ${LABEL[platform]} در دادهٔ ورود نیست.`);

  const messengerId = String(result.data.user.id);
  const name = platform === "telegram" ? telegramDisplayName(result.data.user) : baleDisplayName(result.data.user);
  const me = await currentUser();
  const find = platform === "telegram" ? findUserByTelegramId : findUserByBaleId;
  const attach = platform === "telegram" ? attachTelegram : attachBale;

  // The same messenger account always lands on the same Vahidi AI account, on
  // every device. Matching is by the verified id only — never by name/phone.
  // (Reaching attach() implies find() found nothing for this id, so an
  // "already-linked" answer always means the session carries a *different* id.)
  const linked = await find(messengerId);
  if (linked) {
    if (linked.id !== me.id) await switchSession(linked.id);
    return linked;
  }
  const attached = await attach(me.id, messengerId, name);
  if (attached.status === "taken") {
    // Raced with another sign-in of the same messenger account: that account wins.
    await switchSession(attached.user.id);
    return attached.user;
  }
  if (attached.status === "already-linked") {
    // This session already carries a different messenger id: this one gets its
    // own fresh account rather than silently stealing the existing link.
    const fresh = await createUser(randomUUID(), platform === "telegram" ? { telegram: { id: messengerId, name } } : { bale: { id: messengerId, name } });
    await switchSession(fresh.id);
    return fresh;
  }
  return (await findUser(me.id))!;
}

/** Wrap a DB user in the session response shape the client already understands. */
export function messengerSessionResponse(user: UserRow) {
  return { name: user.name, phone: user.phone, signedIn: true as const };
}
