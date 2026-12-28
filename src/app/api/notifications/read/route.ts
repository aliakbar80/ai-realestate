import { z } from "zod";
import { endpoint, json, readBody } from "@/server/http";
import { markNotificationsRead } from "@/server/repos/library";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

const body = z.object({ id: z.string().max(100).optional() });

export const POST = endpoint(async (request: Request) => {
  const user = await currentUser();
  const { id } = await readBody(request, body);
  return json({ notifications: await markNotificationsRead(user.id, id) });
});
