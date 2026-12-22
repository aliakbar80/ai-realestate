import { ChevronLeft, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface Props {
  icon?: LucideIcon;
  title: ReactNode;
  subtitle?: ReactNode;
  href?: string;
  onClick?: () => void;
  trailing?: ReactNode;
  className?: string;
}

/** The «ردیف» pattern used across Figma: icon tile, two lines of text, chevron. */
export function ListRow({ icon: Icon, title, subtitle, href, onClick, trailing, className }: Props) {
  const interactive = Boolean(href || onClick);
  const classes = cn(
    "flex min-h-[62px] w-full items-center gap-3 rounded-control border border-line bg-surface px-3 py-2.5 text-start",
    interactive && "transition hover:border-primary",
    className,
  );
  const body = (
    <>
      {Icon && (
        <span className="grid size-10 shrink-0 place-items-center rounded-control bg-primary-soft text-primary-text">
          <Icon size={19} aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">{title}</span>
        {subtitle && <span className="block text-[11px] text-muted">{subtitle}</span>}
      </span>
      {trailing ?? (interactive && <ChevronLeft size={16} className="shrink-0 text-muted" aria-hidden />)}
    </>
  );

  if (href)
    return (
      <Link href={href} className={classes} onClick={onClick}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={classes}>
        {body}
      </button>
    );
  return <div className={classes}>{body}</div>;
}
