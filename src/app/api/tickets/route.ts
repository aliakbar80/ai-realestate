import { endpoint, json, readBody } from "@/server/http";
import { addTicket } from "@/server/repos/library";
import { getLibrary } from "@/server/repos/users";
import { ticketSchema } from "@/server/schemas";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => {
  const user = await currentUser();
  return json({ tickets: (await getLibrary(user.id)).tickets });
});

export const POST = endpoint(async (request: Request) => {
  const user = await currentUser();
  const ticket = await readBody(request, ticketSchema);
  return json({ ticket: await addTicket(user.id, ticket) }, { status: 201 });
});
