"use client";

import { ArrowUp, Mic, Square } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useMiniApp } from "@/components/mini-app/mini-app-provider";
import { cn } from "@/lib/cn";
import { dictate, type Dictation } from "@/lib/speech/dictation";
import { stopSpeaking, unlockAudio } from "@/lib/speech/speaker";
import { useUiStore } from "@/stores/ui-store";

const MAX_LENGTH = 1000;

interface Props {
  placeholder: string;
  /** `voice` means it was spoken, so the reply should be read aloud. */
  onSend: (text: string, options?: { voice: boolean }) => boolean;
  streaming?: boolean;
  onStop?: () => void;
}

export function Composer({ placeholder, onSend, streaming, onStop }: Props) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const { haptic } = useMiniApp();

  const resize = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (streaming || !value.trim() || !onSend(value)) return;
    haptic("light");
    setValue("");
    requestAnimationFrame(resize);
    ref.current?.focus();
  };

  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [modelProgress, setModelProgress] = useState<string | null>(null);
  const microphone = useRef<Dictation>(null);
  useEffect(() => () => microphone.current?.abort(), []);

  const toggleMic = () => {
    if (listening) return microphone.current?.stop();
    unlockAudio();
    stopSpeaking(); // don't record our own voice
    const show = (text: string) => {
      setValue(text.slice(0, MAX_LENGTH));
      requestAnimationFrame(resize);
    };
    microphone.current = dictate({
      onText: show,
      onProcessing: () => setProcessing(true),
      onModelProgress: (loaded, total) =>
        setModelProgress(
          total && total > 0
            ? `در حال دانلود مدل فارسی روی دستگاه… ${(loaded / 1e6).toFixed(1)} از ${(total / 1e6).toFixed(1)} مگابایت`
            : `در حال دانلود مدل فارسی روی دستگاه… ${(loaded / 1e6).toFixed(1)} مگابایت`,
        ),
      onEnd: (text) => {
        setListening(false);
        setProcessing(false);
        setModelProgress(null);
        if (text && onSend(text.slice(0, MAX_LENGTH), { voice: true })) show("");
      },
      onError: (message) => useUiStore.getState().showToast(message),
    });
    if (microphone.current) setListening(true);
    else useUiStore.getState().showToast("این مرورگر ضبط صدا ندارد؛ پیامت را بنویس.");
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // Enter sends, Shift+Enter adds a line; never interrupt IME composition.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };

  return (
    <form onSubmit={submit} className="flex items-end gap-2 rounded-card border border-line bg-surface p-1.5 focus-within:border-primary">
      <button
        type="button"
        onClick={toggleMic}
        disabled={streaming || processing}
        aria-label={listening ? "پایان صحبت و ارسال" : "صحبت کن"}
        aria-pressed={listening}
        className={cn("grid size-11 shrink-0 place-items-center rounded-control disabled:opacity-40", listening ? "animate-pulse bg-danger-soft text-danger" : "bg-primary-soft text-primary-text")}
      >
        <Mic size={19} aria-hidden />
      </button>
      <label className="flex-1">
        <span className="sr-only">پیام به vahidi ai</span>
        <textarea
          ref={ref}
          rows={1}
          value={value}
          maxLength={MAX_LENGTH}
          placeholder={modelProgress ?? (processing ? "دارم صدایت را به متن تبدیل می‌کنم…" : listening ? "دارم گوش می‌دهم…" : placeholder)}
          onChange={(e) => {
            setValue(e.target.value);
            resize();
          }}
          onKeyDown={onKeyDown}
          className="block min-h-11 w-full resize-none bg-transparent px-1 py-2.5 text-sm leading-6 outline-none placeholder:text-muted"
        />
      </label>
      {streaming ? (
        <button type="button" onClick={onStop} aria-label="توقف پاسخ" className="grid size-11 shrink-0 place-items-center rounded-control bg-primary text-primary-ink">
          <Square size={16} fill="currentColor" aria-hidden />
        </button>
      ) : (
        <button type="submit" aria-label="ارسال" disabled={!value.trim()} className="grid size-11 shrink-0 place-items-center rounded-control bg-primary text-primary-ink disabled:opacity-40">
          <ArrowUp size={19} aria-hidden />
        </button>
      )}
    </form>
  );
}
