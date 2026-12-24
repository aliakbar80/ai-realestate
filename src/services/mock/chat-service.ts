import { delay } from "@/lib/delay";
import type { ChatService } from "../types";
import { mockReply } from "./chat-replies";

/** Type «خطا» in a message to exercise the error + retry UI. */
export class MockChatService implements ChatService {
  private failedOnce = new Set<string>();

  constructor(private readonly speed = 1) {}

  private async *type(text: string, signal?: AbortSignal) {
    for (const word of text.split(/(?<= )/)) {
      await delay(28 * this.speed, signal);
      yield { type: "delta" as const, text: word };
    }
  }

  async *streamReply(...[request, signal]: Parameters<ChatService["streamReply"]>) {
    await delay(650 * this.speed, signal);
    if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("offline");
    const key = `${request.conversationId}:${request.text}`;
    if (request.text.includes("خطا") && !this.failedOnce.has(key)) {
      this.failedOnce.add(key);
      throw new Error("mock failure");
    }
    const reply = mockReply(request);
    for (const step of reply.steps) {
      if ("block" in step) {
        yield { type: "activity" as const, label: step.activity };
        await delay(450 * this.speed, signal);
        yield { type: "block" as const, block: step.block };
      } else {
        yield* this.type(step.text, signal);
      }
    }
    if (request.answerStyle === "detailed") yield* this.type(" اگر بخواهی، فرض‌ها و محدودیت‌های این پاسخ را هم قدم‌به‌قدم باز می‌کنم.", signal);
    yield { type: "done" as const, actions: reply.actions, suggestions: reply.suggestions };
  }
}
