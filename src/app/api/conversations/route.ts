import { endpoint, json } from "@/server/http";
import { clearConversations, listConversations } from "@/server/repos/conversations";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => {
  const user = await currentUser();
  return json({ conversations: listConversations(user.id) });
});

/** Clears the history; the account and the rest of the library stay. */
export const DELETE = endpoint(async () => {
  const user = await currentUser();
  clearConversations(user.id);
  return json({ conversations: [] });
});
