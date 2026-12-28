import OpenAI from "openai";
import { z } from "zod";
import type { FinancialProfile } from "@/types";
import { buildFacts } from "@/services/server/facts";
import { modelReply } from "@/services/server/model-chat";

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
  const apiKey = process.env.AI_API_KEY;
  // No model means no numbers: the chat says the calculation was not possible and offers a retry.
  if (!apiKey) return new Response(`${JSON.stringify({ type: "error", reason: "not-configured" })}\n`, { headers: { "Content-Type": "application/x-ndjson" } });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid request" }, { status: 400 });

  const client = new OpenAI({ apiKey, baseURL: process.env.AI_BASE_URL || "https://api.gapgpt.ir/v1", timeout: 90_000, maxRetries: 0 });
  const { profile, ...rest } = body.data;
  const facts = await buildFacts(profile as FinancialProfile | null);
  const events = modelReply(
    client,
    [process.env.AI_MODEL || "gpt-6-luna", process.env.AI_FALLBACK_MODEL || "gapgpt/deepseek-v4.1-flash"],
    { ...rest, facts, profileKey: JSON.stringify(profile) },
    request.signal,
  );

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await events.next();
        if (done) controller.close();
        else controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
      } catch (error) {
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
