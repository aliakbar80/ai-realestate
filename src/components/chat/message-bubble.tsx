"use client";

import { Check, Copy, Mic, RotateCcw } from "lucide-react";
import { useState } from "react";
import { PromoCard } from "@/components/chat/promo-card";
import { ListRow } from "@/components/ui/list-row";
import { cn } from "@/lib/cn";
import { timeOfDay } from "@/lib/format";
import { useUiStore } from "@/stores/ui-store";
import type { ChatMessage } from "@/types";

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
}

export function MessageBubble({ message, onRetry, onOpen }: Props) {
  const [copied, setCopied] = useState(false);
  const showToast = useUiStore((s) => s.showToast);
  const isUser = message.role === "user";

  const copy = async () => {
    const ok = await copyText(message.text);
    showToast(ok ? "پیام کپی شد" : "کپی انجام نشد");
    if (!ok) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <li className={cn("animate-rise flex flex-col gap-1.5", isUser ? "items-start" : "items-stretch")}>
      {!isUser && <p className="text-xs font-bold text-primary-text">ملک‌آرا</p>}
      <div
        className={cn(
          "max-w-[88%] rounded-control px-[18px] py-[13px] text-[15px] leading-7 break-words whitespace-pre-wrap",
          isUser ? "bg-primary-soft font-bold" : "w-fit border border-line bg-surface",
        )}
      >
        {message.status === "streaming" && !message.text ? <Typing /> : <span dir="auto">{message.text}</span>}
        {message.status === "stopped" && <span className="mt-1 block text-xs text-muted">پاسخ متوقف شد.</span>}
        {message.status === "error" && (
          <span role="alert" className="block text-sm font-bold text-danger">
            دریافت پاسخ ناموفق بود. اتصال را بررسی کن.
          </span>
        )}
      </div>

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
        {message.text && message.status !== "streaming" && (
          <button type="button" onClick={copy} aria-label="کپی پیام" className="grid size-8 place-items-center rounded-lg hover:bg-surface-2">
            {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          </button>
        )}
      </div>
    </li>
  );
}
