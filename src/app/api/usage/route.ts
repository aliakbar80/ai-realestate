import { z } from "zod";
import { endpoint, json, readBody } from "@/server/http";
import { countMessage, getUsage } from "@/server/repos/users";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => {
  const user = await currentUser();
  return json(await getUsage(user.id));
});

const body = z.object({ delta: z.number().int().min(1).max(1) });

/** Every accepted message is counted on the account, not in the browser. */
export const POST = endpoint(async (request: Request) => {
  const user = await currentUser();
  await readBody(request, body);
  return json(await countMessage(user.id));
});
