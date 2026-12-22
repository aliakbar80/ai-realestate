"use client";

import { ArrowUp, Mic, Square } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { routes } from "@/constants/routes";

const MAX_LENGTH = 1000;

interface Props {
  placeholder: string;
  onSend: (text: string) => boolean;
  streaming?: boolean;
  onStop?: () => void;
}

export function Composer({ placeholder, onSend, streaming, onStop }: Props) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  const resize = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (streaming || !value.trim() || !onSend(value)) return;
    setValue("");
    requestAnimationFrame(resize);
    ref.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // Enter sends, Shift+Enter adds a line; never interrupt IME composition.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };

  return (
    <form onSubmit={submit} className="flex items-end gap-2 rounded-card border border-line bg-surface p-1.5 focus-within:border-primary">
      <Link href={routes.voice} aria-label="شروع گفتگوی صوتی" className="grid size-11 shrink-0 place-items-center rounded-control bg-primary-soft text-primary-text">
        <Mic size={19} aria-hidden />
      </Link>
      <label className="flex-1">
        <span className="sr-only">پیام به ملک‌آرا</span>
        <textarea
          ref={ref}
          rows={1}
          value={value}
          maxLength={MAX_LENGTH}
          placeholder={placeholder}
          onChange={(e) => {
            setValue(e.target.value);
            resize();
          }}
          onKeyDown={onKeyDown}
          className="block min-h-11 w-full resize-none bg-transparent px-1 py-2.5 text-sm leading-6 outline-none placeholder:text-muted"
        />
      </label>
      {streaming ? (
        <button type="button" onClick={onStop} aria-label="توقف پاسخ" className="grid size-11 shrink-0 place-items-center rounded-control bg-primary text-white">
          <Square size={16} fill="currentColor" aria-hidden />
        </button>
      ) : (
        <button type="submit" aria-label="ارسال" disabled={!value.trim()} className="grid size-11 shrink-0 place-items-center rounded-control bg-primary text-white disabled:opacity-40">
          <ArrowUp size={19} aria-hidden />
        </button>
      )}
    </form>
  );
}
