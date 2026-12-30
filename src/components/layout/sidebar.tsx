"use client";

import {
  Bell, BookOpen, History, House, LifeBuoy, MapPin, MessageCircle, Mic, Settings, Sparkles, TrendingUp, UserRound, Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_NAME, APP_TAGLINE } from "@/constants/app";
import { routes } from "@/constants/routes";
import { useMiniApp } from "@/components/mini-app/mini-app-provider";
import { cn } from "@/lib/cn";

const items = [
  { href: routes.home, label: "خانه", icon: House },
  { href: routes.chat, label: "گفتگوی متنی", icon: MessageCircle },
  { href: routes.voice, label: "گفتگوی صوتی", icon: Mic },
  { href: routes.intake, label: "شناخت مالی", icon: Wallet },
  { href: routes.areas, label: "پیشنهاد مناطق", icon: MapPin },
  { href: routes.market, label: "بازار طلا و ارز", icon: TrendingUp },
  { href: routes.courses, label: "آموزش‌ها", icon: BookOpen },
  { href: routes.history, label: "تاریخچه", icon: History },
  { href: routes.notifications, label: "اعلان‌ها", icon: Bell },
  { href: routes.profile, label: "حساب من", icon: UserRound },
  { href: routes.settings, label: "تنظیمات", icon: Settings },
  { href: routes.support, label: "پشتیبانی", icon: LifeBuoy },
];

/** Desktop navigation. Figma is mobile-first, so below `lg` the header buttons are used. */
export function Sidebar() {
  const pathname = usePathname();
  const { isMiniApp } = useMiniApp();
  // Inside a Mini App shell the sidebar is replaced by the host's own chrome — Mini Apps feel native, not embedded-web.
  if (isMiniApp) return null;
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-4 overflow-y-auto border-e border-line bg-surface p-4 lg:flex">
      <Link href={routes.home} className="flex items-center gap-3 px-2 py-1">
        <span className="grid size-11 place-items-center rounded-control bg-primary-soft text-primary-text">
          <Sparkles size={19} aria-hidden />
        </span>
        <span>
          <span className="block text-[21px] leading-tight font-extrabold">{APP_NAME}</span>
          <span className="block text-[11px] text-muted">{APP_TAGLINE}</span>
        </span>
      </Link>
      <nav aria-label="ناوبری اصلی">
        <ul className="space-y-1">
          {items.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-bold",
                    active ? "bg-primary-soft text-primary-text" : "text-muted hover:bg-surface-2 hover:text-fg",
                  )}
                >
                  <Icon size={18} aria-hidden />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
