"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { APP_NAME } from "@/constants/app";
import { routes } from "@/constants/routes";
import { cn } from "@/lib/cn";
import { faNumber } from "@/lib/format";
import { SECTIONS } from "./sections";

/** Standalone navigation of the admin area (Figma «ناوبری مستقل»). */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="shrink-0 bg-[#111827] px-[13px] py-3.5 text-white lg:sticky lg:top-0 lg:h-dvh lg:w-[220px] lg:overflow-y-auto">
        <p className="text-[22px] font-extrabold">✦ {APP_NAME}</p>
        <p className="mb-2 text-[10px] font-bold text-[#aab4cc]">مرکز عملیات و مدیریت</p>
        <nav aria-label="ناوبری مدیریت">
          <ul className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:gap-[3px] lg:overflow-visible">
            {SECTIONS.map((section, index) => {
              const href = section.slug ? routes.adminSection(section.slug) : routes.admin;
              const active = pathname === href;
              return (
                <li key={section.slug} className="shrink-0">
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-2 rounded-lg px-[9px] text-xs whitespace-nowrap lg:min-h-6",
                      active ? "bg-[#342663] font-bold text-[#f6f2ff]" : "text-[#d0d7ea] hover:bg-white/10",
                    )}
                  >
                    <span className="flex-1">{section.nav}</span>
                    <span aria-hidden className="text-[9px] font-bold text-[#8e9aba]">
                      {faNumber(index + 1)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Link href={routes.home} className="mt-2 flex min-h-11 items-center px-[9px] text-xs text-[#aab4cc] hover:text-white">
          بازگشت به بخش کاربر
        </Link>
      </aside>
      <main id="main" className="mx-auto w-full max-w-4xl min-w-0 flex-1 space-y-4 px-4 py-[19px] lg:px-6">
        {children}
      </main>
    </div>
  );
}
