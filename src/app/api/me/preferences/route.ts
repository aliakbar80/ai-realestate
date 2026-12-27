import { endpoint, json, readBody } from "@/server/http";
import { preferencesSchema } from "@/server/schemas";
import { patchPreferences } from "@/server/repos/users";
import { clearConversations } from "@/server/repos/conversations";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

export const PATCH = endpoint(async (request: Request) => {
  const user = await currentUser();
  const patch = await readBody(request, preferencesSchema);
  const preferences = await patchPreferences(user.id, patch);
  // Turning history off means the stored history goes too.
  if (patch.saveHistory === false) await clearConversations(user.id);
  return json({ preferences });
});
