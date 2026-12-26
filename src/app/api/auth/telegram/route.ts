import { HttpError, endpoint, json } from "@/server/http";
import { getDb } from "@/server/db";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

/** No bot is connected: this only marks the current account as signed in, for the demo. */
export const POST = endpoint(async () => {
  if (process.env.TELEGRAM_DEMO === "off") throw new HttpError(501, "اتصال تلگرام پیکربندی نشده است.");
  const user = await currentUser();
  getDb().prepare("UPDATE users SET kind = 'phone', name = ? WHERE id = ? AND phone IS NULL").run("نازنین", user.id);
  return json({ user: { name: "نازنین", phone: null, signedIn: true } });
});
