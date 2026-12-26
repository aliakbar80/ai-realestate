import { endpoint, json } from "@/server/http";
import { signOut } from "@/server/session";

export const dynamic = "force-dynamic";

export const POST = endpoint(async () => {
  await signOut();
  return json({ ok: true });
});
