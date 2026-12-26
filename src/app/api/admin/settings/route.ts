import { endpoint, json, readBody } from "@/server/http";
import { getAdminSettings, saveAdminSettings } from "@/server/repos/admin";
import { adminSchema } from "@/server/schemas";
import { HttpError } from "@/server/http";

export const dynamic = "force-dynamic";

/** Open in the demo; set `ADMIN_TOKEN` and every call must carry it as a bearer token. */
function guard(request: Request) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return;
  if (request.headers.get("authorization") !== `Bearer ${token}`) throw new HttpError(401, "برای این کار دسترسی مدیر لازم است.");
}

export const GET = endpoint(async (request: Request) => {
  guard(request);
  return json(getAdminSettings());
});

export const PUT = endpoint(async (request: Request) => {
  guard(request);
  const patch = await readBody(request, adminSchema);
  return json(saveAdminSettings(patch));
});
