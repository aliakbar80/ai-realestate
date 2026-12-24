import type { PromoSettings } from "@/stores/admin-store";
import type { ChatMessage, CoursePromo } from "@/types";

const RELEVANT = /محله|منطقه|ارزیابی|آموزش|دوره|بودجه|خرید/;

/** At most one sponsored card per conversation, and none when the user turned suggestions off. */
export function pickPromo(question: string, history: ChatMessage[], settings: PromoSettings, allowed: boolean): CoursePromo | undefined {
  const { enabled, ...promo } = settings;
  if (!enabled || !allowed || !RELEVANT.test(question) || history.some((m) => m.promo)) return undefined;
  return promo;
}
