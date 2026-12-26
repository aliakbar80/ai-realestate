import { z } from "zod";
import { HttpError, endpoint, json, readBody } from "@/server/http";
import { listPlans } from "@/server/repos/catalog";
import { choosePlan, getUsage } from "@/server/repos/users";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => {
  const user = await currentUser();
  return json({ plans: listPlans(), usage: getUsage(user.id) });
});

const body = z.object({ plan: z.enum(["free", "plus", "pro"]) });

/** Payment is a demo: the plan activates and its credits are added. */
export const PUT = endpoint(async (request: Request) => {
  const user = await currentUser();
  const { plan } = await readBody(request, body);
  const chosen = listPlans().find((item) => item.id === plan);
  if (!chosen) throw new HttpError(404, "این طرح پیدا نشد.");
  return json({ plan, usage: choosePlan(user.id, plan, chosen.credits) });
});
