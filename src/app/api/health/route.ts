import { databaseInfo, one } from "@/server/db";
import { endpoint, json } from "@/server/http";

export const dynamic = "force-dynamic";

/** Liveness for the app and the database it ships with. */
export const GET = endpoint(async () => {
  const database = await databaseInfo();
  if (database.engine === "unavailable") return json({ ok: false, database, time: new Date().toISOString() }, { status: 503 });
  const row = await one<{ users: number }>("SELECT count(*) AS users FROM users");
  return json({ ok: true, database, users: Number(row?.users ?? 0), time: new Date().toISOString() });
});
