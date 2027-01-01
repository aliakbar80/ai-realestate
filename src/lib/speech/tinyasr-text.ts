/**
 * Persian text from TinyASR word objects.
 * The engine emits one word at a time; `join` marks words glued to the previous one
 * (no space in between, e.g. punctuation or ZWNJ-joined parts). Newline words pass through as-is.
 */
export interface TinyasrWord {
  text: string;
  start?: number;
  end?: number;
  join?: boolean;
}

const NEWLINE = /^\n+$/;

export function wordsToText(words: TinyasrWord[]): string {
  let out = "";
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const prev = i > 0 ? words[i - 1]! : undefined;
    // Newlines and words glued to their predecessor never take a leading space.
    const glued = word.join === true || NEWLINE.test(word.text) || (prev !== undefined && NEWLINE.test(prev.text));
    out += (i > 0 && !glued ? " " : "") + word.text;
  }
  return out;
}
