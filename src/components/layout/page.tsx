"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useEmbedded } from "@/components/layout/embedded";
import { useMiniApp, useMiniAppBack } from "@/components/mini-app/mini-app-provider";
import { cn } from "@/lib/cn";

interface HeaderProps {
  title: string;
  back?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, back = "/", actions }: HeaderProps) {
  const router = useRouter();
  const { isMiniApp, haptic } = useMiniApp();
  // Inside a Mini App the native BackButton replaces the web back link.
  useMiniAppBack(() => {
    haptic("light");
    router.push(back);
  }, isMiniApp);
  return (
    <header className="sticky top-0 z-20 bg-bg/90 backdrop-blur">
      <div className="flex min-h-16 items-center gap-2 px-5 py-2">
        {!isMiniApp && (
          <Link href={back} aria-label="بازگشت" className="grid size-11 shrink-0 place-items-center rounded-control bg-surface">
            <ChevronRight size={19} aria-hidden />
          </Link>
        )}
        <h1 className="min-w-0 flex-1 truncate text-lg font-extrabold">{title}</h1>
        {actions}
      </div>
    </header>
  );
}

/** Standard screen: app bar + padded content column that widens on larger screens. */
export function Page({ children, footer, wide, ...header }: HeaderProps & { children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const embedded = useEmbedded();
  // Inside the chat there is no app bar: the chat panel provides title, back and close.
  if (embedded) {
    return (
      <div className="flex flex-col gap-3">
        {header.actions && <div className="flex justify-end gap-2">{header.actions}</div>}
        {children}
        {footer}
      </div>
    );
  }
  const column = cn("mx-auto w-full", wide ? "max-w-4xl" : "max-w-xl");
  return (
    <div className="flex min-h-dvh flex-col">
      <div className={column}>
        <PageHeader {...header} />
      </div>
      <div className={cn(column, "flex flex-1 flex-col gap-3 px-5 pt-3 pb-6")}>{children}</div>
      {footer && (
        <div className="sticky bottom-0 bg-bg/95 backdrop-blur">
          <div className={cn(column, "px-5 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]")}>{footer}</div>
        </div>
      )}
    </div>
  );
}

export function Intro({ eyebrow, title, description }: { eyebrow?: string; title: string; description?: string }) {
  return (
    <div className="space-y-1 pb-1">
      {eyebrow && <p className="text-xs font-bold text-primary-text">{eyebrow}</p>}
      <h2 className="text-2xl font-extrabold leading-10">{title}</h2>
      {description && <p className="text-[13px] leading-7 text-muted">{description}</p>}
    </div>
  );
}
