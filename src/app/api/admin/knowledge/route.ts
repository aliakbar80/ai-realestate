import { z } from "zod";
import { endpoint, json, readBody } from "@/server/http";
import { requireAdmin } from "@/server/admin-guard";
import { createKnowledge, deleteKnowledge, listKnowledge, setKnowledgeStatus } from "@/server/repos/knowledge";

export const dynamic = "force-dynamic";

export const GET = endpoint(async (request: Request) => {
  await requireAdmin(request);
  return json(await listKnowledge());
});

export const POST = endpoint(async (request: Request) => {
  await requireAdmin(request);
  const body = await readBody(
    request,
    z.object({
      title: z.string().min(2).max(200),
      content: z.string().min(10).max(8000),
      tags: z.array(z.string().max(40)).max(10).optional(),
      status: z.enum(["published", "draft", "disabled"]).optional(),
    }),
  );
  return json(await createKnowledge(body));
});

export const PATCH = endpoint(async (request: Request) => {
  await requireAdmin(request);
  const body = await readBody(
    request,
    z.object({ id: z.string().min(1).max(80), status: z.enum(["published", "draft", "disabled"]) }),
  );
  return json(await setKnowledgeStatus(body.id, body.status));
});

export const DELETE = endpoint(async (request: Request) => {
  await requireAdmin(request);
  const body = await readBody(request, z.object({ id: z.string().min(1).max(80) }));
  return json(await deleteKnowledge(body.id));
});
