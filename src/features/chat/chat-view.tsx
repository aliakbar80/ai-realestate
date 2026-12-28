"use client";

import { History, MessageCircle, SquarePen } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Composer } from "@/components/chat/composer";
import { QuotaPaused } from "@/components/chat/quota-paused";
import { MessageBubble } from "@/components/chat/message-bubble";
import { SuggestionChips } from "@/components/chat/suggestion-chips";
import { HeaderButton, HeaderLink } from "@/components/layout/header-button";
import { Page } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { routes } from "@/constants/routes";
import { useHydrated } from "@/hooks/use-hydrated";
import { stopSpeaking } from "@/lib/speech/speaker";
import { faNumber } from "@/lib/format";
import { useAdminStore } from "@/stores/admin-store";
import { useChatStore } from "@/stores/chat-store";
import { useUiStore } from "@/stores/ui-store";
import { ChatPanel } from "./chat-panel";
import { openPanel } from "./open-panel";
import { currentQuota, useChatQuota } from "./quota";
import { retryReply, sendMessage, stopReply } from "./send-message";

const STARTERS = ["قدرت خرید من چقدر است؟", "کدام محله به بودجه‌ام می‌خورد؟", "طلا را نگه دارم یا ملک بخرم؟", "چه کارهایی بلدی؟"];

export function ChatView() {
  const router = useRouter();
  const id = useSearchParams().get("c");
  const hydrated = useHydrated();
  const conversation = useChatStore((s) => s.conversations.find((c) => c.id === id));
  const messages = conversation?.messages ?? [];
  const last = messages.at(-1);
  const streaming = last?.status === "streaming";
  const latestPanel = messages.findLast((m) => m.panel);
  // Panels are not replies, so the suggestions of the last reply stay available.
  const lastReply = messages.findLast((m) => !m.panel);
  const bottom = useRef<HTMLDivElement>(null);
  const quota = useChatQuota();
  const welcome = useAdminStore((s) => s.chatbot.welcome);
  const warnAt = useAdminStore((s) => s.limit.warnAt);
  const paused = hydrated && quota.exhausted && !streaming;

  const send = (text: string, options?: { voice: boolean }) => {
    if (conversation) return sendMessage(conversation.id, text, options);
    if (currentQuota().exhausted || !useAdminStore.getState().chatbot.active) return sendMessage("", text);
    const newId = useChatStore.getState().createConversation();
    router.replace(`${routes.chat}?c=${newId}`, { scroll: false });
    return sendMessage(newId, text, options);
  };

  // A prompt typed on another screen (home composer, suggestion) starts a new conversation.
  useEffect(() => {
    if (!hydrated) return;
    const { pendingVoice: voice, takePendingPrompt } = useUiStore.getState();
    const prompt = takePendingPrompt();
    if (!prompt || currentQuota().exhausted || !useAdminStore.getState().chatbot.active) return;
    const newId = useChatStore.getState().createConversation();
    router.replace(`${routes.chat}?c=${newId}`, { scroll: false });
    sendMessage(newId, prompt, { voice });
  }, [hydrated, router]);

  // Leaving the chat silences it (the check skips React's development re-mount).
  useEffect(() => () => queueMicrotask(() => window.location.pathname !== routes.chat && stopSpeaking()), []);

  useEffect(() => {
    if (!messages.length) return;
    // A newly opened screen is tall: show it from its top, not its end.
    if (last?.panel) document.getElementById(`msg-${last.id}`)?.scrollIntoView({ block: "start" });
    else bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length, last?.id, last?.panel, last?.text, last?.parts?.length, last?.activity, last?.status]);

  const showPlans = () => {
    if (conversation) return openPanel(conversation.id, routes.plans);
    const newId = useChatStore.getState().createConversation();
    router.replace(`${routes.chat}?c=${newId}`, { scroll: false });
    openPanel(newId, routes.plans);
  };

  const newChat = () => {
    router.push(routes.chat);
  };

  return (
    <Page
      title="گفتگو با vahidi ai"
      actions={
        <>
          <HeaderButton label="گفتگوی تازه" icon={SquarePen} onClick={newChat} />
          <HeaderLink href={routes.history} label="تاریخچه گفتگوها" icon={History} />
        </>
      }
      footer={
        paused ? (
          <QuotaPaused total={quota.total} choosingPlan={latestPanel?.panel === routes.plans && !latestPanel.panelClosed} onShowPlans={showPlans} />
        ) : (
          <div className="space-y-2">
            {hydrated && quota.limited && quota.remaining > 0 && quota.remaining <= warnAt && (
              <p role="status" className="rounded-control bg-warn-soft px-3 py-2 text-xs font-bold text-warn-text">
                {faNumber(quota.remaining)} پیام رایگان باقی مانده است.
              </p>
            )}
            {!streaming && lastReply?.suggestions && <SuggestionChips items={lastReply.suggestions} onPick={send} />}
            <Composer placeholder="بودجه یا سؤال بعدی را بنویس" onSend={send} streaming={streaming} onStop={() => conversation && stopReply(conversation.id)} />
          </div>
        )
      }
    >
      {!hydrated ? (
        <Skeleton />
      ) : messages.length === 0 ? (
        <div className="my-auto space-y-4">
          <EmptyState
            icon={MessageCircle}
            title={id && !conversation ? "این گفتگو پیدا نشد" : "گفتگوی تازه"}
            description={`${welcome} (پاسخ‌ها در این نسخه نمایشی‌اند.)`}
          />
          <SuggestionChips items={STARTERS} onPick={send} />
        </div>
      ) : (
        <>
          {conversation && conversation.topic !== "گفتگوی تازه" && <Badge>{conversation.topic}</Badge>}
          <ol aria-label="پیام‌ها" aria-live="polite" aria-relevant="additions" className="space-y-4">
            {messages.map((message) =>
              message.panel ? (
                <li key={message.id} id={`msg-${message.id}`} className="scroll-mt-20">
                  <ChatPanel conversationId={conversation!.id} message={message} latest={message.id === latestPanel?.id} />
                </li>
              ) : (
                <MessageBubble
                  key={message.id}
                  message={message}
                  onRetry={() => retryReply(conversation!.id, message.id)}
                  onOpen={(href) => openPanel(conversation!.id, href)}
                  onAsk={send}
                />
              ),
            )}
          </ol>
          <div ref={bottom} className="scroll-mb-48" />
        </>
      )}
    </Page>
  );
}
