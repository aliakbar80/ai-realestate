"use client";

import { Page, Intro } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/states";
import { routes } from "@/constants/routes";
import { useHydrated } from "@/hooks/use-hydrated";
import { money } from "@/lib/format";
import { DEMO_PROFILE } from "@/mocks/seed";
import { useUserStore } from "@/stores/user-store";
import { calculateBuyingPower } from "./buying-power";
import { IntakeForm } from "./intake-form";
import { GOAL_LABELS } from "./intake-schema";

export function IntakeView() {
  const hydrated = useHydrated();
  const profile = useUserStore((s) => s.profile);
  return (
    <Page title="شناخت مالی" back={routes.home}>
      {hydrated ? <IntakeForm profile={profile} wizard /> : <Skeleton />}
    </Page>
  );
}

export function AssetsView() {
  const hydrated = useHydrated();
  const profile = useUserStore((s) => s.profile);
  return (
    <Page title="پروفایل مالی" back={routes.profile}>
      {!hydrated ? (
        <Skeleton />
      ) : (
        <>
          <Intro title="دارایی و هدف تو" description={profile ? "هر زمان وضعیتت تغییر کرد، اعداد را اصلاح کن." : "هنوز اطلاعاتی ثبت نکرده‌ای."} />
          <IntakeForm profile={profile} />
        </>
      )}
    </Page>
  );
}

export function PowerView() {
  const hydrated = useHydrated();
  const stored = useUserStore((s) => s.profile);
  const profile = stored ?? DEMO_PROFILE;
  const power = calculateBuyingPower(profile);
  const rows: [string, number][] = [
    ["نقدینگی", profile.cash],
    ["دارایی قابل تبدیل", power.usable - profile.cash],
    ["وام", power.loan],
    ["ذخیره اضطراری", -profile.reserve],
    ["هزینه معامله", -profile.transactionCost],
  ];

  return (
    <Page title="قدرت خرید" back={routes.intake}>
      {!hydrated ? (
        <Skeleton />
      ) : (
        <>
          {!stored && <Badge tone="warn">سناریوی نمونه — هنوز اطلاعات خودت را وارد نکرده‌ای</Badge>}
          <Card className="space-y-1 text-center">
            <p className="text-[13px] text-muted">پول قابل خرید</p>
            <p data-testid="buying-power" className="text-3xl font-extrabold text-primary-text">
              {money(power.power)}
            </p>
            <p className="text-xs text-muted">
              از کل دارایی {money(power.totalAssets)} · {GOAL_LABELS[profile.goal]}
            </p>
          </Card>
          <Card>
            <dl className="divide-y divide-line text-sm">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 py-2.5">
                  <dt className="text-muted">{label}</dt>
                  <dd className="font-bold">{money(value)}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Notice>ارزش دارایی، بودجه خرید نیست؛ فقط بخشی که حاضر به تبدیلش هستی حساب شده است. این برآورد توصیه مالی قطعی نیست.</Notice>
          <ButtonLink href={routes.areas} full>
            دیدن محله‌های متناسب
          </ButtonLink>
          <ButtonLink href={routes.scenario} variant="secondary" full>
            سناریوی «اگر / آنگاه»
          </ButtonLink>
          <ButtonLink href={routes.assets} variant="ghost" full>
            ویرایش اطلاعات
          </ButtonLink>
        </>
      )}
    </Page>
  );
}
