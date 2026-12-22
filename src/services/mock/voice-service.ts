import { money } from "@/lib/format";
import { calculateBuyingPower } from "@/features/finance/buying-power";
import { DEMO_PROFILE } from "@/mocks/seed";
import type { FinancialProfile } from "@/types";
import type { VoiceEvent, VoiceService, VoiceSession } from "../types";

function script(profile: FinancialProfile | null) {
  const p = profile ?? DEMO_PROFILE;
  const power = calculateBuyingPower(p);
  return [
    {
      user: "۵ میلیارد دارم؛ ۳ میلیارد نقد و ۲ میلیارد طلا",
      assistant: `با تبدیل بخشی از دارایی و نگه‌داشتن ${money(p.reserve)} ذخیره، حدود ${money(power.power)} توان خرید داری.`,
    },
    {
      user: "کدام محله‌ها را بررسی کنم؟",
      assistant: "با توجه به بودجه و ترجیح دسترسی، دو محلهٔ سلسبیل و جیحون برای بررسی مناسب‌اند.",
    },
    {
      user: "اگر طلا را نفروشم چه می‌شود؟",
      assistant: "توان خریدت کمتر می‌شود و باید سراغ متراژ کوچک‌تر یا محلهٔ دیگری برویم. در سناریوها می‌توانی مقایسه کنی.",
    },
  ];
}

/** Timed, scripted stand-in for a realtime speech service (no audio is sent anywhere). */
export class MockVoiceService implements VoiceService {
  constructor(private readonly speed = 1) {}

  connect(profile: FinancialProfile | null, onEvent: (event: VoiceEvent) => void): VoiceSession {
    const turns = script(profile);
    let turn = 0;
    let muted = false;
    let paused = false;
    let closed = false;
    let spoken = 0;
    let phase: "connecting" | "listening" | "thinking" | "speaking" = "connecting";
    let timers: ReturnType<typeof setTimeout>[] = [];

    const clear = () => {
      timers.forEach(clearTimeout);
      timers = [];
    };
    const after = (ms: number, run: () => void) => timers.push(setTimeout(run, ms * this.speed));
    const emit = (event: VoiceEvent) => {
      if (!closed) onEvent(event);
    };
    const current = () => turns[turn % turns.length]!;

    const listen = () => {
      clear();
      phase = "listening";
      if (muted || paused) return;
      const words = current().user.split(" ");
      words.forEach((_, i) =>
        after(300 * (i + 1), () => emit({ type: "user-transcript", text: words.slice(0, i + 1).join(" "), final: false })),
      );
      // The Figma prototype advances from «شنیدن» to «پردازش» after 4 seconds.
      after(4000, think);
    };
    const endSpeech = () => {
      clear();
      turn += 1;
      spoken = 0;
      emit({ type: "speech-ended" });
      listen();
    };
    const speak = () => {
      clear();
      phase = "speaking";
      const words = current().assistant.split(" ");
      const start = spoken;
      for (let i = start; i < words.length; i += 1) {
        after(180 * (i - start + 1), () => {
          spoken = i + 1;
          emit({ type: "assistant-speech", text: words.slice(0, i + 1).join(" "), final: i === words.length - 1 });
        });
      }
      after(180 * (words.length - start) + 1200, endSpeech);
    };
    const think = () => {
      clear();
      phase = "thinking";
      emit({ type: "user-transcript", text: current().user, final: true });
      emit({ type: "thinking" });
      after(1800, speak);
    };

    const start = () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        emit({ type: "disconnected" });
        return;
      }
      emit({ type: "connected" });
      listen();
    };
    after(700, start);

    return {
      setMuted: (next) => {
        muted = next;
        if (phase === "listening" && !paused) listen();
      },
      setPaused: (next) => {
        if (paused === next) return;
        paused = next;
        if (paused) clear();
        else if (phase === "connecting") after(300, start);
        else if (phase === "listening") listen();
        else if (phase === "thinking") after(600, speak);
        else speak();
      },
      stopResponse: () => {
        if (phase === "speaking" || phase === "thinking") endSpeech();
      },
      finishTurn: () => {
        if (phase === "listening" && !muted && !paused) think();
      },
      close: () => {
        closed = true;
        clear();
      },
    };
  }
}
