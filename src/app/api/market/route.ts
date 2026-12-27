import { endpoint, json } from "@/server/http";
import { listMarketRates } from "@/server/repos/catalog";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => json({ rates: await listMarketRates() }));
