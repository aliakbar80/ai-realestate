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
  const [profile, preferences, usage, library, conversations, admin, catalog] = await Promise.all([
    getProfile(user.id),
    getPreferences(user.id),
    getUsage(user.id),
    getLibrary(user.id),
    listConversations(user.id),
    getAdminSettings(),
    getCatalog(),
  ]);
  return json({
    user: { id: user.id, name: user.name, phone: user.phone, signedIn: user.kind !== "guest" },
    profile,
    preferences,
    usage,
    library,
    conversations,
    admin,
    catalog,
  });
});
