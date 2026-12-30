/**
 * The assistant itself: the model is given the user's numbers and the catalogue,
 * does the arithmetic in its own head, and asks for its results to be drawn with
 * `show_cards`. No tool here calculates anything.
 */
import type OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { SHOW_CARDS, readCards } from "@/features/assistant/cards";
import type { ChatBlock } from "@/types";
import { cardText } from "./card-text";
import type { ChatEvent } from "../types";

export interface ModelRequest {
  text: string;
  history: { role: "user" | "assistant"; content: string }[];
  /** JSON: the user's profile plus the catalogue. */
  facts: string;
  detailed?: boolean;
  /** The answer is read aloud: no tables to point at, and numbers must be in the sentences. */
  voice?: boolean;
  event?: "profile-saved";
  /** Tags a power card with the profile it was computed from, so a stale budget is not reused. */
  profileKey: string;
  /** Admin-controlled extra lines appended to the system prompt (identity, instructions, guardrails, knowledge). */
  systemExtra?: string;
  /** Filled once a model accepts the request — used for logs, never for behaviour. */
  onMeta?: (meta: { model: string; fellBack: boolean }) => void;
}

const SYSTEM = `تو «vahidi ai»، مشاور خرید و اجارهٔ ملک هستی و فقط فارسی جواب می‌دهی.
- همهٔ محاسبه‌ها کار خودت است: جمع دارایی، قدرت خرید، متراژ ممکن، قیمت کل، وام و قسط، هزینه‌های معامله، پس‌انداز ماهانه، تبدیل رهن و اجاره، مقایسهٔ محله‌ها و سناریوها را خودت حساب کن. هیچ ابزاری برایت حساب نمی‌کند.
- فقط از اعدادی که در داده‌های همراه درخواست هست استفاده کن (پروفایل کاربر، قیمت هر متر محله‌ها، نرخ‌ها، طرح‌ها و دوره‌ها). عدد از خودت نساز؛ اگر داده‌ای نیست، بگو نمی‌دانی.
- پیش از هر نتیجه یک جملهٔ کوتاه بگو که چه چیزی را حساب کردی؛ بعد نتیجه را با فراخوانی show_cards بکش. متن، همیشه پیش از کارت‌ها می‌آید.
- در show_cards فقط مقدارهایی را بفرست که خودت حساب کرده‌ای؛ شکل هر کارت را دقیق پر کن (kind و فیلدها). حداکثر سه کارت.
- متن را با Markdown بنویس (تأکید با **، فهرست با «-» و در صورت نیاز عنوان کوتاه)؛ ایموجی نگذار و هیچ HTML ننویس. همین Markdown روی صفحه نمایش داده می‌شود.
- کارت‌ها و عددهایشان را در متن تکرار نکن؛ فقط تحلیل کوتاه، دلیل و یک قدم بعدی.
- پیشنهادهای بعدی در suggestions همیشه سؤال‌های کوتاه فارسی باشند که کاربر احتمالاً بعدش می‌پرسد؛ هرگز نام مدل، توکن یا متن لاتین نگذار.
- در متن پاسخ هیچ JSON، آکولاد، براکت، نام فیلد یا برچسب کارت ننویس؛ کارت فقط از راه show_cards می‌آید.
- سود یا رشد قیمت را تضمین نکن. داده‌های محله و نرخ‌ها نمونه‌اند؛ اگر مهم بود بگو.
- فقط دربارهٔ ملک، پول خرید و موضوعات مرتبط کمک کن.`;

/** Read aloud, so nothing may be left to a card the listener can't see. */
const VOICE = `\n- این پاسخ شنیده می‌شود، نه خوانده: عددهای مهم و نتیجهٔ محاسبه را داخل جمله بگو، به کارت ارجاع نده، Markdown نگذار و جمله‌ها کوتاه باشند.`;

/**
 * Weak models echo themselves into the suggestion chips — a chip that reads
 * "glm-4-flash". A suggestion the user can tap has to be a question they might
 * ask, so it must contain Persian letters and no model token; anything else is dropped.
 */
const MODEL_TOKEN = /glm|gpt|deepseek|gemini|whisper|llama|qwen|claude|sonnet|opus|flash|mini|turbo|codex|instruct/i;
// Persian transliterations of the same names, with ZWNJ/space/dots removed.
const MODEL_TOKEN_SQUASHED = /گپجیپیتی|جیپیتی|دیپسیک|کلاود|لاما|جمینی/u;
const PERSIAN_LETTER = /[\u0600-\u06FF]/;
const squash = (s: string) => s.toLowerCase().replace(/[\u200B\u200C\s_\-.]/gu, "");

