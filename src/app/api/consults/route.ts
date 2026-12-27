import { endpoint, json, readBody } from "@/server/http";
import { addConsult } from "@/server/repos/library";
import { getLibrary } from "@/server/repos/users";
import { consultSchema } from "@/server/schemas";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => {
  const user = await currentUser();
  return json({ consults: (await getLibrary(user.id)).consults });
});

export const POST = endpoint(async (request: Request) => {
  const user = await currentUser();
  const consult = await readBody(request, consultSchema);
  return json({ consult: await addConsult(user.id, consult) }, { status: 201 });
});
