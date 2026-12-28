import { deleteAccount, fetchBootstrap, type BootstrapData } from "@/services/api/account";
import { authService } from "@/services";
import type { Plan } from "@/types";
import { useAdminStore } from "./admin-store";
import { useCatalogStore } from "./catalog-store";
import { useChatStore } from "./chat-store";
import { useLibraryStore } from "./library-store";
import { useUserStore } from "./user-store";

/**
 * The server owns the account; this copies its answer into the screens.
 * Nothing here writes back, so loading a page never trips over itself.
 */
export function applyBootstrap(data: BootstrapData) {
  useUserStore.getState().applyServer({
    session: data.user.signedIn ? { name: data.user.name, phone: data.user.phone ?? "" } : null,
    profile: data.profile,
    preferences: data.preferences,
  });
  useLibraryStore.getState().applyServer({
    ...data.library,
    plan: data.usage.plan as Plan["id"],
    credits: data.usage.credits,
    sentMessages: data.usage.sentMessages,
  });
  // History that the person asked not to keep stays in this browser only.
  if (data.preferences.saveHistory) useChatStore.getState().applyServer(data.conversations);
  useAdminStore.getState().applyServer(data.admin);
  useCatalogStore.getState().applyServer(data.catalog);
}

export async function refreshFromServer() {
  const data = await fetchBootstrap();
  applyBootstrap(data);
  return data;
}

/** Another account starts from its own data, not from this browser's leftovers. */
function forgetThisBrowser() {
  useUserStore.getState().reset();
  useChatStore.setState({ conversations: [], seeded: false });
  useLibraryStore.getState().reset();
}

/** Signing out leaves a fresh guest behind, so the app stays usable. */
export async function signOutEverywhere() {
  await authService.signOut();
  forgetThisBrowser();
  await refreshFromServer();
}

export async function deleteAccountAndReset() {
  await deleteAccount();
  forgetThisBrowser();
  await refreshFromServer();
}
