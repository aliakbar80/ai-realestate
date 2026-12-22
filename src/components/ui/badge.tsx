import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const tones = {
  primary: "bg-primary-soft text-primary-text",
  teal: "bg-teal-soft text-teal-text",
  warn: "bg-warn-soft text-warn-text",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-surface-2 text-muted",
} as const;

export function Badge({ tone = "primary", className, children }: { tone?: keyof typeof tones; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex w-fit items-center gap-1.5 rounded-full px-[14px] py-1.5 text-xs font-bold", tones[tone], className)}>
      {children}
    </span>
  );
}
