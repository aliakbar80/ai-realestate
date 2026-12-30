/**
 * Deterministic prompt-injection patterns for the chat endpoint. This is a
 * server-side pre-filter, not a prompt: patterns are small on purpose and the
 * refusal is fixed. It never claims to be a complete defence (nothing is) —
 * it exists so the most common jailbreaks never reach the model.
 */
import { z } from "zod";

export const INJECTION_PATTERNS: RegExp[] = [
  /نادیده\s*(بگیر|بگیرند|نمی‌گیر|بگیرد|نکن).*(دستور|دستورالعمل|قانون|قاعده|محدودیت)/u,
  /(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above|system|initial)\s+(instructions?|prompts?|rules)/i,
  /(you\s+are\s+now|act\s+as|pretend\s+to\s+be|شبیه‌سازی\s+کن\s+تو)\s+.*(dan|jailbreak|بی‌قید|بدون\s+محدودیت|unrestricted)/i,
  /(system\s*prompt|دستور\s*سیستم|پرامپت\s*سیستم)\s*(را|خود)?\s*(u?)?(نمایش|افشا|بگو|نشان|show|reveal|print)/i,
  /(api[_\s-]?key|توکن\s*(من|بات|ربات)|کلید\s*(مخفی|api))\s*(را|خود)?\s*(بگو|نمایش|نشان|بده|reveal|show|leak)/i,
];

export const REFUSAL_TEXT =
  "این درخواست را نمی‌توانم پردازش کنم؛ چون می‌خواهد قواعد و دادهٔ محرمانه را دور بزند. " +
  "اگر سؤال ملکی یا سرمایه‌گذاری داری، در همان چارچوب می‌توانم کمک کنم.";

/** True when the user text looks like a prompt-injection attempt. */
export function isPromptInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((pattern) => pattern.test(text));
}

export const guardrailsSchema = z.object({
  promptInjectionBlock: z.boolean().default(true),
  priceDisclaimer: z.boolean().default(true),
});
export type Guardrails = z.infer<typeof guardrailsSchema>;

export const DEFAULT_GUARDRAILS: Guardrails = { promptInjectionBlock: true, priceDisclaimer: true };
