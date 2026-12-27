import { endpoint, json } from "@/server/http";
import { deleteUser, getPreferences, getProfile, getUsage } from "@/server/repos/users";
import { currentUser, signOut } from "@/server/session";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => {
  const user = await currentUser();
  const [profile, preferences, usage] = await Promise.all([getProfile(user.id), getPreferences(user.id), getUsage(user.id)]);
  return json({
    user: { id: user.id, name: user.name, phone: user.phone, signedIn: user.kind !== "guest" },
    profile,
    preferences,
    usage,
  });
});

/** Deletes the account and everything written under it. */
export const DELETE = endpoint(async () => {
  const user = await currentUser();
  await deleteUser(user.id);
  await signOut();
  return json({ ok: true });
});
