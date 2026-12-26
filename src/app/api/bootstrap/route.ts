import { endpoint, json } from "@/server/http";
import { getCatalog } from "@/server/repos/catalog";
import { getAdminSettings } from "@/server/repos/admin";
import { listConversations } from "@/server/repos/conversations";
import { getLibrary, getPreferences, getProfile, getUsage } from "@/server/repos/users";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

/**
 * Everything one screen needs to start: who you are, your money profile, the
 * library, the history and the content. One call, so a fresh browser has the
 * whole app in one round trip.
 */
export const GET = endpoint(async () => {
  const user = await currentUser();
  return json({
    user: { id: user.id, name: user.name, phone: user.phone, signedIn: user.kind !== "guest" },
    profile: getProfile(user.id),
    preferences: getPreferences(user.id),
    usage: getUsage(user.id),
    library: getLibrary(user.id),
    conversations: listConversations(user.id),
    admin: getAdminSettings(),
    catalog: getCatalog(),
  });
});
