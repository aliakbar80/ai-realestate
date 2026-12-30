import { HttpError } from "./http";
import { peekCurrentUserId } from "./session";

/**
 * One gate for every admin endpoint, enforced on the server:
 *   1. `ADMIN_TOKEN` set  → the bearer token must match (scripts, CI).
 *   2. `ADMIN_USER_IDS` set → the signed-in browser session's user id must be
 *      in the comma-separated list (real admin separation without a new login).
 *   3. Neither set → open, as the local demo always has been.
 * If only one of the two is set, the other channel is closed — a token cannot
 * be forged by a browser session, and a plain session is not a token.
 */
export async function requireAdmin(request: Request) {
  const token = process.env.ADMIN_TOKEN?.trim();
  const ids = (process.env.ADMIN_USER_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (!token && ids.length === 0) return; // demo/local, unchanged behaviour

  if (token && request.headers.get("authorization") === `Bearer ${token}`) return;
  if (ids.length > 0) {
    const id = await peekCurrentUserId();
    if (id && ids.includes(id)) return;
  }
  throw new HttpError(401, "برای این کار دسترسی مدیر لازم است.");
}
