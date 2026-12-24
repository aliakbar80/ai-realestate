"use client";

import { Bell, FileText, Receipt } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Intro, Page } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/field";
import { ListRow } from "@/components/ui/list-row";
import { Notice } from "@/components/ui/notice";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { routes } from "@/constants/routes";
import { calculateBuyingPower } from "@/features/finance/buying-power";
import { useHydrated } from "@/hooks/use-hydrated";
import { createId } from "@/lib/id";
import { faNumber, money, relativeDay, toman } from "@/lib/format";
import { AREAS, findArea } from "@/mocks/areas";
import { PLANS } from "@/mocks/plans";
import { DEMO_PROFILE } from "@/mocks/seed";
import { useAdminStore } from "@/stores/admin-store";
import { REPORT_COST, useLibraryStore } from "@/stores/library-store";
import { useUiStore } from "@/stores/ui-store";
import { useUserStore } from "@/stores/user-store";

export function ReportsView() {
  const hydrated = useHydrated();
  const reports = useLibraryStore((s) => s.reports);
  const credits = useLibraryStore((s) => s.credits);
  const [a, setA] = useState(AREAS[0]!.slug);
  const [b, setB] = useState(AREAS[1]!.slug);
  const names = (pair: [string, string]) => pair.map((s) => findArea(s)?.name).join(" و ");

  const create = () => {
    const budget = calculateBuyingPower(useUserStore.getState().profile ?? DEMO_PROFILE).power;
    const ok = useLibraryStore.getState().addReport({ id: createId("rep"), title: "مقایسه دو محله", areas: [a, b], budget, createdAt: new Date().toISOString() });
    useUiStore.getState().showToast(ok ? "گزارش ساخته شد" : "اعتبار کافی نیست");
  };

  return (
    <Page title="گزارش‌ها" back={routes.profile}>
      {!hydrated ? (
        <Skeleton />
      ) : (
        <>
          <Card className="space-y-3">
            <h2 className="font-extrabold">گزارش مقایسه تازه</h2>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ["محله اول", a, setA],
                  ["محله دوم", b, setB],
                ] as const
              ).map(([label, value, set]) => (
                <Field key={label} label={label}>
                  {(a11y) => (
                    <Select {...a11y} value={value} onChange={(e) => set(e.target.value)}>
                      {AREAS.map((x) => (
                        <option key={x.slug} value={x.slug}>
                          {x.name}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              ))}
            </div>
            <p className="text-xs text-muted">
              هزینه: {faNumber(REPORT_COST)} اعتبار · موجودی: {faNumber(credits)} اعتبار
            </p>
            {credits >= REPORT_COST ? (
              <Button full onClick={create} disabled={a === b}>
                ساخت گزارش
              </Button>
            ) : (
              <ButtonLink href={routes.plans} full variant="secondary">
                افزایش اعتبار
              </ButtonLink>
            )}
          </Card>
          {reports.length === 0 ? (
            <EmptyState icon={FileText} title="گزارشی نداری" />
          ) : (
            reports.map((r) => (
              <ListRow
                key={r.id}
                icon={FileText}
                title={`${r.title} · ${names(r.areas)}`}
                subtitle={`${relativeDay(r.createdAt)} · بودجه ${money(r.budget)}`}
                href={`${routes.compare}?a=${r.areas[0]}&b=${r.areas[1]}`}
              />
            ))
          )}
        </>
      )}
    </Page>
  );
}

export function PlansView() {
  const hydrated = useHydrated();
  const current = useLibraryStore((s) => s.plan);
  const credits = useLibraryStore((s) => s.credits);
  const freeMessages = useAdminStore((s) => s.limit.freeMessages);
  const router = useRouter();
  return (
    <Page title="اشتراک و اعتبار" back={routes.profile}>
      <Intro
        title="طرح‌های اشتراک"
        description={`${faNumber(freeMessages)} پیام اول رایگان است؛ بعد از آن برای ارسال پیام تازه اشتراک لازم است.`}
      />
      {hydrated && <p className="text-[13px] font-bold">موجودی: {faNumber(credits)} اعتبار</p>}
      {PLANS.map((plan) => {
        const active = hydrated && current === plan.id;
        return (
          <Card key={plan.id} className={active ? "space-y-2 border-primary" : "space-y-2"}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">{plan.name}</h3>
              {active && <Badge>طرح فعلی</Badge>}
            </div>
            <p className="text-[13px] text-muted">{plan.description}</p>
            <p className="font-bold">{plan.price ? `${toman(plan.price)} · ${faNumber(plan.credits)} اعتبار` : "بدون هزینه"}</p>
            {plan.price > 0 && (
              <Button
                full
                variant={active ? "secondary" : "primary"}
                disabled={!hydrated}
                onClick={() => {
                  useLibraryStore.getState().choosePlan(plan);
                  useLibraryStore.getState().addOrder({ id: createId("ord"), title: `طرح ${plan.name}`, amount: plan.price, status: "paid", createdAt: new Date().toISOString() });
                  useUiStore.getState().showToast("طرح فعال شد (آزمایشی)");
                  // Coming from a paused chat: go back to that same conversation.
                  const chat = new URLSearchParams(window.location.search).get("chat");
                  if (chat !== null) router.push(chat ? `${routes.chat}?c=${encodeURIComponent(chat)}` : routes.chat);
                }}
              >
                {active ? "تمدید آزمایشی" : "انتخاب (پرداخت آزمایشی)"}
              </Button>
            )}
          </Card>
        );
      })}
      <Notice>سقف رایگان و قیمت‌ها نمونه‌اند و پرداخت واقعی انجام نمی‌شود. خرید دوره از اشتراک گفتگو جداست.</Notice>
    </Page>
  );
}

const ORDER_STATUS = { paid: ["پرداخت‌شده", "teal"], pending: ["در انتظار", "warn"], unpaid: ["پرداخت‌نشده", "neutral"] } as const;

export function OrdersView() {
  const hydrated = useHydrated();
  const orders = useLibraryStore((s) => s.orders);
  return (
    <Page title="سفارش‌ها" back={routes.profile}>
      {!hydrated ? (
        <Skeleton />
      ) : orders.length === 0 ? (
        <EmptyState icon={Receipt} title="سفارشی ثبت نشده است" action={<ButtonLink href={routes.courses}>دیدن دوره‌ها</ButtonLink>} />
      ) : (
        orders.map((o) => (
          <ListRow
            key={o.id}
            icon={Receipt}
            title={o.title}
            subtitle={`${relativeDay(o.createdAt)} · ${toman(o.amount)}`}
            trailing={<Badge tone={ORDER_STATUS[o.status][1]}>{ORDER_STATUS[o.status][0]}</Badge>}
          />
        ))
      )}
    </Page>
  );
}

export function NotificationsView() {
  const hydrated = useHydrated();
  const items = useLibraryStore((s) => s.notifications);
  return (
    <Page title="اعلان‌ها" back={routes.home}>
      {!hydrated ? (
        <Skeleton />
      ) : items.length === 0 ? (
        <EmptyState icon={Bell} title="اعلانی نداری" />
      ) : (
        <>
          <Button variant="ghost" className="self-end" disabled={items.every((n) => n.read)} onClick={() => useLibraryStore.getState().markRead()}>
            همه را خوانده‌شده کن
          </Button>
          {items.map((n, i) => (
            <ListRow
              key={`${n.id}-${i}`}
              icon={Bell}
              title={n.title}
              subtitle={`${relativeDay(n.createdAt)} · ${n.body}`}
              href={n.href}
              onClick={() => useLibraryStore.getState().markRead(n.id)}
              trailing={!n.read && <span className="size-2.5 rounded-full bg-primary" role="img" aria-label="خوانده‌نشده" />}
            />
          ))}
        </>
      )}
    </Page>
  );
}
