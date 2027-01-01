"use client";

import { Bell, BookOpen, Bookmark, CreditCard, Download, FileText, Headset, History, LifeBuoy, LogIn, Receipt, Settings, Volume2, Wallet } from "lucide-react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Page } from "@/components/layout/page";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { ListRow } from "@/components/ui/list-row";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/states";
import { Switch } from "@/components/ui/switch";
import { APP_NAME } from "@/constants/app";
import { routes } from "@/constants/routes";
import { useHydrated } from "@/hooks/use-hydrated";
import { useMiniApp } from "@/components/mini-app/mini-app-provider";
import { faDigits, faNumber } from "@/lib/format";
import { deleteAccountAndReset, signOutEverywhere } from "@/stores/bootstrap";
import { useTinyTts } from "@/hooks/use-tiny-tts";
import { useChatStore } from "@/stores/chat-store";
import { usePlans } from "@/stores/catalog-store";
import { useLibraryStore } from "@/stores/library-store";
import { useUiStore } from "@/stores/ui-store";
import { useUserStore, type Preferences } from "@/stores/user-store";
import type { ThemePreference } from "@/types";

export function ProfileView() {
  const hydrated = useHydrated();
  const { platform } = useMiniApp();
  const session = useUserStore((s) => s.session);
  const unread = useLibraryStore((s) => s.notifications.filter((n) => !n.read).length);
  const plan = useLibraryStore((s) => s.plan);
  const credits = useLibraryStore((s) => s.credits);
  const plans = usePlans();

  const links = [
    [Wallet, "پروفایل مالی", "دارایی، نقدشوندگی و هدف", routes.assets],
    [History, "گفتگوهای من", "متنی و صوتی", routes.history],
    [Bookmark, "مناطق ذخیره‌شده", "محله‌های منتخب", routes.saved],
    [FileText, "گزارش‌ها", "مقایسه‌های ذخیره‌شده", routes.reports],
    [BookOpen, "دوره‌های من", "آموزش‌های فعال", routes.myCourses],
    [CreditCard, "طرح و اعتبار", `${plans.find((p) => p.id === plan)?.name ?? "رایگان"} · ${faNumber(credits)} اعتبار`, routes.plans],
    [Receipt, "سفارش‌ها", "وضعیت پرداخت‌ها", routes.orders],
    [Headset, "پیگیری مشاوره", "درخواست‌های کارشناس", routes.consultStatus],
    [Bell, "اعلان‌ها", unread ? `${faNumber(unread)} خوانده‌نشده` : "همه خوانده شده", routes.notifications],
    [Settings, "تنظیمات", "ظاهر، داده و حریم خصوصی", routes.settings],
    [LifeBuoy, "پشتیبانی", "سؤال‌های متداول و تیکت", routes.support],
  ] as const;

  return (
    <Page title="حساب من" back={routes.home}>
      {!hydrated ? (
        <Skeleton />
      ) : (
        <>
          <Card className="space-y-2">
            <h2 className="text-lg font-extrabold">{session ? session.name : "کاربر مهمان"}</h2>
            <p className="text-[13px] text-muted">
              {session ? (session.phone ? faDigits(session.phone) : platform === "bale" ? "وارد شده با بله" : "وارد شده با تلگرام") : "برای تجربه کامل وارد شو؛ بدون ورود هم همه‌چیز روی همین دستگاه کار می‌کند."}
            </p>
            {session ? (
              <Button
                variant="outline"
                onClick={async () => {
                  await signOutEverywhere();
                  useUiStore.getState().showToast("از حساب خارج شدی");
                }}
              >
                خروج از حساب
              </Button>
            ) : (
              <ButtonLink href={routes.login}>
                <LogIn size={17} aria-hidden /> ورود
              </ButtonLink>
            )}
          </Card>
          <ul className="grid gap-2 md:grid-cols-1">
            {links.map(([icon, title, subtitle, href]) => (
              <li key={href}>
                <ListRow icon={icon} title={title} subtitle={subtitle} href={href} />
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  );
}

/** The server writes the file: everything it holds about this account. */
function exportData() {
  const link = document.createElement("a");
  link.href = "/api/me/export";
  link.download = "melkara-data.json";
  link.click();
}

export function SettingsView() {
  const router = useRouter();
  const hydrated = useHydrated();
  const tts = useTinyTts();
  const { supported, refreshCacheState } = tts;
  // Fill in whether the on-device voice is already stored in this browser (no download is started).
  useEffect(() => {
    if (supported) refreshCacheState();
  }, [supported, refreshCacheState]);
  const preferences = useUserStore((s) => s.preferences);
  const set = (patch: Partial<Preferences>) => {
    useUserStore.getState().setPreferences(patch);
    // Rewrite persisted chats immediately so the history preference applies now.
    if ("saveHistory" in patch) useChatStore.setState({});
  };
  const toast = useUiStore.getState().showToast;

  return (
    <Page title="تنظیمات" back={routes.profile}>
      {!hydrated ? (
        <Skeleton />
      ) : (
        <>
          <ChoiceChips
            legend="ظاهر برنامه"
            name="theme"
            options={[
              { value: "system", label: "مطابق دستگاه" },
              { value: "light", label: "روشن" },
              { value: "dark", label: "تاریک" },
            ]}
            checked={undefined}
            key={preferences.theme}
            ref={(el) => {
              if (el) el.checked = el.value === preferences.theme;
            }}
            onChange={(e) => set({ theme: e.target.value as ThemePreference })}
          />
          <ChoiceChips
            legend="سبک پاسخ"
            name="answerStyle"
            options={[
              { value: "concise", label: "کوتاه" },
              { value: "detailed", label: "مفصل‌تر" },
            ]}
            key={preferences.answerStyle}
            ref={(el) => {
              if (el) el.checked = el.value === preferences.answerStyle;
            }}
            onChange={(e) => set({ answerStyle: e.target.value as Preferences["answerStyle"] })}
          />
          <Switch label="پیشنهاد دوره‌ها" description="نمایش آموزش مرتبط در گفتگو" checked={preferences.courseSuggestions} onChange={(v) => set({ courseSuggestions: v })} />
          <Switch label="اعلان‌ها" description="اعلان‌های داخل برنامه" checked={preferences.notifications} onChange={(v) => set({ notifications: v })} />
          <Switch label="ذخیره تاریخچه گفتگو" description="روی سرور؛ خاموش باشد فقط در همین مرورگر می‌ماند" checked={preferences.saveHistory} onChange={(v) => set({ saveHistory: v })} />

          <Card className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-extrabold">
              <Volume2 size={17} aria-hidden /> صدای پاسخ (داخل دستگاه)
            </h2>
            <ChoiceChips
              legend="صدا"
              name="ttsVoice"
              options={[
                { value: "parisa", label: "پریسا" },
                { value: "mana", label: "مانا (صدای واقعی استودیویی)" },
              ]}
              key={tts.voice}
              ref={(el) => {
                if (el) el.checked = el.value === tts.voice;
              }}
              onChange={(e) => tts.setVoice(e.target.value as "parisa" | "mana")}
            />
            <ChoiceChips
              legend="سرعت"
              name="ttsSpeed"
              options={[
                { value: "0.8", label: "۰٫۸×" },
                { value: "1", label: "۱×" },
                { value: "1.2", label: "۱٫۲×" },
                { value: "1.4", label: "۱٫۴×" },
              ]}
              key={tts.speed}
              ref={(el) => {
                if (el) el.checked = el.value === String(tts.speed);
              }}
              onChange={(e) => tts.setSpeed(Number(e.target.value))}
            />
            <ChoiceChips
              legend="زیر و بم"
              name="ttsPitch"
              options={[
                { value: "-2", label: "بم‌تر" },
                { value: "0", label: "طبیعی" },
                { value: "2", label: "زیرتر" },
              ]}
              key={tts.pitchShift}
              ref={(el) => {
                if (el) el.checked = el.value === String(tts.pitchShift);
              }}
              onChange={(e) => tts.setPitchShift(Number(e.target.value))}
            />
            {!tts.supported ? (
              <p className="text-[12px] leading-6 text-muted">این مرورگر صدای داخل دستگاه را پشتیبانی نمی‌کند؛ پاسخ‌ها با صدای پیش‌فرض دستگاه (در صورت وجود) خوانده می‌شوند.</p>
            ) : tts.status === "loading" ? (
              <div className="space-y-1">
                <p className="text-[12px] text-muted">{tts.label ?? "در حال آماده‌سازی…"}</p>
                <progress className="h-2 w-full accent-primary" max={1} value={tts.progress} aria-label="پیشرفت دانلود مدل صدا" />
              </div>
            ) : tts.status === "ready" ? (
              <p className="text-[12px] leading-6 text-muted">مدل روی همین دستگاه آماده است و بدون اینترنت کار می‌کند.</p>
            ) : tts.status === "error" ? (
              <div className="space-y-2">
                <p role="alert" className="text-[12px] font-bold leading-6 text-danger">
                  {tts.error ?? "آماده‌سازی صدا انجام نشد."}
                </p>
                <Button variant="secondary" onClick={() => void tts.prepare().catch(() => {})}>
                  تلاش دوباره
                </Button>
              </div>
            ) : tts.cached ? (
              <p className="text-[12px] leading-6 text-muted">مدل در این مرورگر ذخیره شده است (حدود ۴۸ مگابایت) و دوباره دانلود نمی‌شود.</p>
            ) : (
              <div className="space-y-2">
                <p className="text-[12px] leading-6 text-muted">مدل هنوز دانلود نشده (حدود ۴۸ مگابایت)؛ با اولین پخش دانلود و برای همیشه در همین مرورگر ذخیره می‌شود.</p>
                <Button variant="secondary" onClick={() => void tts.prepare().catch(() => {})}>
                  دانلود مدل
                </Button>
              </div>
            )}
            {tts.supported && tts.cached && tts.status !== "loading" && (
              <ConfirmButton
                question="مدل صدا از این مرورگر حذف شود؟ (حدود ۴۸ مگابایت آزاد می‌شود)"
                onConfirm={() => {
                  tts.clearCache();
                  toast("مدل صدا از این مرورگر حذف شد");
                }}
              >
                حذف مدل از این دستگاه
              </ConfirmButton>
            )}
            <p className="text-[11px] leading-5 text-muted">
              Powered by tiny-ava (Mehdi Allahyari / OncillaAI) —{" "}
              <a className="underline underline-offset-2" href="https://huggingface.co/mehdi-hf/tiny-ava" target="_blank" rel="noopener noreferrer">
                mehdi-hf/tiny-ava
              </a>
              . صدا داخل همان دستگاه ساخته می‌شود و جایی فرستاده نمی‌شود.
            </p>
          </Card>

          <h2 className="pt-2 text-sm font-bold">داده‌های من</h2>
          <Button variant="outline" full onClick={exportData}>
            <Download size={17} aria-hidden /> دریافت داده‌ها
          </Button>
          <ConfirmButton
            full
            question="همه گفتگوها حذف شود؟"
            onConfirm={() => {
              useChatStore.getState().clear();
              toast("تاریخچه پاک شد");
            }}
          >
            پاک کردن تاریخچه گفتگو
          </ConfirmButton>
          <ConfirmButton
            full
            question="حساب و همه داده‌های این دستگاه حذف شود؟ این کار برگشت ندارد."
            onConfirm={async () => {
              await deleteAccountAndReset();
              toast("حساب و داده‌ها حذف شد");
              router.push(routes.home);
            }}
          >
            حذف حساب
          </ConfirmButton>
          <Notice secure>
            داده‌هایت روی سرور خود {APP_NAME} نگه داشته می‌شود: پروفایل، گفتگوها، سفارش‌ها و گزارش‌ها. هر وقت بخواهی همه را یک‌جا می‌گیری یا حذف می‌کنی.
          </Notice>
        </>
      )}
    </Page>
  );
}
