import type OpenAI from "openai";
import { describe, expect, it } from "vitest";
import type { ChatEvent } from "../types";
import { modelReply } from "./model-chat";
import { cleanSuggestions } from "./model-chat";

/** A client that answers with the given stream chunks, one list per request. */
function fakeClient(...turns: object[][]) {
  const requests: { messages: { role: string; content?: string | null }[]; tools?: { function: { name: string } }[] }[] = [];
  const create = async (body: (typeof requests)[number]) => {
    requests.push(structuredClone(body));
    const deltas = turns[requests.length - 1] ?? [];
    return (async function* () {
      for (const delta of deltas) yield { choices: [{ delta }] };
    })();
  };
  return { client: { chat: { completions: { create } } } as unknown as OpenAI, requests };
}

const collect = async (events: AsyncIterable<ChatEvent>) => {
  const all: ChatEvent[] = [];
  for await (const event of events) all.push(event);
  return all;
};

const FACTS = JSON.stringify({ profile: { cash: 3_000_000_000 }, areas: [{ slug: "salsabil", pricePerMeterMin: 78_000_000 }] });

const ask = (text: string) => ({ text, history: [] as never[], facts: FACTS, profileKey: "key" });

const cards = (value: unknown) => [{ tool_calls: [{ index: 0, function: { name: "show_cards", arguments: JSON.stringify(value) } }] }];

const power = { kind: "power", totalAssets: 5_000_000_000, reserved: 500_000_000, loan: 0, power: 4_000_000_000, basis: "profile" };

