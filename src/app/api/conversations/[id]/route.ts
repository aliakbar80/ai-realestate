import { HttpError, endpoint, json } from "@/server/http";
import { deleteConversation, saveConversation } from "@/server/repos/conversations";
import { getPreferences } from "@/server/repos/users";
import { conversationBody } from "@/server/schemas";
import { currentUser } from "@/server/session";
import { readBody } from "@/server/http";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** The client owns the wording of a conversation; the server keeps the last copy of it. */
export const PUT = endpoint(async (request: Request, { params }: Context) => {
  const user = await currentUser();
  const { id } = await params;
  const conversation = await readBody(request, conversationBody);
  if (conversation.id !== id) throw new HttpError(400, "شناسهٔ گفتگو با نشانی نمی‌خواند.");
  // A person who turned history off keeps their chat in the browser only.
  if (!getPreferences(user.id).saveHistory) return json({ saved: false });
  saveConversation(user.id, conversation);
  return json({ saved: true });
});

export const DELETE = endpoint(async (_request: Request, { params }: Context) => {
  const user = await currentUser();
  const { id } = await params;
  deleteConversation(user.id, id);
  return json({ ok: true });
});
