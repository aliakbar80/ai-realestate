/**
 * Telegram Mini App face of the shared initData validator (see init-data.ts).
 * Kept as a named module so the Telegram route and its tests read naturally.
 */
import type { MessengerUser } from "./init-data";

export { DEFAULT_MAX_AGE_SECONDS, validateInitData } from "./init-data";
export type { MessengerInitData as TelegramInitData, MessengerUser as TelegramUser, ValidateResult } from "./init-data";

/** The display name to attach to the account; Telegram names are user-chosen, never merged across accounts. */
export function telegramDisplayName(user: MessengerUser | null): string {
  if (!user) return "کاربر تلگرام";
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
  return name || (user.username ? `@${user.username}` : "کاربر تلگرام");
}
