/**
 * The real assistant: the model picks tools, the app calculates, the model comments.
 * Server only — it is given a client that holds the API key.
 */
import type OpenAI from "openai";
import type { ChatCompletionMessageParam, ChatCompletionMessageToolCall } from "openai/resources/chat/completions";
import type { ToolContext } from "@/features/assistant/tool-kit";
import { runTool, toolDefinitions } from "@/features/assistant/tools";
import type { ActionCard, ChatBlock } from "@/types";
import type { ChatEvent } from "../types";
import { nextQuestions } from "../mock/chat-replies";

export interface ModelRequest {
  text: string;
  history: { role: "user" | "assistant"; content: string }[];
  context: ToolContext;
  detailed?: boolean;
  /** The answer is read aloud: no tables to point at, and numbers must be in the sentences. */
  voice?: boolean;
  event?: "profile-saved";
}

const SYSTEM = `تو «vahidi ai»، مشاور خرید و اجارهٔ ملک هستی و فقط فارسی جواب می‌دهی.
- هیچ عددی را خودت حساب یا حدس نزن؛ برای هر محاسبه و داده از ابزارها استفاده کن. همهٔ مبلغ‌ها به تومان‌اند.
- فهرست ابزارها همراه هر درخواست به تو داده می‌شود؛ خودت تصمیم بگیر کدام لازم است و چه زمانی. هیچ ابزاری خودکار صدا زده نمی‌شود.
- برای سلام و احوال‌پرسی، گفتگوی ساده و پرسشی که با دانستن عمومی جواب می‌شود ابزار صدا نزن؛ همان ابزار فقط برای عدد و داده و کار مشخص است.
- پیش از هر ابزار یک جملهٔ کوتاه بنویس که چه می‌خواهی حساب کنی یا بررسی کنی؛ حرف تو همیشه پیش از نتیجهٔ ابزار به کاربر می‌رسد.
- نتیجهٔ ابزار را برنامه به‌صورت جدول به کاربر نشان می‌دهد؛ جدول را تکرار نکن. فقط تحلیل کوتاه و یک قدم بعدی بگو.
- متن ساده بنویس، بدون Markdown.
- سود یا رشد قیمت را تضمین نکن. داده‌های محله و نرخ‌ها نمونه‌اند؛ اگر مهم بود بگو.
- فقط دربارهٔ ملک، پول خرید و موضوعات مرتبط کمک کن.`;

/** Read aloud, so nothing may be left to a table the listener can't see. */
const VOICE = `\n- این پاسخ شنیده می‌شود، نه خوانده: عددهای مهم و نتیجهٔ ابزار را داخل جمله بگو، به جدول یا کارت ارجاع نده و جمله‌ها کوتاه باشند.`;

/** GPT-5/6 refuse `max_tokens`, and take tools on this endpoint only with reasoning off. */
const tuning = (model: string) =>
  /^gpt-[56]/.test(model) ? { temperature: 0.6, max_completion_tokens: 4000, reasoning_effort: "none" as const } : { temperature: 0.6, max_tokens: 4000 };

const profileKey = (context: ToolContext) => JSON.stringify(context.profile);

const forModel = (blocks: ChatBlock[]) =>
  JSON.stringify(blocks.map((b) => (b.kind === "capabilities" ? { kind: b.kind, shownToUser: true } : b.kind === "power" ? { ...b, profileKey: undefined } : b)));

const parseArgs = (raw: string): unknown => {
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return null;
  }
};

