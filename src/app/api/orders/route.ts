import { endpoint, json, readBody } from "@/server/http";
import { addOrder } from "@/server/repos/library";
import { getLibrary } from "@/server/repos/users";
import { orderSchema } from "@/server/schemas";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => {
  const user = await currentUser();
  return json({ orders: (await getLibrary(user.id)).orders });
});

export const POST = endpoint(async (request: Request) => {
  const user = await currentUser();
  const order = await readBody(request, orderSchema);
  return json({ order: await addOrder(user.id, order) }, { status: 201 });
});
