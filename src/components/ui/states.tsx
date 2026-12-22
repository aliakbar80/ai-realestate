import { CircleAlert, Inbox, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./button";

export function EmptyState({ icon: Icon = Inbox, title, description, action }: { icon?: LucideIcon; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-line px-6 py-10 text-center">
      <span className="grid size-14 place-items-center rounded-card bg-primary-soft text-primary-text">
        <Icon aria-hidden />
      </span>
      <p className="font-bold">{title}</p>
      {description && <p className="max-w-sm text-[13px] text-muted">{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message = "دریافت اطلاعات ناموفق بود.", onRetry }: { message?: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-card bg-danger-soft px-6 py-8 text-center text-danger">
      <CircleAlert aria-hidden />
      <p className="text-sm font-bold">{message}</p>
      <Button variant="outline" onClick={onRetry}>
        تلاش دوباره
      </Button>
    </div>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div role="status" aria-label="در حال بارگذاری" className="space-y-3">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="h-20 animate-pulse rounded-card bg-surface-2" />
      ))}
    </div>
  );
}
