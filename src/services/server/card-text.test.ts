import { describe, expect, it } from "vitest";
import { cardText } from "./card-text";

const result = {
  kind: "result",
  title: "از هدف تا برنامه",
  headline: "قدم اول: عددها را روشن کنیم",
  rows: [{ label: "اطلاعات لازم", value: "بودجهٔ فعلی" }],
  note: "رشد قیمت تضمین‌شده نیست.",
  say: "بودجه‌ات را بگو.",
};

const run = (chunks: string[]) => {
  const filter = cardText();
  const text = chunks.map((chunk) => filter.push(chunk)).join("");
  const end = filter.finish();
  return { ...end, text: text + end.text };
};

describe("cards written inside the words", () => {
  it("turns the bracketed JSON into a card instead of showing it", () => {
    const raw = `اول بودجه‌ات را روشن کنیم.\n\n[[کارت‌های نشان‌داده‌شده: [${JSON.stringify(result)}]]] و بعد قدم بعدی.`;
    const { text, blocks } = run([raw]);
    expect(text).toBe("اول بودجه‌ات را روشن کنیم.\n\n و بعد قدم بعدی.");
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ kind: "result", title: "از هدف تا برنامه" });
  });

  it("holds an unfinished bracket back until it closes", () => {
    const json = `[${JSON.stringify(result)}]`;
    const filter = cardText();
    const first = filter.push(`می‌گویم [[کارت‌ها: ${json.slice(0, 40)}`);
    expect(first).toBe("می‌گویم ");
    const second = filter.push(`${json.slice(40)}]]`);
    expect(second).toBe("");
    expect(filter.finish().blocks).toHaveLength(1);
  });

  it("drops brackets that hold no card, and keeps ordinary text", () => {
    const { text, blocks } = run(["سلام ", "[[یادداشت: هیچ]]", " دنیا"]);
    expect(text).toBe("سلام  دنیا");
    expect(blocks).toEqual([]);
  });

  it("does not release a '[' that arrives split away from its twin", () => {
    const raw = `لازم دارم.\n\n[[کارت‌های نشان‌داده‌شده: [${JSON.stringify(result)}]]]\n\n- بعد با هم متراژ را حساب می‌کنیم.`;
    // The model stream can cut between the first and the second bracket.
    const chunks = raw.match(/[\s\S]{1,24}/g) ?? [];
    const { text, blocks } = run(chunks);
    expect(text).toContain("لازم دارم.");
    expect(text).toContain("بعد با هم متراژ");
    expect(text).not.toContain("[[");
    expect(text).not.toContain("kind");
    expect(blocks).toHaveLength(1);
  });

  it("does not touch text without brackets", () => {
    const { text, blocks } = run(["قدرت خریدت ", "۴ میلیارد تومان است."]);
    expect(text).toBe("قدرت خریدت ۴ میلیارد تومان است.");
    expect(blocks).toEqual([]);
  });
});
