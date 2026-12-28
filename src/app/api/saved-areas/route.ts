import { z } from "zod";
import { endpoint, json, readBody } from "@/server/http";
import { setSavedArea } from "@/server/repos/library";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

const body = z.object({ slug: z.string().min(1).max(100), saved: z.boolean() });

export const PUT = endpoint(async (request: Request) => {
  const user = await currentUser();
  const { slug, saved } = await readBody(request, body);
  return json({ savedAreas: await setSavedArea(user.id, slug, saved) });
});