describe("model reply", () => {
  it("draws the numbers the model computed, after the words, without changing them", async () => {
    const { client } = fakeClient([{ content: "قدرت خریدت را حساب کردم: " }, { content: "۴ میلیارد." }, ...cards({ blocks: [power], suggestions: ["محله‌ها؟"] })]);
    const events = await collect(modelReply(client, ["m"], ask("قدرت خرید من چقدر است؟")));
    expect(events.map((e) => e.type)).toEqual(["delta", "delta", "block", "done"]);
    const block = events.find((e) => e.type === "block");
    expect(block?.type === "block" && block.block).toMatchObject({ ...power, profileKey: "key" });
    expect(events.at(-1)).toMatchObject({ type: "done", suggestions: ["محله‌ها؟"] });
  });

  it("drops a card it cannot check instead of drawing it", async () => {
    const { client } = fakeClient([
      { content: "نتیجه:" },
      ...cards({ blocks: [{ kind: "power", power: "خیلی زیاد" }, { kind: "nope" }, power] }),
    ]);
    const events = await collect(modelReply(client, ["m"], ask("قدرت خرید")));
    const blocks = events.filter((e) => e.type === "block");
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.type === "block" && blocks[0].block.kind).toBe("power");
  });

  it("turns brackets the model writes into cards, and never shows the JSON", async () => {
    const inline = `اول عددها را روشن کنیم.\n\n[[کارت‌های نشان‌داده‌شده: [${JSON.stringify({ kind: "result", title: "از هدف تا برنامه", headline: "قدم اول", rows: [{ label: "اطلاعات لازم", value: "بودجه" }], note: "تضمینی نیست.", say: "بودجه‌ات را بگو." })}]]] بعد قدم بعدی.`;
    const { client } = fakeClient([{ content: inline.slice(0, 60) }, { content: inline.slice(60) }]);
    const events = await collect(modelReply(client, ["m"], ask("برنامه")));
    const text = events.flatMap((e) => (e.type === "delta" ? [e.text] : [])).join("");
    expect(text).not.toContain("[[");
    expect(text).not.toContain("kind");
    expect(text).toContain("بعد قدم بعدی.");
    const block = events.find((e) => e.type === "block");
    expect(block?.type === "block" && block.block).toMatchObject({ kind: "result", title: "از هدف تا برنامه" });
    expect(events.at(-1)?.type).toBe("done");
  });

  it("does not send the earlier cards back to the model as JSON", async () => {
    const { client, requests } = fakeClient([{ content: "باشه" }]);
    await collect(
      modelReply(client, ["m"], {
        ...ask("و بعد؟"),
        history: [
          { role: "user", content: "قدرت خرید" },
          { role: "assistant", content: "۴ میلیارد تومان است." },
        ],
      }),
    );
    const sent = JSON.stringify((requests[0] as unknown as { messages: unknown[] }).messages);
    expect(sent).toContain("۴ میلیارد تومان است.");
    expect(sent).not.toContain("[[");
    expect(sent).not.toContain('"kind"');
  });

  it("treats silence as a failure, so the retry button appears", async () => {
    const { client } = fakeClient([]);
    await expect(collect(modelReply(client, ["m"], ask("سلام")))).rejects.toThrow(/nothing/);
  });

  it("offers only the drawing tool, and tells the model to do the maths itself", async () => {
    const { client, requests } = fakeClient([{ content: "سلام" }]);
    await collect(modelReply(client, ["m"], ask("سلام")));
    const body = requests[0] as unknown as { tools: { function: { name: string } }[]; tool_choice: string; messages: { content: string }[] };
    expect(body.tools.map((t) => t.function.name)).toEqual(["show_cards"]);
    expect(body.tool_choice).toBe("auto");
    expect(body.messages[0]!.content).toContain("خودت حساب کن");
    expect(body.messages[0]!.content).toContain("pricePerMeterMin");
  });

  it("tells the model that a voice answer is heard, not read", async () => {
    const heard = fakeClient([{ content: "سلام" }]);
    await collect(modelReply(heard.client, ["m"], { ...ask("قدرت خرید"), voice: true }));
    expect((heard.requests[0] as unknown as { messages: { content: string }[] }).messages[0]!.content).toContain("شنیده می‌شود");

    const typed = fakeClient([{ content: "سلام" }]);
    await collect(modelReply(typed.client, ["m"], ask("قدرت خرید")));
    expect((typed.requests[0] as unknown as { messages: { content: string }[] }).messages[0]!.content).not.toContain("شنیده می‌شود");
  });

  it("drops suggestions that are a model name, and keeps the Persian questions", async () => {
    expect(cleanSuggestions(["glm-4-flash", "  گپ‌جی‌پی‌تی ", "دیپ‌سیک", "Which areas fit my budget?", "محله‌ها؟", "محله‌ها؟", "کدام محله به بودجه‌ام می‌خورد؟"])).toEqual(["محله‌ها؟", "کدام محله به بودجه‌ام می‌خورد؟"]);
    expect(cleanSuggestions(["glm-4-flash", "gapgpt/deepseek-v4.1-flash", "GPT-4o"])).toEqual([]);
    expect(cleanSuggestions(undefined)).toEqual([]);

    // A weak model that echoes itself still leaves the user a usable chip.
    const { client } = fakeClient([{ content: "جواب" }, ...cards({ blocks: [power], suggestions: ["glm-4-flash"] })]);
    const events = await collect(modelReply(client, ["m"], ask("قدرت خرید")));
    expect(events.at(-1)).toMatchObject({ type: "done", suggestions: ["چه کارهایی بلدی؟"] });
  });

  it("asks a saved profile to be calculated, without spending tokens on a choice", async () => {
    const { client, requests } = fakeClient([{ content: "حساب کردم" }]);
    await collect(modelReply(client, ["m"], { ...ask(""), event: "profile-saved" }));
    const sent = requests[0] as unknown as { messages: { role: string; content: string }[] };
    expect(sent.messages.at(-1)?.content).toContain("پروفایل");
  });

  it("sends gpt-6 the parameters it accepts, and falls back when it is refused", async () => {
    const sent: Record<string, unknown>[] = [];
    const create = async (body: Record<string, unknown>) => {
      sent.push(body);
      if (body.model === "gpt-6-luna") throw new Error("400");
      return (async function* () {
        yield { choices: [{ delta: { content: "سلام" } }] };
      })();
    };
    const client = { chat: { completions: { create } } } as unknown as OpenAI;
    const events = await collect(modelReply(client, ["gpt-6-luna", "other"], ask("سلام")));
    expect(events.map((e) => e.type)).toEqual(["delta", "done"]);
    expect(sent[0]).toMatchObject({ reasoning_effort: "none", max_completion_tokens: 4000 });
    expect(sent[0]).not.toHaveProperty("max_tokens");
    expect(sent[1]).toMatchObject({ model: "other", max_tokens: 4000 });
  });
});
