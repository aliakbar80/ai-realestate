import { endpoint, json } from "@/server/http";
import { listAreas } from "@/server/repos/catalog";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => json({ areas: await listAreas() }));
