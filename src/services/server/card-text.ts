/**
 * Some models write the cards into their own words, like
 * `[[کارت‌های نشان‌داده‌شده: [{"kind":"result", …}]]]`. Those brackets must never
 * reach the screen: the text around them is kept and the JSON inside becomes a
 * real card, drawn by the same renderer as `show_cards`.
 */
import { readCards } from "@/features/assistant/cards";
import type { ActionCard, ChatBlock } from "@/types";

const OPEN = "[[";
const CLOSE = "]]";
/** A held-back segment longer than this is text, not a card. */
const LIMIT = 3000;

function cardsInside(raw: string) {
  const text = raw.replace(/^[^\s]*?[:：]\s*/, "").replace(/```(?:json)?/g, "");
  const start = text.search(/[[{]/);
  if (start < 0) return null;
  const body = text.slice(start).trim();
  /** A bare list of cards, a single card, or the tool's own `{ blocks: … }` shape. */
  const normalize = (value: unknown) => {
    if (Array.isArray(value)) return readCards({ blocks: value });
    if (value && typeof value === "object" && "kind" in value) return readCards({ blocks: [value] });
    return readCards(value);
  };
  const tryParse = (value: string) => {
    try {
      const found = normalize(JSON.parse(value));
      return found.blocks.length ? found : null;
    } catch {
      return null;
    }
  };
  const whole = tryParse(body);
  if (whole) return whole;
  const end = Math.max(body.lastIndexOf("}"), body.lastIndexOf("]"));
  return end > 0 ? tryParse(body.slice(0, end + 1)) : null;
}

export interface CardText {
  /** Returns the part of the reply that is safe to show now. */
  push(chunk: string): string;
  /** Everything still held back, plus the cards found in it. */
  finish(): { text: string; blocks: ChatBlock[]; action?: ActionCard; suggestions?: string[] };
}

export function cardText(): CardText {
  let held = "";
  const blocks: ChatBlock[] = [];
  let action: ActionCard | undefined;
  let suggestions: string[] | undefined;

  const take = (inner: string, at: number) => {
    const found = cardsInside(inner);
    if (found) {
      blocks.push(...found.blocks);
      action ??= found.action;
      suggestions ??= found.suggestions;
    }
    return found ? at : -1;
  };

  return {
    push(chunk) {
      held += chunk;
      let out = "";
      for (;;) {
        const open = held.indexOf(OPEN);
        if (open < 0) {
          // A lone trailing "[" may be half of a "[[", so hold it back until we know.
          let keep = 0;
          for (let size = 1; size < OPEN.length; size += 1) if (held.endsWith(OPEN.slice(0, size))) keep = size;
          out += held.slice(0, held.length - keep);
          held = held.slice(held.length - keep);
          return out;
        }
        out += held.slice(0, open);
        held = held.slice(open);

        // The first `]]` may belong to the JSON itself (`…}]`), so keep trying
        // until the inside really is a card list.
        let close = held.indexOf(CLOSE, OPEN.length);
        let taken = -1;
        while (close >= 0) {
          taken = take(held.slice(OPEN.length, close), close);
          if (taken >= 0) break;
          close = held.indexOf(CLOSE, close + 1);
        }
        if (taken < 0) {
          const first = held.indexOf(CLOSE, OPEN.length);
          if (first < 0) {
            // Still being written: wait, unless it is clearly too long for a card.
            if (held.length <= LIMIT) return out;
            out += held;
            held = "";
            return out;
          }
          taken = first + CLOSE.length;
        } else {
          taken += CLOSE.length;
        }
        held = held.slice(taken);
      }
    },
    finish() {
      const text = held;
      held = "";
      return { text, blocks, action, suggestions };
    },
  };
}
