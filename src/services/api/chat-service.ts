import type { ChatMessage } from "@/types";
import type { ChatEvent, ChatRequest, ChatService } from "../types";

/**
 * What the model is told about earlier turns: only the words of both sides. The
 * cards are its own results and are not replayed as JSON — a model that sees a
 * bracket format starts writing brackets into its replies.
 */
function asHistory(history: ChatMessage[], current: string) {
  const earlier = history.at(-1)?.role === "user" && history.at(-1)?.text === current ? history.slice(0, -1) : history;
  return earlier
    .map((m) => ({ role: m.role, content: m.text.slice(0, 1200).trim() }))
    .filter((m) => m.content)
    .slice(-8);
}

async function* lines(body: ReadableStream<Uint8Array>) {
  const reader = body.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    const parts = (buffer + value).split("\n");
    buffer = parts.pop() ?? "";
    yield* parts.filter(Boolean);
  }
}

/**
 * Talks to the model through our own server. There is no local stand-in: if the
 * model cannot answer, the message fails and the user gets a retry, because a
 * number that our own code invented would not be the assistant's answer.
 */
export class ApiChatService implements ChatService {
  async *streamReply(request: ChatRequest, signal?: AbortSignal): AsyncIterable<ChatEvent> {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        text: request.text.slice(0, 2000),
        history: asHistory(request.history, request.text),
        profile: request.profile,
        detailed: request.answerStyle === "detailed",
        voice: request.voice,
        event: request.event,
      }),
    });
    if (!response.ok || !response.body) throw new Error(`chat api ${response.status}`);
    for await (const line of lines(response.body)) {
      const event = JSON.parse(line) as ChatEvent | { type: "error" };
      if (event.type === "error") throw new Error("model failed");
      yield event;
      if (event.type === "done") return;
    }
    throw new Error("reply ended early");
  }
}
