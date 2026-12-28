import { endpoint, json, readBody } from "@/server/http";
import { addNotification } from "@/server/repos/library";
import { getLibrary } from "@/server/repos/users";
import { notificationSchema } from "@/server/schemas";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => {
  const user = await currentUser();
  return json({ notifications: (await getLibrary(user.id)).notifications });
});

export const POST = endpoint(async (request: Request) => {
  const user = await currentUser();
  const item = await readBody(request, notificationSchema);
  return json({ notification: await addNotification(user.id, item) }, { status: 201 });
});
