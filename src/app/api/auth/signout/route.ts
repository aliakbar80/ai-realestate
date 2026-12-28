import { endpoint, json } from "@/server/http";
import { currentUser, signOut } from "@/server/session";

export const dynamic = "force-dynamic";

/** Signs out without deleting anything: the next visit starts a fresh guest. */
export const POST = endpoint(async () => {
  const user = await currentUser();
  await signOut();
  return json({ ok: true, user: { id: user.id, signedIn: false } });
});
