"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useMemo, type MouseEvent } from "react";
import { EmbeddedContext, type Embedded } from "@/components/layout/embedded";
import { routes } from "@/constants/routes";
import { useChatStore } from "@/stores/chat-store";
import type { ChatMessage } from "@/types";
import { openPanel } from "./open-panel";
import { resolvePanel } from "./panels";
import { followUp } from "./send-message";

interface Props {
  conversationId: string;
  message: ChatMessage;
  /** Only the newest panel is expanded, so two copies of a form never compete. */
  latest: boolean;
}

export function ChatPanel({ conversationId, message, latest }: Props) {
  const href = message.panel!;
  const panel = resolvePanel(href);

  const embedded = useMemo<Embedded>(() => {
    const update = (patch: Partial<ChatMessage>) => useChatStore.getState().updateMessage(conversationId, message.id, patch);
    return {
      profileSaved() {
        update({ panelClosed: true });
        followUp(conversationId, "profile-saved");
      },
      navigate(target, options) {
        // "Back to the chat / home" simply closes the panel: the user is already there.
        if (target === routes.home || target === routes.chat) {
          update({ panelClosed: true });
          return true;
        }
        if (!resolvePanel(target)) return false;
        const trail = message.panelTrail ?? [];
        update({ panel: target, panelTrail: options?.replace ? trail : [...trail, href] });
        return true;
      },
    };
  }, [conversationId, message.id, message.panelTrail, href]);

  if (!panel) return null;

  if (!latest || message.panelClosed) {
    return (
      <button
        type="button"
        onClick={() =>
          latest
            ? useChatStore.getState().updateMessage(conversationId, message.id, { panelClosed: false })
            : openPanel(conversationId, href)
        }
        className="flex min-h-12 w-full items-center gap-2 rounded-control border border-line bg-surface px-4 text-start text-[13px] font-bold"
      >
        <span className="flex-1">{panel.title}</span>
        <span className="text-xs text-primary-text">باز کردن</span>
        <ChevronLeft size={16} className="text-muted" aria-hidden />
      </button>
    );
  }

  const back = () => {
    const trail = message.panelTrail ?? [];
    useChatStore.getState().updateMessage(conversationId, message.id, { panel: trail.at(-1)!, panelTrail: trail.slice(0, -1) });
  };

  // Links inside the screen open in this same card instead of leaving the chat.
  const onLink = (event: MouseEvent) => {
    const link = (event.target as HTMLElement).closest("a");
    if (!link || link.target === "_blank" || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const target = link.getAttribute("href");
    if (target?.startsWith("/") && embedded.navigate(target)) event.preventDefault();
  };

  return (
    <section aria-label={panel.title} data-testid="chat-panel" className="scroll-mt-20 overflow-hidden rounded-card border border-line bg-bg">
      <div className="flex min-h-12 items-center gap-1 border-b border-line bg-surface px-2">
        {Boolean(message.panelTrail?.length) && (
          <button type="button" onClick={back} aria-label="مرحله قبل" className="grid size-10 place-items-center rounded-lg hover:bg-surface-2">
            <ChevronRight size={18} aria-hidden />
          </button>
        )}
        <p className="min-w-0 flex-1 truncate px-2 text-sm font-extrabold">{panel.title}</p>
        <button
          type="button"
          onClick={() => useChatStore.getState().updateMessage(conversationId, message.id, { panelClosed: true })}
          aria-label="بستن"
          className="grid size-10 place-items-center rounded-lg hover:bg-surface-2"
        >
          <X size={18} aria-hidden />
        </button>
      </div>
      <div onClickCapture={onLink} className="p-3">
        <EmbeddedContext.Provider value={embedded}>
          <div key={href}>{panel.render()}</div>
        </EmbeddedContext.Provider>
      </div>
    </section>
  );
}
