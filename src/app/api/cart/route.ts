import { z } from "zod";
import { endpoint, json, readBody } from "@/server/http";
import { setCart } from "@/server/repos/library";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

const body = z.object({ slug: z.string().min(1).max(100).nullable() });

export const PUT = endpoint(async (request: Request) => {
  const user = await currentUser();
  const { slug } = await readBody(request, body);
  return json(await setCart(user.id, slug));
});
