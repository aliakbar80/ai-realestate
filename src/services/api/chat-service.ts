import { isAbortError } from "@/lib/delay";
import type { ChatMessage } from "@/types";
import { statedBefore } from "../mock/chat-replies";
import type { ChatEvent, ChatRequest, ChatService } from "../types";

/** What the model is told about earlier turns: the words plus a short form of the computed results. */
function asHistory(history: ChatMessage[], current: string) {
  const earlier = history.at(-1)?.role === "user" && history.at(-1)?.text === current ? history.slice(0, -1) : history;
  return earlier
    .map((m) => {
      const results = m.parts?.flatMap((p) => (p.type === "block" && p.block.kind !== "capabilities" ? [p.block] : [])) ?? [];
      const note = results.length ? `\n[نتایج نشان‌داده‌شده: ${JSON.stringify(results).slice(0, 700)}]` : "";
      return { role: m.role, content: (m.text.slice(0, 1500) + note).trim() };
    })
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

/** Talks to the model through our own server, and falls back to the sample assistant when it can't. */
export class ApiChatService implements ChatService {
  constructor(private readonly fallback: ChatService) {}

  async *streamReply(request: ChatRequest, signal?: AbortSignal): AsyncIterable<ChatEvent> {
    let answered = false;
    // Cards can arrive before the model's words; if it then fails, the words
    // still come from the sample assistant instead of an error.
    let cards = 0;
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({
          text: request.text.slice(0, 2000),
          history: asHistory(request.history, request.text),
          profile: request.profile,
          stated: request.event ? undefined : statedBefore(request.history, JSON.stringify(request.profile)),
          detailed: request.answerStyle === "detailed",
          voice: request.voice,
          event: request.event,
        }),
      });
      if (!response.ok || !response.body) throw new Error(`chat api ${response.status}`);
      for await (const line of lines(response.body)) {
        const event = JSON.parse(line) as ChatEvent | { type: "error" };
        if (event.type === "error") throw new Error("model failed");
        if (event.type === "block") cards += 1;
        answered ||= event.type === "delta" || event.type === "block";
        yield event;
        if (event.type === "done") return;
      }
      throw new Error("reply ended early");
    } catch (error) {
      // Half an answer can't be swapped for another one; let the user retry.
      if (signal?.aborted || isAbortError(error)) throw error;
      if (answered && !cards) throw error;
      for await (const event of this.fallback.streamReply(request, signal)) {
        if (event.type === "block" || event.type === "activity") {
          // The cards are already on screen; only the missing words are wanted.
          if (!cards) yield event;
          continue;
        }
        yield event.type === "done" ? { ...event, offline: true } : event;
      }
    }
  }
}
