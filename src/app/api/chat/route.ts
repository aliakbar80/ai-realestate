import OpenAI from "openai";
import { z } from "zod";
import type { FinancialProfile } from "@/types";
import { buildFacts } from "@/services/server/facts";
import { modelReply } from "@/services/server/model-chat";
import { getAdminSettings } from "@/server/repos/admin";
import { isPromptInjection, REFUSAL_TEXT } from "@/services/server/guards";
import { searchKnowledge } from "@/server/repos/knowledge";
import { logChatCall } from "@/server/repos/audit";
import { resolveConfig } from "@/server/env-config";

const money = z.number().min(0).max(1e15);
const Body = z.object({
  text: z.string().max(2000),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(3000) })).max(8),
  profile: z
    .object({
      goal: z.string(), city: z.string().max(100), district: z.string().max(100), propertyType: z.string(),
      areaMin: money, areaMax: money, cash: money, gold: money, currency: money, convertible: money,
      reserve: money, transactionCost: money, loan: z.enum(["none", "loan"]), loanAmount: money, constraints: z.string().max(1000),
    })
    .nullable(),
  detailed: z.boolean().optional(),
  voice: z.boolean().optional(),
  event: z.literal("profile-saved").optional(),
});

/** Streams the model's reply as one JSON event per line. The API key never leaves the server. */
export async function POST(request: Request) {
  // Panel overrides (encrypted in the database) win over the environment, per key.
  const cfg = Object.fromEntries((await resolveConfig()).map((entry) => [entry.def.key, entry.value]));
  const apiKey = cfg.AI_API_KEY;
  // No model means no numbers: the chat says the calculation was not possible and offers a retry.
  if (!apiKey) return new Response(`${JSON.stringify({ type: "error", reason: "not-configured" })}\n`, { headers: { "Content-Type": "application/x-ndjson" } });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid request" }, { status: 400 });

  // Admin controls live in the database: behaviour changes without a deploy.
  const admin = await getAdminSettings();
  const guardrails = admin.guardrails;
  if (guardrails.promptInjectionBlock && isPromptInjection(body.data.text)) {
    // Deterministic, server-side refusal — the model is never called.
    void logChatCall({ outcome: "guardrail_block", charsIn: body.data.text.length, durationMs: 0 });
    const refusal = `${JSON.stringify({ type: "delta", text: REFUSAL_TEXT })}\n${JSON.stringify({ type: "done", suggestions: ["چه کارهایی بلدی؟"] })}\n`;
    return new Response(refusal, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
  }

  // Keyword retrieval over the admin-maintained knowledge base (no embeddings claimed).
  const knowledge = await searchKnowledge(body.data.text, 3).catch(() => []);
  const knowledgeLines = knowledge.map((doc) => `- ${doc.title}: ${doc.content.slice(0, 400)}`).join("\n");
  const systemExtra = [
    `هویت: من «${admin.chatbot.name}» هستم، ${admin.chatbot.expertise}. سبک پاسخ: ${admin.chatbot.style}.`,
    `دستور مدیر: ${admin.chatbot.instruction}`,
    guardrails.priceDisclaimer ? "قیمت‌ها نمونه و غیرالزام‌آورند؛ هیچ قیمت قطعی یا تضمینی نگو." : "",
    knowledgeLines ? `دانش مرجع (کلیدواژه‌ای، بدون راستی‌آزمایی بیرونی):\n${knowledgeLines}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const client = new OpenAI({ apiKey, baseURL: cfg.AI_BASE_URL || "https://api.gapgpt.ir/v1", timeout: 90_000, maxRetries: 0 });
  const { profile, ...rest } = body.data;
  const facts = await buildFacts(profile as FinancialProfile | null);
  const meta: { model?: string; fellBack?: boolean } = {};
  const started = Date.now();
  let charsOut = 0;
  const events = modelReply(
    client,
    [cfg.AI_MODEL || "gpt-6-luna", cfg.AI_FALLBACK_MODEL || "gapgpt/deepseek-v4.1-flash"],
    { ...rest, facts, profileKey: JSON.stringify(profile), systemExtra, onMeta: (m) => Object.assign(meta, m) },
    request.signal,
  );

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await events.next();
        if (done) {
          // Only sizes and outcomes are logged — never the text itself.
          void logChatCall({ outcome: "ok", model: meta.model ?? null, fellBack: meta.fellBack, charsIn: rest.text.length, charsOut, durationMs: Date.now() - started });
          controller.close();
        } else {
          if (value.type === "delta") charsOut += value.text.length;
          controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
        }
      } catch (error) {
        void logChatCall({ outcome: "error", model: meta.model ?? null, fellBack: meta.fellBack, charsIn: rest.text.length, charsOut, durationMs: Date.now() - started });
        // Log the reason without the request, which holds the user's finances.
        if (!request.signal.aborted) console.error("model request failed:", error instanceof Error ? error.message : error);
        controller.enqueue(encoder.encode(`${JSON.stringify({ type: "error" })}\n`));
        controller.close();
      }
    },
    async cancel() {
      await events.return(undefined);
    },
  });
  // Ask proxies not to compress or hold the stream back: each word should arrive as it is written.
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
}
