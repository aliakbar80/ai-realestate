"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, ChevronDown, Menu, Search, ShieldCheck, X } from "lucide-react";
import { APP_NAME } from "@/constants/app";
import { routes } from "@/constants/routes";
import { cn } from "@/lib/cn";
import { SECTION_GROUPS, SECTIONS } from "./sections";

/**
 * Premium admin chrome: grouped icon sidebar, top bar with breadcrumb,
 * client-side section search, notifications shortcut and a profile menu.
 * RTL-first, responsive (sidebar becomes a drawer under lg).
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const active = SECTIONS.find((section) => pathname === routes.adminSection(section.slug) || (section.slug === "dashboard" && pathname === routes.admin));
  // Close the mobile drawer on navigation (state adjusted during render, not in an effect).
  const [prevPath, setPrevPath] = useState(pathname);
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setDrawer(false);
  }
  const q = query.trim().toLowerCase();
  const matches = q ? SECTIONS.filter((s) => `${s.nav} ${s.title}`.toLowerCase().includes(q)) : null;

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenu(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const sidebar = (
    <aside
      className={cn(
        "flex h-full w-[270px] shrink-0 flex-col border-e border-white/10 bg-gradient-to-b from-[#0b1220] via-[#111a30] to-[#0b1220] text-slate-300",
        "lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto",
      )}
    >
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
        <span aria-hidden className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-[#ffc501] to-[#c8920a] text-xl shadow-[0_8px_24px_rgba(255,197,1,0.35)]">✦</span>
        <div className="min-w-0">
          <p className="text-lg leading-6 font-black text-white">{APP_NAME}</p>
          <p className="text-[10px] font-semibold tracking-wide text-slate-400">مرکز عملیات هوش‌مصنوعی · Nexus</p>
        </div>
        <button type="button" onClick={() => setDrawer(false)} className="ms-auto rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden" aria-label="بستن منو">
          <X size={18} />
        </button>
      </div>

      <nav aria-label="ناوبری مدیریت" className="flex-1 overflow-y-auto px-3 py-4">
        {SECTION_GROUPS.map((group) => {
          const items = (matches ?? SECTIONS).filter((s) => s.group === group);
          if (!items.length) return null;
          return (
            <div key={group} className="mb-5">
              <p className="px-3 pb-2 text-[10px] font-extrabold tracking-[0.14em] text-slate-500">{group}</p>
              <ul className="space-y-1">
                {items.map((section) => {
                  const href = routes.adminSection(section.slug);
                  const isActive = active?.slug === section.slug;
                  const Icon = section.icon;
                  return (
                    <li key={section.slug}>
                      <Link
                        href={href}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "group flex min-h-11 items-center gap-3 rounded-xl px-3 text-[13px] font-semibold transition-colors",
                          isActive
                            ? "bg-gradient-to-l from-[#ffc501]/15 to-transparent text-[#ffd54a] ring-1 ring-inset ring-[#ffc501]/30"
                            : "text-slate-400 hover:bg-white/5 hover:text-slate-100",
                        )}
                      >
                        <Icon size={17} strokeWidth={1.8} className={cn("shrink-0", isActive ? "text-[#ffc501]" : "text-slate-500 group-hover:text-slate-200")} />
                        <span className="flex-1">{section.nav}</span>
                        {isActive && <span aria-hidden className="size-1.5 rounded-full bg-[#ffc501]" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
        {matches && matches.length === 0 && <p className="px-3 text-xs text-slate-500">چیزی با این نام پیدا نشد.</p>}
      </nav>

      <div className="border-t border-white/10 px-5 py-4">
        <p className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
          <ShieldCheck size={13} className="text-emerald-400" />
          همهٔ تغییرات سمت سرور اعمال می‌شود
        </p>
        <Link href={routes.home} className="mt-2 block text-[11px] font-semibold text-slate-500 transition-colors hover:text-slate-200">
          ← بازگشت به اپلیکیشن
        </Link>
      </div>
    </aside>
  );

  return (
    <div dir="rtl" className="min-h-dvh bg-[#0d1326] text-slate-200 lg:flex">
      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="منوی مدیریت">
          <button className="absolute inset-0 bg-black/60 backdrop-blur-sm" aria-label="بستن" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 right-0">{sidebar}</div>
        </div>
      )}
      <div className="hidden lg:block">{sidebar}</div>

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center gap-2 border-b border-white/10 bg-[#0d1326]/85 px-4 py-2 backdrop-blur-xl sm:px-6">
          <button type="button" onClick={() => setDrawer(true)} className="rounded-xl border border-white/10 p-2 text-slate-300 hover:bg-white/5 lg:hidden" aria-label="باز کردن منو">
            <Menu size={18} />
          </button>
          <nav aria-label="مسیر صفحه" className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
            <span>مرکز عملیات</span>
            <span aria-hidden>/</span>
            <span className="text-slate-200">{active?.nav ?? "پنل مدیریت"}</span>
          </nav>

          <div className="order-3 ms-auto flex w-full items-center gap-2 sm:order-none sm:w-auto">
            <label className="relative flex-1 sm:w-56 lg:w-64">
              <Search size={14} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-500" />
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && matches?.[0]) {
                    window.location.href = routes.adminSection(matches[0].slug);
                  }
                }}
                type="search"
                placeholder="جستجوی بخش‌های پنل…"
                aria-label="جستجوی بخش‌های پنل"
                className="h-11 w-full rounded-xl border border-white/10 bg-white/5 ps-9 pe-3 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-[#ffc501]/50"
              />
            </label>
            <Link href={routes.adminSection("tickets")} className="relative rounded-xl border border-white/10 p-2.5 text-slate-300 hover:bg-white/5" aria-label="تیکت‌های پشتیبانی">
              <Bell size={17} />
            </Link>
            <div className="relative" ref={menuRef}>
              <button type="button" onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-haspopup="menu" className="flex items-center gap-2 rounded-xl border border-white/10 px-2 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/5">
                <span aria-hidden className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-[#1b2e66] to-[#3b5bdb] text-[11px] font-black text-white ring-1 ring-white/20">و</span>
                <span className="hidden sm:inline">مدیر سامانه</span>
                <ChevronDown size={14} className={cn("transition-transform", menu && "rotate-180")} />
              </button>
              {menu && (
                <div role="menu" className="absolute end-0 z-40 mt-2 w-52 overflow-hidden rounded-2xl border border-white/10 bg-[#151d36] p-2 shadow-2xl">
                  <Link role="menuitem" href={routes.settings} className="block rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/5">تنظیمات حساب</Link>
                  <Link role="menuitem" href={routes.adminSection("users")} className="block rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/5">مدیریت کاربران</Link>
                  <Link role="menuitem" href={routes.home} className="block rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-400 hover:bg-white/5">خروج به اپلیکیشن</Link>
                </div>
              )}
            </div>
          </div>
        </header>

        <main id="main" className="min-w-0 flex-1 overflow-x-hidden px-4 py-5 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
