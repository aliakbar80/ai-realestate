import { endpoint, json, readBody } from "@/server/http";
import { getAdminSettings, saveAdminSettings } from "@/server/repos/admin";
import { adminSchema } from "@/server/schemas";
import { requireAdmin } from "@/server/admin-guard";
import { peekCurrentUserId } from "@/server/session";

export const dynamic = "force-dynamic";

const guard = (request: Request) => requireAdmin(request);

export const GET = endpoint(async (request: Request) => {
  await guard(request);
  return json(await getAdminSettings());
});

export const PUT = endpoint(async (request: Request) => {
  await guard(request);
  const patch = await readBody(request, adminSchema);
  const actor = (await peekCurrentUserId()) ?? (process.env.ADMIN_TOKEN ? "token" : "demo/local");
  return json(await saveAdminSettings(patch, actor));
});
