import { describe, expect, it } from "vitest";
import { wordsToText } from "./tinyasr-text";

describe("wordsToText", () => {
  it("joins plain words with single spaces", () => {
    expect(wordsToText([{ text: "سلام" }, { text: "خوبی؟" }])).toBe("سلام خوبی؟");
  });

  it("keeps join-marked words glued to the previous one", () => {
    expect(wordsToText([{ text: "he said" }, { text: "—", join: true }, { text: "hi" }, { text: "there" }])).toBe(
      "he said— hi there",
    );
  });

  it("passes newline words through as-is", () => {
    expect(wordsToText([{ text: "پاراگراف اول" }, { text: "\n" }, { text: "پاراگراف دوم" }])).toBe(
      "پاراگراف اول\nپاراگراف دوم",
    );
  });

  it("handles an empty decode", () => {
    expect(wordsToText([])).toBe("");
  });

  it("keeps ZWNJ and Persian punctuation intact", () => {
    expect(wordsToText([{ text: "می‌روم" }, { text: "بازار" }])).toBe("می‌روم بازار");
  });
});
