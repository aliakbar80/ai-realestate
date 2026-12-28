import type { ChatMessage, Conversation } from "@/types";
import { all, run, transaction, type Row } from "../db";

const parse = <T>(value: unknown, fallback: T): T => {
  if (typeof value !== "string" || !value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
};

function toMessage(row: Row): ChatMessage {
  const message: ChatMessage = {
    id: String(row.id),
    role: row.role === "assistant" ? "assistant" : "user",
    text: String(row.text ?? ""),
    createdAt: String(row.created_at),
    source: row.source === "voice" ? "voice" : "text",
  };
  const parts = parse<ChatMessage["parts"]>(row.parts, undefined);
  if (parts?.length) message.parts = parts;
  if (row.activity) message.activity = String(row.activity);
  if (Number(row.offline)) message.offline = true;
  const actions = parse<ChatMessage["actions"]>(row.actions, undefined);
  if (actions?.length) message.actions = actions;
  const suggestions = parse<string[] | undefined>(row.suggestions, undefined);
  if (suggestions?.length) message.suggestions = suggestions;
  const promo = parse<ChatMessage["promo"]>(row.promo, undefined);
  if (promo) message.promo = promo;
  if (row.panel) message.panel = String(row.panel);
  const trail = parse<string[] | undefined>(row.panel_trail, undefined);
  if (trail?.length) message.panelTrail = trail;
  if (Number(row.panel_closed)) message.panelClosed = true;
  if (row.status) message.status = row.status as ChatMessage["status"];
  return message;
}

export async function listConversations(userId: string): Promise<Conversation[]> {
  const rows = await all<Row>(
    "SELECT id, title, topic, created_at, updated_at FROM conversations WHERE user_id = ? ORDER BY updated_at DESC",
    [userId],
  );
  const conversations: Conversation[] = [];
  for (const row of rows) {
    const messages = await all<Row>("SELECT * FROM messages WHERE user_id = ? AND conversation_id = ? ORDER BY ord", [userId, String(row.id)]);
    conversations.push({
      id: String(row.id),
      title: String(row.title),
      topic: String(row.topic),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      messages: messages.map(toMessage),
    });
  }
  return conversations;
}

/** Whole-conversation upsert: the client sends the document, the server keeps the last copy. */
export async function saveConversation(userId: string, conversation: Conversation) {
  await transaction(async () => {
    await run(
      `INSERT INTO conversations (user_id, id, title, topic, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, id) DO UPDATE SET title = excluded.title, topic = excluded.topic, updated_at = excluded.updated_at`,
      [userId, conversation.id, conversation.title, conversation.topic, conversation.createdAt, conversation.updatedAt],
    );
    await run("DELETE FROM messages WHERE user_id = ? AND conversation_id = ?", [userId, conversation.id]);
    for (const [index, message] of conversation.messages.entries()) {
      await run(
        `INSERT INTO messages (id, user_id, conversation_id, ord, role, text, parts, activity, offline, created_at, source, actions, suggestions, promo, panel, panel_trail, panel_closed, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          message.id,
          userId,
          conversation.id,
          index,
          message.role,
          message.text ?? "",
          message.parts?.length ? JSON.stringify(message.parts) : null,
          message.activity ?? null,
          message.offline ? 1 : 0,
          message.createdAt,
          message.source,
          message.actions?.length ? JSON.stringify(message.actions) : null,
          message.suggestions?.length ? JSON.stringify(message.suggestions) : null,
          message.promo ? JSON.stringify(message.promo) : null,
          message.panel ?? null,
          message.panelTrail?.length ? JSON.stringify(message.panelTrail) : null,
          message.panelClosed ? 1 : 0,
          message.status ?? null,
        ],
      );
    }
  });
  return conversation;
}

export async function deleteConversation(userId: string, id: string) {
  await run("DELETE FROM conversations WHERE user_id = ? AND id = ?", [userId, id]);
}

export async function clearConversations(userId: string) {
  await run("DELETE FROM conversations WHERE user_id = ?", [userId]);
}
