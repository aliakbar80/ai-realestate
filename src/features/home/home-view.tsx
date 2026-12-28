"use client";

import { History, MapPin, Mic, Moon, Sun, TrendingUp, UserRound, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Composer } from "@/components/chat/composer";
import { HeaderLink } from "@/components/layout/header-button";
import { Button } from "@/components/ui/button";
import { ListRow } from "@/components/ui/list-row";
import { Orb } from "@/components/voice/orb";
import { APP_NAME } from "@/constants/app";
import { routes } from "@/constants/routes";
import { useUiStore } from "@/stores/ui-store";
import { useUserStore } from "@/stores/user-store";

export function HomeView() {
  const router = useRouter();
  const ask = (prompt: string, options?: { voice: boolean }) => {
    useUiStore.getState().setPendingPrompt(prompt, options?.voice);
    router.push(routes.chat);
    return true;
  };

  const toggleTheme = () => {
    const dark = document.documentElement.dataset.theme === "dark";
    useUserStore.getState().setPreferences({ theme: dark ? "light" : "dark" });
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-xl items-center gap-2 px-5 py-3 lg:max-w-3xl">
        <HeaderLink href={routes.profile} label="حساب من" icon={UserRound} />
        <h1 className="flex-1 text-center text-[21px] font-extrabold">از کجا شروع کنیم؟</h1>
        <HeaderLink href={routes.history} label="تاریخچه گفتگوها" icon={History} />
      </header>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 px-5 py-3 lg:max-w-3xl">
        <div className="space-y-1">
          <p className="text-lg font-extrabold">سلام، من {APP_NAME} هستم</p>
          <p className="text-[13px] text-muted">مشاور هوشمند خرید و سرمایه‌گذاری ملک؛ بودجه و هدفت را بگو.</p>
        </div>

        <Link
          href={`${routes.voice}?start=1`}
          data-theme="dark"
          className="orb-card animate-rise flex min-h-[175px] items-center justify-between gap-2 overflow-hidden rounded-hero px-4 py-4 text-fg transition hover:brightness-110 sm:min-h-[220px] sm:px-8"
        >
          <span className="flex w-[172px] flex-col gap-1.5 sm:w-72">
            <span className="text-[11px] font-bold text-primary">گفتگوی صوتی</span>
            <span className="text-xl font-extrabold leading-8 sm:text-2xl">با من حرف بزن</span>
            <span className="text-xs leading-6 text-muted">سرمایه و سؤال‌هایت را راحت بگو.</span>
            <span className="mt-1 inline-flex min-h-11 w-fit items-center gap-2 rounded-control bg-primary px-4 text-sm font-bold text-primary-ink">
              <Mic size={17} aria-hidden /> شروع گفتگو
            </span>
          </span>
          <Orb className="w-40 sm:w-52" />
        </Link>

        <section aria-labelledby="suggestions" className="space-y-2">
          <h2 id="suggestions" className="text-sm font-bold">
            برای شروع یکی را انتخاب کن
          </h2>
          <div className="grid gap-2 lg:grid-cols-3">
            <ListRow icon={Wallet} title="قدرت خرید من چقدر است؟" subtitle="با بودجه، دارایی و نقدشوندگی" href={routes.intake} />
            <ListRow icon={MapPin} title="کدام محله به بودجه‌ام می‌خورد؟" subtitle="با دلیل، محدودیت و منبع" onClick={() => ask("کدام محله به بودجه‌ام می‌خورد؟")} />
            <ListRow icon={TrendingUp} title="طلا را نگه دارم یا ملک بخرم؟" subtitle="مقایسه سناریوها، بدون وعده سود" onClick={() => ask("طلا را نگه دارم یا ملک بخرم؟")} />
          </div>
        </section>

        <Button variant="ghost" onClick={toggleTheme} className="self-center">
          <Moon size={17} className="dark-hidden" aria-hidden />
          <Sun size={17} className="light-hidden" aria-hidden />
          <span className="dark-hidden">حالت تاریک</span>
          <span className="light-hidden">حالت روشن</span>
        </Button>
      </div>

      <div className="sticky bottom-0 bg-bg/95 backdrop-blur">
        <div className="mx-auto w-full max-w-xl px-5 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] lg:max-w-3xl">
          <Composer placeholder="سؤال درباره خرید یا سرمایه…" onSend={ask} />
        </div>
      </div>
    </div>
  );
}
