import { endpoint, json } from "@/server/http";
import { requireAdmin } from "@/server/admin-guard";
import { getAdminStats, getAdminLists, getAdminAiInfo, getPlanDistribution } from "@/server/repos/admin-stats";
import { databaseInfo } from "@/server/db";

export const dynamic = "force-dynamic";

/** The admin dashboard's numbers — straight from the database, never cached. */
export const GET = endpoint(async (request: Request) => {
  await requireAdmin(request);
  const [stats, lists, db, plans, ai] = await Promise.all([getAdminStats(), getAdminLists(), databaseInfo(), getPlanDistribution(), getAdminAiInfo()]);
  return json({ stats, lists, db, ai, plans });
});
