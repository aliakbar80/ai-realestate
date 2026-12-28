import { z } from "zod";
import { HttpError, endpoint, json, readBody } from "@/server/http";
import { listPlans } from "@/server/repos/catalog";
import { choosePlan, getUsage } from "@/server/repos/users";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => {
  const user = await currentUser();
  const [plans, usage] = await Promise.all([listPlans(), getUsage(user.id)]);
  return json({ plans, usage });
});

const body = z.object({ plan: z.enum(["free", "plus", "pro"]) });

/** Payment is a demo: the plan activates and its credits are added. */
export const PUT = endpoint(async (request: Request) => {
  const user = await currentUser();
  const { plan } = await readBody(request, body);
  const chosen = (await listPlans()).find((item) => item.id === plan);
  if (!chosen) throw new HttpError(404, "این طرح پیدا نشد.");
  return json({ plan, usage: await choosePlan(user.id, plan, chosen.credits) });
});
