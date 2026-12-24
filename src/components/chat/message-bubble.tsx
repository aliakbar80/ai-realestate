"use client";

import { createSpeaker, stopSpeaking, unlockAudio } from "@/lib/speech/speaker";
import { ReplyBlock } from "./reply-blocks";
import { Check, Copy, Mic, RotateCcw, Square, Volume2 } from "lucide-react";
import { useState } from "react";
import { PromoCard } from "@/components/chat/promo-card";
import { ListRow } from "@/components/ui/list-row";
import { cn } from "@/lib/cn";
import { timeOfDay } from "@/lib/format";
import { useUiStore } from "@/stores/ui-store";
import type { ChatMessage, MessagePart } from "@/types";

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API is unavailable in some embedded / insecure contexts.
    const area = document.createElement("textarea");
    area.value = text;
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

function Typing() {
  return (
    <span role="status" aria-label="ملک‌آرا در حال نوشتن است" className="flex h-6 items-center gap-1">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-1.5 rounded-full bg-primary" style={{ animation: `typing 1.1s ${i * 0.15}s infinite` }} />
      ))}
    </span>
  );
}

interface Props {
  message: ChatMessage;
  onRetry: () => void;
  onOpen: (href: string) => void;
  onAsk: (question: string) => void;
}

export function MessageBubble({ message, onRetry, onOpen, onAsk }: Props) {
  const [copied, setCopied] = useState(false);
  const showToast = useUiStore((s) => s.showToast);
  const isUser = message.role === "user";
  const speaking = useUiStore((s) => s.speakingId === message.id);

  const readAloud = () => {
    if (speaking) return stopSpeaking();
    unlockAudio();
    const speaker = createSpeaker(message.id);
    speaker.push(message.text);
    speaker.finish();
  };

  const copy = async () => {
    const ok = await copyText(message.text);
    showToast(ok ? "پیام کپی شد" : "کپی انجام نشد");
    if (!ok) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const parts: MessagePart[] = message.parts ?? (message.text ? [{ type: "text", text: message.text }] : []);
  const bubble = cn(
    "max-w-[88%] rounded-control px-[18px] py-[13px] text-[15px] leading-7 break-words whitespace-pre-wrap",
    isUser ? "bg-primary-soft font-bold" : "w-fit border border-line bg-surface",
  );

  return (
    <li className={cn("animate-rise flex flex-col gap-1.5", isUser ? "items-start" : "items-stretch")}>
      {!isUser && <p className="text-xs font-bold text-primary-text">ملک‌آرا</p>}
      {parts.map((part, index) =>
        part.type === "block" ? (
          <ReplyBlock key={index} block={part.block} onOpen={onOpen} onAsk={onAsk} />
        ) : (
          <div key={index} className={bubble}>
            <span dir="auto">{part.text}</span>
          </div>
        ),
      )}

      {message.status === "streaming" && (message.activity || parts.length === 0) && (
        <div className={cn(bubble, "flex items-center gap-2")}>
          <Typing />
          {message.activity && <span className="text-xs text-muted">{message.activity}</span>}
        </div>
      )}
      {message.offline && <p className="text-xs text-warn-text">مدل هوش مصنوعی در دسترس نبود؛ این پاسخ آزمایشی است.</p>}
      {message.status === "stopped" && <p className="text-xs text-muted">پاسخ متوقف شد.</p>}
      {message.status === "error" && (
        <p role="alert" className={cn(bubble, "text-sm font-bold text-danger")}>
          دریافت پاسخ ناموفق بود. اتصال را بررسی کن.
        </p>
      )}

      {message.status === "error" && (
        <button type="button" onClick={onRetry} className="flex min-h-11 w-fit items-center gap-2 text-[13px] font-bold text-primary-text">
          <RotateCcw size={15} aria-hidden /> تلاش دوباره
        </button>
      )}

      {message.promo && <PromoCard promo={message.promo} />}

      {message.actions && (
        <ul className="space-y-2">
          {message.actions.map((action) => (
            <li key={action.href + action.title}>
              <ListRow onClick={() => onOpen(action.href)} title={action.title} subtitle={action.description} />
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-2 text-[11px] text-muted">
        {message.source === "voice" && (
          <span className="flex items-center gap-1">
            <Mic size={12} aria-hidden /> صوتی
          </span>
        )}
        <time dateTime={message.createdAt}>{timeOfDay(message.createdAt)}</time>
        {!isUser && message.text && (speaking || message.status !== "streaming") && (
          <button type="button" onClick={readAloud} aria-label={speaking ? "توقف صدا" : "پخش صوتی"} className={cn("grid size-8 place-items-center rounded-lg hover:bg-surface-2", speaking && "text-primary-text")}>
            {speaking ? <Square size={13} fill="currentColor" aria-hidden /> : <Volume2 size={14} aria-hidden />}
          </button>
        )}
        {message.text && message.status !== "streaming" && (
          <button type="button" onClick={copy} aria-label="کپی پیام" className="grid size-8 place-items-center rounded-lg hover:bg-surface-2">
            {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          </button>
        )}
      </div>
    </li>
  );
}
