import { z } from "zod";
import { endpoint, json, readBody } from "@/server/http";
import { requireAdmin } from "@/server/admin-guard";
import { peekCurrentUserId } from "@/server/session";
import { deleteOverride, envList, masterKey, setOverride } from "@/server/env-config";

export const dynamic = "force-dynamic";

const actor = async () => (await peekCurrentUserId()) ?? (process.env.ADMIN_TOKEN ? "token" : "demo/local");

/** The allowlisted environment keys — secrets arrive as booleans, never as strings. */
export const GET = endpoint(async (request: Request) => {
  await requireAdmin(request);
  return json({ masterKeyConfigured: Boolean(masterKey()), keys: await envList() });
});

export const PUT = endpoint(async (request: Request) => {
  await requireAdmin(request);
  const body = await readBody(request, z.object({ key: z.string().min(1).max(64), value: z.string().min(1).max(2000) }));
  await setOverride(body.key, body.value, await actor());
  return json({ ok: true });
});

export const DELETE = endpoint(async (request: Request) => {
  await requireAdmin(request);
  const body = await readBody(request, z.object({ key: z.string().min(1).max(64) }));
  await deleteOverride(body.key, await actor());
  return json({ ok: true });
});
