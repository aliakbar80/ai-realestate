"use client";

import { MessageCircle, Mic, MicOff, Pause, Phone, PhoneOff, Play, RotateCcw, Square, Text, Volume2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Page } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Orb, type OrbMood } from "@/components/voice/orb";
import { Waveform } from "@/components/voice/waveform";
import { routes } from "@/constants/routes";
import { checkVoice, unlockAudio } from "@/lib/speech/speaker";
import { useHydrated } from "@/hooks/use-hydrated";
import { useMicrophone } from "@/hooks/use-microphone";
import { useVoiceSession } from "@/hooks/use-voice-session";
import { cn } from "@/lib/cn";
import { useChatStore } from "@/stores/chat-store";
import { useUiStore } from "@/stores/ui-store";
import { openPanel } from "@/features/chat/open-panel";
import { useChatQuota } from "@/features/chat/quota";
import type { VoiceStatus } from "./machine";

const COPY: Record<VoiceStatus, { pill: string; title: string; hint: string; mood: OrbMood }> = {
  idle: { pill: "آمادهٔ شروع", title: "هر وقت آماده‌ای شروع کن", hint: "بودجه، دارایی و سؤالت را با زبان خودت بگو.", mood: "idle" },
  connecting: { pill: "در حال اتصال…", title: "در حال اتصال", hint: "چند لحظه صبر کن.", mood: "thinking" },
  listening: { pill: "اتصال زنده", title: "دارم گوش می‌دهم", hint: "راحت صحبت کن؛ متن گفتگو پایین نمایش داده می‌شود.", mood: "listening" },
  thinking: { pill: "اتصال زنده", title: "دارم بررسی می‌کنم", hint: "بودجه و محدودیت‌ها را کنار هم می‌گذارم.", mood: "thinking" },
  speaking: { pill: "اتصال زنده", title: "vahidi ai در حال پاسخ است", hint: "برای پرسیدن سؤال بعدی، پاسخ را متوقف کن.", mood: "speaking" },
  muted: { pill: "میکروفون خاموش", title: "میکروفون خاموش است", hint: "برای ادامه، میکروفون را روشن کن.", mood: "muted" },
  paused: { pill: "مکث", title: "گفتگو متوقف است", hint: "هر وقت خواستی ادامه بده.", mood: "muted" },
  disconnected: { pill: "اتصال قطع شد", title: "ارتباط برقرار نیست", hint: "اینترنت را بررسی کن و دوباره وصل شو. متن گفتگو ذخیره شده است.", mood: "disconnected" },
};

function Control({ label, onClick, disabled, variant = "plain", children }: { label: string; onClick: () => void; disabled?: boolean; variant?: "plain" | "primary" | "danger"; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="flex w-16 flex-col items-center gap-1 disabled:opacity-40">
      <span
        className={cn(
          "grid place-items-center rounded-full",
          variant === "primary" ? "size-16 bg-primary text-primary-ink" : "size-12 bg-surface-2 text-fg",
          variant === "danger" && "bg-danger-soft text-danger",
        )}
      >
        {children}
      </span>
      <span className="text-[11px] font-bold text-muted">{label}</span>
    </button>
  );
}

