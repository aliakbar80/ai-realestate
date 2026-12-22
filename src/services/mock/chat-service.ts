import { delay } from "@/lib/delay";
import type { ChatService } from "../types";
import { mockReply } from "./chat-replies";

/** Type «خطا» in a message to exercise the error + retry UI. */
export class MockChatService implements ChatService {
  private failedOnce = new Set<string>();

  constructor(private readonly speed = 1) {}

  async *streamReply(...[request, signal]: Parameters<ChatService["streamReply"]>) {
    await delay(650 * this.speed, signal);
    if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("offline");
    const key = `${request.conversationId}:${request.text}`;
    if (request.text.includes("خطا") && !this.failedOnce.has(key)) {
      this.failedOnce.add(key);
      throw new Error("mock failure");
    }
    const reply = mockReply(request.text, request.profile);
    const extra =
      request.answerStyle === "detailed" ? " اگر بخواهی، فرض‌ها و محدودیت‌های این پاسخ را هم قدم‌به‌قدم باز می‌کنم." : "";
    for (const word of (reply.text + extra).split(/(?<= )/)) {
      await delay(28 * this.speed, signal);
      yield { type: "delta" as const, text: word };
    }
    yield { type: "done" as const, actions: reply.actions, suggestions: reply.suggestions };
  }
}
