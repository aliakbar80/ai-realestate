"use client";

import type { ComponentProps, ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

/** Shared dark premium primitives for the admin area (independent of app theme). */

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cn("rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.06] to-white/[0.03] p-5 shadow-[0_18px_50px_rgba(0,0,0,0.35)] backdrop-blur", className)}>
      {children}
    </section>
  );
}

export function PanelTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-sm font-extrabold text-slate-100">{title}</h2>
      {hint && <p className="mt-0.5 text-[11px] leading-5 text-slate-500">{hint}</p>}
    </div>
  );
}

export function Kpi({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: string; accent?: "gold" | "teal" | "rose" | "blue" }) {
  const ring =
    accent === "teal" ? "from-teal-400/20 text-teal-300" : accent === "rose" ? "from-rose-400/20 text-rose-300" : accent === "blue" ? "from-sky-400/20 text-sky-300" : "from-amber-400/20 text-amber-300";
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
      <p className="text-[10px] font-bold tracking-wide text-slate-500">{label}</p>
      <p className={cn("mt-1.5 inline-flex rounded-xl bg-gradient-to-b px-2 py-0.5 text-2xl font-black tabular-nums", ring)}>{value}</p>
      {sub && <p className="mt-1.5 text-[10px] leading-4 text-slate-500">{sub}</p>}
    </div>
  );
}

export function Spinner({ label = "در حال بارگذاری…" }: { label?: string }) {
  return (
    <p role="status" className="flex items-center gap-2 text-xs text-slate-500">
      <Loader2 size={14} className="animate-spin" /> {label}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-slate-500">{children}</p>;
}

export function AdminButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#ffd54a] to-[#eab308] px-5 text-xs font-black text-[#14234f] shadow-[0_10px_30px_rgba(255,197,1,0.25)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export function AdminInput({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "min-h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-[#ffc501]/50",
        className,
      )}
      {...props}
    />
  );
}

export function AdminTextarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "min-h-20 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs leading-6 text-slate-100 placeholder:text-slate-500 outline-none focus:border-[#ffc501]/50",
        className,
      )}
      {...props}
    />
  );
}

export function AdminLabel({ children }: { children: ReactNode }) {
  return <span className="mb-1.5 block text-[11px] font-bold text-slate-400">{children}</span>;
}

export function StatusPill({ value, tone }: { value: string; tone?: "ok" | "warn" | "bad" | "neutral" }) {
  const cls =
    tone === "ok"
      ? "bg-emerald-400/10 text-emerald-300 ring-emerald-400/30"
      : tone === "warn"
        ? "bg-amber-400/10 text-amber-300 ring-amber-400/30"
        : tone === "bad"
          ? "bg-rose-400/10 text-rose-300 ring-rose-400/30"
          : "bg-slate-400/10 text-slate-300 ring-white/10";
  return <span className={cn("inline-flex rounded-lg px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset", cls)}>{value}</span>;
}