export function VoiceView() {
  const router = useRouter();
  const params = useSearchParams();
  const autoStart = params.get("start") === "1";
  // `?demo=1` plays the scripted sample: no microphone, same design as Figma.
  const wantsDemo = params.get("demo") === "1";
  const hydrated = useHydrated();
  const { model, status, lines, conversationId, demo, start, end, toggleMute, togglePause, stopResponse, finishTurn } = useVoiceSession();
  const mic = useMicrophone();
  const [showTranscript, setShowTranscript] = useState(false);
  const transcriptEnd = useRef<HTMLLIElement>(null);
  const copy = COPY[status];
  const live = status !== "idle" && status !== "disconnected";
  const quota = useChatQuota();
  const blocked = hydrated && quota.exhausted;

  const testSound = async () => {
    unlockAudio();
    const result = await checkVoice();
    useUiStore.getState().showToast(result.message);
  };

  const begin = () => {
    // Mobile browsers only play sound that a tap started.
    unlockAudio();
    start({ demo: wantsDemo });
  };

  useEffect(() => {
    if (!hydrated || !autoStart || blocked) return;
    unlockAudio();
    start({ demo: wantsDemo });
    return end;
  }, [hydrated, autoStart, blocked, wantsDemo, start, end]);

  const stopMic = mic.stop;
  useEffect(() => {
    if (!live || model.muted || model.paused) stopMic();
  }, [live, model.muted, model.paused, stopMic]);

  useEffect(() => {
    transcriptEnd.current?.scrollIntoView({ block: "nearest" });
  }, [lines.length, showTranscript]);

  const toText = () => {
    end();
    router.push(conversationId ? `${routes.chat}?c=${conversationId}` : routes.chat);
  };

  // Plans open inside the conversation, not on their own page.
  const showPlans = () => {
    const store = useChatStore.getState();
    const recent = store.conversations.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    const id = conversationId ?? recent?.id ?? store.createConversation();
    openPanel(id, routes.plans);
    router.push(`${routes.chat}?c=${id}`);
  };

  return (
    <div data-theme="dark" className="min-h-dvh bg-bg text-fg">
      <Page
        title="گفتگوی صوتی"
        footer={
          <div className="flex min-h-[66px] items-start justify-center gap-[22px]">
            {!live ? (
              <>
                <Control label="متنی" onClick={toText}>
                  <MessageCircle size={20} aria-hidden />
                </Control>
                <Control label={status === "disconnected" ? "اتصال دوباره" : "شروع"} variant="primary" onClick={begin} disabled={!hydrated || blocked}>
                  {status === "disconnected" ? <RotateCcw size={24} aria-hidden /> : <Phone size={24} aria-hidden />}
                </Control>
              </>
            ) : (
              <>
                <Control label="متنی" onClick={toText}>
                  <MessageCircle size={20} aria-hidden />
                </Control>
                <Control label={model.paused ? "ادامه" : "مکث"} onClick={togglePause}>
                  {model.paused ? <Play size={20} aria-hidden /> : <Pause size={20} aria-hidden />}
                </Control>
                <Control label={model.muted ? "وصل صدا" : "بی‌صدا"} variant="primary" onClick={toggleMute}>
                  {model.muted ? <MicOff size={24} aria-hidden /> : <Mic size={24} aria-hidden />}
                </Control>
                <Control label="متن گفتگو" onClick={() => setShowTranscript((v) => !v)}>
                  <Text size={20} aria-hidden />
                </Control>
                <Control label="پایان" variant="danger" onClick={end}>
                  <PhoneOff size={20} aria-hidden />
                </Control>
              </>
            )}
          </div>
        }
      >
        <p data-testid="voice-status" data-status={status} className="mx-auto flex items-center gap-2 rounded-card bg-surface-2 px-3 py-[5px] text-[11px] font-bold text-teal-text">
          <span aria-hidden>●</span> {copy.pill}
        </p>
        <Orb mood={copy.mood} level={mic.status === "on" ? mic.level : 0} className="mx-auto w-[248px] max-w-full" />
        <div aria-live="polite" className="space-y-1 text-center">
          <h2 className="text-xl font-extrabold">{copy.title}</h2>
          <p className="text-[13px] text-muted">{copy.hint}</p>
        </div>
        <Waveform active={status === "listening" || status === "speaking"} level={status === "listening" && mic.status === "on" ? mic.level : null} tone={status === "speaking" ? "primary" : "teal"} />

        {model.preparing && (
          <p data-testid="voice-preparing" className="text-center text-[11px] text-muted">
            پاسخ آماده است؛ صدایش که آماده شود می‌شنوی.
          </p>
        )}

        {(model.userText || model.assistantText) && live && (
          <div className="space-y-2 text-center text-sm leading-7">
            {model.userText && <p className="text-muted">«{model.userText}»</p>}
            {model.assistantText && <p className="font-bold">{model.assistantText}</p>}
          </div>
        )}

        {status === "listening" && (
          <Button variant="secondary" className="self-center" onClick={finishTurn}>
            تمام شد، پاسخ بده
          </Button>
        )}
        {live && <p className="text-center text-[11px] text-muted">پاسخ‌ها خودکار خوانده می‌شوند.</p>}
        <Button variant="ghost" className="self-center" onClick={testSound}>
          <Volume2 size={15} aria-hidden /> تست صدا
        </Button>
        {(status === "speaking" || status === "thinking") && (
          <Button variant="secondary" className="self-center" onClick={stopResponse}>
            <Square size={14} fill="currentColor" aria-hidden /> توقف پاسخ
          </Button>
        )}

        {live && mic.status !== "on" && !model.muted && !model.paused && (
          <Button variant="ghost" className="self-center" onClick={mic.start} loading={mic.status === "requesting"}>
            استفاده از میکروفون دستگاه (اختیاری)
          </Button>
        )}
        {(mic.status === "denied" || mic.status === "unavailable") && (
          <Notice>
            {mic.status === "denied" ? "اجازه میکروفون داده نشد." : "میکروفون در دسترس نیست."} برای گفتگوی صوتی لازم است؛ از دکمهٔ «شروع» دوباره اجازه بده یا متنی بپرس.
          </Notice>
        )}

        {showTranscript && (
          <section aria-label="متن گفتگو" className="rounded-card border border-line bg-surface p-4">
            {lines.length === 0 ? (
              <p className="text-center text-[13px] text-muted">هنوز متنی ثبت نشده است.</p>
            ) : (
              <ol className="max-h-64 space-y-3 overflow-y-auto text-[13px] leading-6">
                {lines.map((line) => (
                  <li key={line.id}>
                    <span className="font-bold text-primary-text">{line.role === "user" ? "تو" : "vahidi ai"}: </span>
                    {line.text}
                  </li>
                ))}
                <li ref={transcriptEnd} />
              </ol>
            )}
          </section>
        )}
        {blocked && (
          <div className="space-y-2 text-center">
            <p className="text-[13px] font-bold">سهمیهٔ رایگان تمام شده است.</p>
            <Button variant="secondary" onClick={showPlans}>مشاهده و خرید اشتراک</Button>
          </div>
        )}
        {demo ? (
          <Notice secure>این مرورگر نمی‌تواند صدا را بشنود. گفتگوی واقعی در کروم و اج رایگان است؛ برای بقیهٔ مرورگرها کلید سرور لازم است. الان پاسخ نمونه پخش می‌شود و صدایی ضبط یا ارسال نمی‌شود.</Notice>
        ) : (
          <Notice secure>صدا فقط برای تبدیل به متن به سرویس تشخیص گفتار می‌رود (در کروم و اج رایگان) و جایی ذخیره نمی‌شود.</Notice>
        )}
      </Page>
    </div>
  );
}
