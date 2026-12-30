/**
 * Bale Mini App face of the shared initData validator (see init-data.ts).
 * The wire format and HMAC scheme are documented at docs.bale.ai/miniapp and
 * are identical to Telegram's; the Bale bot token is what separates the two.
 */
import type { MessengerUser } from "./init-data";

export { validateInitData } from "./init-data";
export type { MessengerInitData as BaleInitData, MessengerUser as BaleUser } from "./init-data";

/** Bale users have no last_name in WebAppUser; first_name, then @username, then a generic label. */
export function baleDisplayName(user: MessengerUser | null): string {
  if (!user) return "کاربر بله";
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
  return name || (user.username ? `@${user.username}` : "کاربر بله");
}
