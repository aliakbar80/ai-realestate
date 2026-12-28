import { endpoint, json, readBody } from "@/server/http";
import { profileSchema } from "@/server/schemas";
import { saveProfile } from "@/server/repos/users";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

export const PUT = endpoint(async (request: Request) => {
  const user = await currentUser();
  const profile = await readBody(request, profileSchema);
  return json({ profile: await saveProfile(user.id, profile) });
});
