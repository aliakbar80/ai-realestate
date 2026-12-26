import { getDb } from "@/server/db";
import { endpoint, json } from "@/server/http";

export const dynamic = "force-dynamic";

/** Liveness for the app and the database it ships with. */
export const GET = endpoint(() => {
  const row = getDb().prepare("SELECT count(*) AS users FROM users").get() as { users: number };
  return json({ ok: true, database: "sqlite", users: row.users, time: new Date().toISOString() });
});
