"use client";

import { MessageCircle, Mic, Search, SquarePen } from "lucide-react";
import { useState } from "react";
import { Page } from "@/components/layout/page";
import { ButtonLink } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Input } from "@/components/ui/field";
import { ListRow } from "@/components/ui/list-row";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { routes } from "@/constants/routes";
import { useHydrated } from "@/hooks/use-hydrated";
import { relativeDay } from "@/lib/format";
import { useChatStore } from "@/stores/chat-store";

export function HistoryView() {
  const hydrated = useHydrated();
  const conversations = useChatStore((s) => s.conversations);
  const [query, setQuery] = useState("");
  const q = query.trim();
  const items = conversations
    .filter((c) => c.messages.length > 0)
    .filter((c) => !q || c.title.includes(q) || c.messages.some((m) => m.text.includes(q)))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <Page title="گفتگوهای من" back={routes.home}>
      <ButtonLink href={routes.chat} full>
        <SquarePen size={17} aria-hidden /> گفتگوی تازه
      </ButtonLink>
      <label className="relative block">
        <span className="sr-only">جستجو در گفتگوها</span>
        <Search size={17} className="absolute inset-y-0 start-3 my-auto text-muted" aria-hidden />
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جستجو در گفتگوها" className="ps-10" />
      </label>
      {!hydrated ? (
        <Skeleton />
      ) : items.length === 0 ? (
        <EmptyState icon={MessageCircle} title={q ? "نتیجه‌ای پیدا نشد" : "هنوز گفتگویی نداری"} />
      ) : (
        <ul className="space-y-3">
          {items.map((c) => (
            <li key={c.id} className="space-y-1">
              <ListRow
                icon={c.messages[0]?.source === "voice" ? Mic : MessageCircle}
                title={c.title}
                subtitle={`${relativeDay(c.updatedAt)} · ${c.topic}`}
                href={`${routes.chat}?c=${c.id}`}
              />
              <details className="text-xs">
                <summary className="w-fit cursor-pointer px-2 py-2 text-muted">مدیریت گفتگو</summary>
                <ConfirmButton question={`«${c.title}» حذف شود؟`} onConfirm={() => useChatStore.getState().removeConversation(c.id)}>
                  حذف گفتگو
                </ConfirmButton>
              </details>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
