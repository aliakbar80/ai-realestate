import { z } from "zod";
import { endpoint, json, readBody } from "@/server/http";
import { setConsultStatus } from "@/server/repos/library";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

const body = z.object({ status: z.enum(["pending", "cancelled"]) });

export const PATCH = endpoint(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await currentUser();
  const { id } = await params;
  const { status } = await readBody(request, body);
  return json(await setConsultStatus(user.id, id, status));
});
