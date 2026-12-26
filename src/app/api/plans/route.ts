import { endpoint, json } from "@/server/http";
import { listPlans } from "@/server/repos/catalog";

export const dynamic = "force-dynamic";

export const GET = endpoint(() => json({ plans: listPlans() }));