/** `models` are tried in order: the next one is used when a request is refused. */
export async function* modelReply(client: OpenAI, models: string[], request: ModelRequest, signal?: AbortSignal): AsyncGenerator<ChatEvent> {
  const { context, event } = request;
  const messages: ChatCompletionMessageParam[] = [
    {
      role: "system",
      content:
        SYSTEM +
        (request.detailed ? "\n- توضیح را کامل‌تر بده و فرض‌ها را بگو." : "\n- کوتاه جواب بده: حداکثر چهار جمله.") +
        (request.voice ? VOICE : ""),
    },
    ...request.history,
    { role: "user", content: event ? "پروفایل مالی‌ام را ذخیره کردم. وضعیت را تحلیل کن و قدم بعدی را بگو." : request.text },
  ];
  // Every tool is offered on every request: choosing one is the model's job, not a keyword match.
  const tools = toolDefinitions();
  const actions: ActionCard[] = [];
  const shown: ChatBlock[] = [];

  async function* complete(toolChoice: "auto" | "none") {
    const started = Date.now();
    let used = models[0];
    let firstWord = 0;
    const open = async (index: number) => {
      const model = models[index]!;
      used = model;
      try {
        return await client.chat.completions.create({ model, messages, tools, tool_choice: toolChoice, stream: true, ...tuning(model) }, { signal });
      } catch (error) {
        if (signal?.aborted || index + 1 >= models.length) throw error;
        console.error(`model ${model} failed, trying the next:`, error instanceof Error ? error.message : error);
        return open(index + 1);
      }
    };
    const stream = await open(0);
    const calls: { id: string; name: string; args: string }[] = [];
    let content = "";
    let thinking = false;
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta as (OpenAI.Chat.Completions.ChatCompletionChunk.Choice.Delta & { reasoning_content?: string }) | undefined;
      // The model's private reasoning is not shown; only that it is working.
      if (delta?.reasoning_content && !thinking) {
        thinking = true;
        yield { type: "activity" as const, label: "در حال فکر کردن…" };
      }
      for (const part of delta?.tool_calls ?? []) {
        const call = (calls[part.index] ??= { id: "", name: "", args: "" });
        call.id ||= part.id ?? "";
        call.name += part.function?.name ?? "";
        call.args += part.function?.arguments ?? "";
      }
      if (delta?.content) {
        firstWord ||= Date.now() - started;
        const text = content ? delta.content : delta.content.trimStart();
        content += text;
        if (text) yield { type: "delta" as const, text };
      }
    }
    // Tells a slow model (late first word) from a held-back stream (first word ≈ total).
    console.info(`model ${used}: first word ${firstWord || "-"} ms, total ${Date.now() - started} ms`);
    return { content, calls: calls.filter(Boolean) };
  }

  function* run(name: string, args: unknown): Generator<ChatEvent, string> {
    const result = runTool(name, args, context);
    if (!result) return JSON.stringify({ error: "unknown tool or invalid arguments" });
    yield { type: "activity", label: result.activity };
    for (const block of result.blocks) {
      shown.push(block);
      yield { type: "block", block: block.kind === "power" ? { ...block, profileKey: profileKey(context) } : block };
    }
    if (result.action) actions.push(result.action);
    return result.blocks.length ? forModel(result.blocks) : JSON.stringify({ offeredToUser: result.action?.title });
  }

  if (event) {
    // What to calculate is already known, so no tokens are spent on choosing it.
    const results: string[] = [];
    for (const name of ["buying_power", "find_areas"]) results.push(yield* run(name, {}));
    // Added to the user's turn: some servers want one system message first and alternating roles.
    const turn = messages.at(-1)!;
    turn.content = `${turn.content}\n\nنتیجهٔ محاسبه‌ها (به کاربر نشان داده شده): ${results.join("\n")}`;
    yield* complete("none");
  } else {
    const first = yield* complete("auto");
    const calls = first.calls.slice(0, 3);
    if (calls.length) {
      const toolCalls: ChatCompletionMessageToolCall[] = calls.map((c, i) => ({ id: c.id || `call_${i}`, type: "function", function: { name: c.name, arguments: c.args || "{}" } }));
      messages.push({ role: "assistant", content: first.content || null, tool_calls: toolCalls });
      for (const [i, call] of calls.entries()) {
        const content = yield* run(call.name, parseArgs(call.args));
        messages.push({ role: "tool", tool_call_id: toolCalls[i]!.id, content });
      }
      yield* complete("none");
    }
  }

  const main = shown.find((b) => b.kind === "areas") ?? shown[0];
  yield { type: "done", actions: actions.slice(-1), suggestions: main ? nextQuestions(main) : ["چه کارهایی بلدی؟"] };
}
