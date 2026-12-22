"use client";

import { Bell, BookOpen, Bookmark, CreditCard, Download, FileText, Headset, History, LifeBuoy, LogIn, Receipt, Settings, Wallet } from "lucide-react";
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
import { faDigits, faNumber } from "@/lib/format";
import { PLANS } from "@/mocks/plans";
import { useChatStore } from "@/stores/chat-store";
import { useLibraryStore } from "@/stores/library-store";
import { useUiStore } from "@/stores/ui-store";
import { useUserStore, type Preferences } from "@/stores/user-store";
import type { ThemePreference } from "@/types";

export function ProfileView() {
  const hydrated = useHydrated();
  const session = useUserStore((s) => s.session);
  const unread = useLibraryStore((s) => s.notifications.filter((n) => !n.read).length);
  const plan = useLibraryStore((s) => s.plan);
  const credits = useLibraryStore((s) => s.credits);

  const links = [
    [Wallet, "پروفایل مالی", "دارایی، نقدشوندگی و هدف", routes.assets],
    [History, "گفتگوهای من", "متنی و صوتی", routes.history],
    [Bookmark, "مناطق ذخیره‌شده", "محله‌های منتخب", routes.saved],
    [FileText, "گزارش‌ها", "مقایسه‌های ذخیره‌شده", routes.reports],
    [BookOpen, "دوره‌های من", "آموزش‌های فعال", routes.myCourses],
    [CreditCard, "طرح و اعتبار", `${PLANS.find((p) => p.id === plan)?.name} · ${faNumber(credits)} اعتبار`, routes.plans],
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
            <p className="text-[13px] text-muted">{session ? faDigits(session.phone) : "برای تجربه کامل وارد شو؛ بدون ورود هم همه‌چیز روی همین دستگاه کار می‌کند."}</p>
            {session ? (
              <Button
                variant="outline"
                onClick={() => {
                  useUserStore.getState().setSession(null);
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

function exportData() {
  const { profile, preferences } = useUserStore.getState();
  const { conversations } = useChatStore.getState();
  const { savedAreas, orders, consults, tickets, reports } = useLibraryStore.getState();
  const blob = new Blob([JSON.stringify({ profile, preferences, conversations, savedAreas, orders, consults, tickets, reports }, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "melkara-data.json";
  link.click();
  URL.revokeObjectURL(url);
}

export function SettingsView() {
  const router = useRouter();
  const hydrated = useHydrated();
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
          <Switch label="ذخیره تاریخچه گفتگو" description="روی همین دستگاه" checked={preferences.saveHistory} onChange={(v) => set({ saveHistory: v })} />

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
            onConfirm={() => {
              useUserStore.getState().reset();
              useChatStore.getState().clear();
              useLibraryStore.getState().reset();
              toast("حساب و داده‌ها حذف شد");
              router.push(routes.home);
            }}
          >
            حذف حساب
          </ConfirmButton>
          <Notice secure>{APP_NAME} در این نسخه هیچ داده‌ای به سرور نمی‌فرستد.</Notice>
        </>
      )}
    </Page>
  );
}
