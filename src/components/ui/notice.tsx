import { Info, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

export function Notice({ children, secure }: { children: ReactNode; secure?: boolean }) {
  const Icon = secure ? ShieldCheck : Info;
  return (
    <p className="flex gap-2 rounded-control bg-surface-2 px-3 py-2.5 text-xs leading-6 text-muted">
      <Icon size={16} className="mt-1 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
