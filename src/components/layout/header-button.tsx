import type { LucideIcon } from "lucide-react";
import Link from "next/link";

const classes =
  "relative grid size-11 shrink-0 place-items-center rounded-control bg-surface text-fg transition hover:text-primary-text";

export function HeaderLink({ href, label, icon: Icon }: { href: string; label: string; icon: LucideIcon }) {
  return (
    <Link href={href} aria-label={label} title={label} className={classes}>
      <Icon size={19} aria-hidden />
    </Link>
  );
}

export function HeaderButton({ label, icon: Icon, onClick }: { label: string; icon: LucideIcon; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={classes}>
      <Icon size={19} aria-hidden />
    </button>
  );
}
