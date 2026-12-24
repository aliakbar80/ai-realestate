import type OpenAI from "openai";
import { describe, expect, it } from "vitest";
import type { ChatEvent } from "../types";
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
    const events = await collect(modelReply(client, "m", ask("قسط وام")));
    const block = events.find((e) => e.type === "block");
    expect(block?.type === "block" && block.block.kind === "loan" && block.block.monthly).toBe(10_000_000);
    expect(requests[1]!.messages.at(-1)).toMatchObject({ role: "tool" });
    expect(JSON.stringify(events)).not.toContain("secret");
    expect(events.at(-1)?.type).toBe("done");
  });

  it("answers directly without a tool, and survives a bad tool call", async () => {
    const plain = fakeClient([{ content: "سلام" }]);
    expect((await collect(modelReply(plain.client, "m", ask("سلام")))).map((e) => e.type)).toEqual(["delta", "done"]);
    const bad = fakeClient([{ tool_calls: [{ index: 0, id: "x", function: { name: "nope", arguments: "{" } }] }], [{ content: "باشه" }]);
    const events = await collect(modelReply(bad.client, "m", ask("سلام")));
    expect(events.some((e) => e.type === "block")).toBe(false);
    expect(bad.requests[1]!.messages.at(-1)?.content).toContain("error");
  });
});
