import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-primary-ink hover:brightness-105",
  secondary: "bg-primary-soft text-primary-text hover:brightness-95",
  outline: "border border-line bg-surface text-fg hover:border-primary",
  ghost: "text-primary-text hover:bg-primary-soft",
  danger: "bg-danger-soft text-danger hover:brightness-95",
};

export const buttonClass = (variant: Variant = "primary", full = false, extra?: string) =>
  cn(
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-control px-[18px] text-sm font-bold transition",
    "disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-progress",
    variants[variant],
    full && "w-full",
    extra,
  );

type ButtonProps = ComponentProps<"button"> & { variant?: Variant; full?: boolean; loading?: boolean };

export function Button({ variant, full, loading, className, children, disabled, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, full, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant,
  full,
  className,
  children,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; full?: boolean; children: ReactNode }) {
  return (
    <Link className={buttonClass(variant, full, className)} {...props}>
      {children}
    </Link>
  );
}