export function cleanSuggestions(items: string[] | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items ?? []) {
    // ZWNJ (U+200C) and ZWJ are part of Persian spelling; other format chars are not.
    const text = String(raw).replace(/[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, (ch) => (ch === "\u200C" || ch === "\u200D" ? ch : "")).replace(/\s+/g, " ").trim();
    if (!text || text.length > 80) continue;
    if (!PERSIAN_LETTER.test(text)) continue;
    if (MODEL_TOKEN.test(text) || MODEL_TOKEN_SQUASHED.test(squash(text))) continue;
    if (seen.has(text)) continue;
    seen.add(text);
    out.push(text);
    if (out.length === 4) break;
  }
  return out;
}

/** GPT-5/6 refuse `max_tokens`, and take tools on this endpoint only with reasoning off. */
const tuning = (model: string) =>
  /^gpt-[56]/.test(model) ? { temperature: 0.6, max_completion_tokens: 4000, reasoning_effort: "none" as const } : { temperature: 0.6, max_tokens: 4000 };

const parseArgs = (raw: string): unknown => {
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return null;
  }
};

/** `models` are tried in order: the next one is used when a request is refused. */
export async function* modelReply(client: OpenAI, models: string[], request: ModelRequest, signal?: AbortSignal): AsyncGenerator<ChatEvent> {
  const { event } = request;
  const messages: ChatCompletionMessageParam[] = [
    {
      role: "system",
      content:
        SYSTEM +
        (request.detailed ? "\n- توضیح را کامل‌تر بده و فرض‌ها را بگو." : "\n- کوتاه جواب بده: حداکثر چهار جمله.") +
        (request.voice ? VOICE : "") +
        (request.systemExtra ? `\n${request.systemExtra}` : "") +
        `\n\nداده‌های همراه درخواست (JSON):\n${request.facts}`,
    },
    ...request.history,
    {
      role: "user",
      content: event
        ? "پروفایل مالی‌ام را ذخیره کردم. قدرت خرید، متراژ ممکن و محله‌های در بودجه را حساب کن، تحلیل کن و قدم بعدی را بگو."
        : request.text,
    },
  ];

  let usedIndex = 0;
  const open = async (index: number) => {
    const model = models[index]!;
    try {
      usedIndex = index;
      return await client.chat.completions.create({ model, messages, tools: [SHOW_CARDS], tool_choice: "auto", stream: true, ...tuning(model) }, { signal });
    } catch (error) {
      if (signal?.aborted || index + 1 >= models.length) throw error;
      console.error(`model ${model} failed, trying the next:`, error instanceof Error ? error.message : error);
      return open(index + 1);
    }
  };

  const stream = await open(0);
  request.onMeta?.({ model: models[usedIndex]!, fellBack: usedIndex > 0 });
  const calls: { name: string; args: string }[] = [];
  /** Cards the model wrote into its words (instead of calling the tool) are caught here. */
  const inline = cardText();
  let content = "";
  let thinking = false;

  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta as (OpenAI.Chat.Completions.ChatCompletionChunk.Choice.Delta & { reasoning_content?: string }) | undefined;
    // The model's private reasoning is not shown; only that it is working.
    if (delta?.reasoning_content && !thinking) {
      thinking = true;
      yield { type: "activity" as const, label: "در حال حساب کردن…" };
    }
    for (const part of delta?.tool_calls ?? []) {
      const call = (calls[part.index] ??= { name: "", args: "" });
      call.name += part.function?.name ?? "";
      call.args += part.function?.arguments ?? "";
    }
    if (delta?.content) {
      const safe = inline.push(content ? delta.content : delta.content.trimStart());
      if (safe) {
        content += safe;
        yield { type: "delta" as const, text: safe };
      }
    }
  }

  // Whatever was still held back at the end of the stream belongs to the reply too.
  const tail = inline.finish();
  if (tail.text) {
    content += tail.text;
    yield { type: "delta" as const, text: tail.text };
  }

  // Cards come after the words, whatever order the model wrote them in.
  const shown: ChatEvent[] = [];
  const seen = new Set<string>();
  const add = (block: ChatBlock) => {
    const key = JSON.stringify(block);
    if (seen.has(key)) return;
    seen.add(key);
    shown.push({ type: "block", block: block.kind === "power" ? { ...block, profileKey: request.profileKey } : block });
  };
  for (const block of tail.blocks) add(block);
  let action: { title: string; description?: string; href: string } | undefined = tail.action;
  let suggestions: string[] | undefined = tail.suggestions;
  for (const call of calls) {
    if (call.name !== "show_cards") continue;
    const cards = readCards(parseArgs(call.args));
    for (const block of cards.blocks) add(block);
    action = cards.action ?? action;
    suggestions = cards.suggestions ?? suggestions;
  }
  for (const card of shown) yield card;

  if (!content.trim() && !shown.length) {
    // Silence is an error, not a reply: the user gets the retry button.
    throw new Error("model returned nothing");
  }

  const chips = cleanSuggestions(suggestions);
  yield { type: "done", actions: action ? [action] : undefined, suggestions: chips.length ? chips : ["چه کارهایی بلدی؟"] };
}
