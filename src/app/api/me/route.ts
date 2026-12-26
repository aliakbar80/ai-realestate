import { endpoint, json } from "@/server/http";
import { deleteUser, getPreferences, getProfile, getUsage } from "@/server/repos/users";
import { currentUser, signOut } from "@/server/session";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => {
  const user = await currentUser();
  return json({
    user: { id: user.id, name: user.name, phone: user.phone, signedIn: user.kind !== "guest" },
    profile: getProfile(user.id),
    preferences: getPreferences(user.id),
    usage: getUsage(user.id),
  });
});

/** Deletes the account and everything written under it. */
export const DELETE = endpoint(async () => {
  const user = await currentUser();
  deleteUser(user.id);
  await signOut();
  return json({ ok: true });
});
