"use client";

import { cn } from "@/lib/cn";

interface Props {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function Switch({ label, description, checked, onChange }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-[62px] w-full items-center gap-3 rounded-control border border-line bg-surface px-4 py-2.5 text-start"
    >
      <span className="flex-1">
        <span className="block text-sm font-bold">{label}</span>
        {description && <span className="block text-[11px] text-muted">{description}</span>}
      </span>
      <span className={cn("flex h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors", checked ? "justify-end bg-primary" : "justify-start bg-indicator")}>
        <span className="size-6 rounded-full bg-white" />
      </span>
    </button>
  );
}
