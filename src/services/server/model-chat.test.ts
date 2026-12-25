import type OpenAI from "openai";
import { describe, expect, it } from "vitest";
import type { ChatEvent } from "../types";
import { toolDefinitions } from "@/features/assistant/tools";
import { modelReply } from "./model-chat";

/** A client that answers with the given stream chunks, one list per request. */
function fakeClient(...turns: object[][]) {
  const requests: { messages: { role: string; content?: string | null }[] }[] = [];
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

const ask = (text: string) => ({ text, history: [], context: { profile: null } });

describe("model reply", () => {
  it("runs the chosen tool in the app and hands the result back to the model", async () => {
    const { client, requests } = fakeClient(
      [
        { reasoning_content: "secret thoughts" },
        { tool_calls: [{ index: 0, id: "a", function: { name: "loan_calculator", arguments: '{"amount":120000000,' } }] },
        { tool_calls: [{ index: 0, function: { arguments: '"annualPercent":0,"months":12}' } }] },
      ],
      [{ content: "تحلیل" }],
    );
    const events = await collect(modelReply(client, ["m"], ask("قسط وام")));
    const block = events.find((e) => e.type === "block");
    expect(block?.type === "block" && block.block.kind === "loan" && block.block.monthly).toBe(10_000_000);
    expect(requests[1]!.messages.at(-1)).toMatchObject({ role: "tool" });
    expect(JSON.stringify(events)).not.toContain("secret");
    expect(events.at(-1)?.type).toBe("done");
  });

  it("answers directly without a tool, and survives a bad tool call", async () => {
    const plain = fakeClient([{ content: "سلام" }]);
    expect((await collect(modelReply(plain.client, ["m"], ask("سلام")))).map((e) => e.type)).toEqual(["delta", "done"]);
    const bad = fakeClient([{ tool_calls: [{ index: 0, id: "x", function: { name: "nope", arguments: "{" } }] }], [{ content: "باشه" }]);
    const events = await collect(modelReply(bad.client, ["m"], ask("سلام")));
    expect(events.some((e) => e.type === "block")).toBe(false);
    expect(bad.requests[1]!.messages.at(-1)?.content).toContain("error");
  });

  it("tells the model that a voice answer is heard, not read", async () => {
    const { client, requests } = fakeClient([{ content: "سلام" }]);
    await collect(modelReply(client, ["m"], { ...ask("قدرت خرید من چقدر است"), voice: true }));
    const sent = requests[0] as unknown as { messages: { role: string; content: string }[] };
    expect(sent.messages[0]!.content).toContain("شنیده می‌شود");

    const typed = fakeClient([{ content: "سلام" }]);
    await collect(modelReply(typed.client, ["m"], ask("قدرت خرید من چقدر است")));
    expect((typed.requests[0] as unknown as { messages: { content: string }[] }).messages[0]!.content).not.toContain("شنیده می‌شود");
  });

  it("leaves the tool choice to the model, with every tool on offer", async () => {
    const { client, requests } = fakeClient([{ content: "سلام" }]);
    await collect(modelReply(client, ["m"], ask("سلام")));
    const body = requests[0] as unknown as { tools: { function: { name: string } }[]; tool_choice: string; messages: { role: string; content: string }[] };
    const all = toolDefinitions();
    expect(body.tools.map((t) => t.function.name)).toEqual(all.map((t) => t.function.name));
    expect(all.length).toBeGreaterThan(20);
    expect(body.tool_choice).toBe("auto");
    expect(body.messages[0]!.content).toContain("خودت تصمیم بگیر");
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
