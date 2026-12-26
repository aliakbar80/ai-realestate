"use client";

import { Bookmark, BookmarkCheck, MapPin } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { HeaderLink } from "@/components/layout/header-button";
import { Intro, Page } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/field";
import { ListRow } from "@/components/ui/list-row";
import { Notice } from "@/components/ui/notice";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { Switch } from "@/components/ui/switch";
import { routes } from "@/constants/routes";
import { calculateBuyingPower } from "@/features/finance/buying-power";
import { useAsync } from "@/hooks/use-async";
import { useHydrated } from "@/hooks/use-hydrated";
import { faNumber, money } from "@/lib/format";
import { catalogArea, useAreas } from "@/stores/catalog-store";
import { DEMO_PROFILE } from "@/mocks/seed";
import { recommendationService } from "@/services";
import { useLibraryStore } from "@/stores/library-store";
import { useUiStore } from "@/stores/ui-store";
import { useUserStore } from "@/stores/user-store";
import type { Area } from "@/types";
import { FIT, SourceNote, priceRange, sizeRange } from "./area-parts";

function usePower() {
  const profile = useUserStore((s) => s.profile);
  return { profile: profile ?? DEMO_PROFILE, isDemo: !profile, ...calculateBuyingPower(profile ?? DEMO_PROFILE) };
}

const loadAreas = () => recommendationService.getAreas(0);

function AreaCard({ area, power }: { area: Area; power: number }) {
  return (
    <Card className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-extrabold">{area.name}</h3>
        <Badge tone={FIT[area.fit].tone}>{FIT[area.fit].label}</Badge>
      </div>
      <p className="text-[13px] text-muted">{area.summary}</p>
      <p className="text-sm font-bold">
        منطقه {faNumber(area.district)} · {sizeRange(power, area)}
      </p>
      <SourceNote area={area} />
      <ButtonLink href={routes.area(area.slug)} variant="secondary" full>
        جزئیات {area.name}
      </ButtonLink>
    </Card>
  );
}

export function AreasView() {
  const { state, retry } = useAsync(loadAreas);
  const { power, isDemo } = usePower();
  return (
    <Page title="پیشنهاد مناطق" back={routes.home} actions={<HeaderLink href={routes.saved} label="مناطق ذخیره‌شده" icon={Bookmark} />}>
      <Intro eyebrow={isDemo ? "سناریوی نمونه" : "بر اساس پروفایل تو"} title={`محله‌های متناسب با ${money(power)}`} />
      {state.status === "loading" && <Skeleton />}
      {state.status === "error" && <ErrorState onRetry={retry} />}
      {state.status === "success" && state.data.map((area) => <AreaCard key={area.slug} area={area} power={power} />)}
      <ButtonLink href={routes.compare} full>
        مقایسه محله‌ها
      </ButtonLink>
      <Notice>قیمت‌ها نمایشی‌اند و جایگزین بازدید و استعلام میدانی نیستند.</Notice>
    </Page>
  );
}

export function AreaDetailView({ area }: { area: Area }) {
  const { power } = usePower();
  const saved = useLibraryStore((s) => s.savedAreas.includes(area.slug));
  const toggle = () => {
    useLibraryStore.getState().toggleSavedArea(area.slug);
    useUiStore.getState().showToast(saved ? "از ذخیره‌ها حذف شد" : "محله ذخیره شد");
  };
  const rows = [
    ["قیمت حدودی", priceRange(area)],
    ["متراژ در بودجه تو", sizeRange(power, area)],
    ["دسترسی مترو", area.metro],
    ["مزیت‌ها", area.highlights],
  ] as const;

  return (
    <Page title={area.name} back={routes.areas}>
      <Intro eyebrow={`تهران · منطقه ${faNumber(area.district)}`} title={`چرا ${area.name}؟`} description={area.summary} />
      <Badge tone={FIT[area.fit].tone}>{FIT[area.fit].label}</Badge>
      <Card>
        <dl className="divide-y divide-line text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-muted">{label}</dt>
              <dd className="text-end font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <p className="rounded-control bg-warn-soft px-4 py-3 text-[13px] leading-7 text-warn-text">
        <b>محدودیت: </b>
        {area.limitation}
      </p>
      <SourceNote area={area} />
      <Button full onClick={toggle} aria-pressed={saved}>
        {saved ? <BookmarkCheck size={18} aria-hidden /> : <Bookmark size={18} aria-hidden />}
        {saved ? "ذخیره شده" : "ذخیره محله"}
      </Button>
      <ButtonLink href={`${routes.compare}?a=${area.slug}`} variant="secondary" full>
        مقایسه با محله دیگر
      </ButtonLink>
      <ButtonLink href={routes.consult} variant="ghost" full>
        مشاوره با کارشناس
      </ButtonLink>
    </Page>
  );
}

export function CompareView() {
  const params = useSearchParams();
  const { power } = usePower();
  const areas = useAreas();
  const first = catalogArea(params.get("a") ?? "") ?? areas[0]!;
  const [a, setA] = useState(first.slug);
  const [b, setB] = useState(catalogArea(params.get("b") ?? "")?.slug ?? areas.find((x) => x.slug !== first.slug)!.slug);
  const selected = [catalogArea(a)!, catalogArea(b)!];
  const rows: [string, (x: Area) => string][] = [
    ["تناسب", (x) => FIT[x.fit].label],
    ["قیمت هر متر", priceRange],
    ["متراژ در بودجه", (x) => sizeRange(power, x)],
    ["مترو", (x) => x.metro],
    ["خدمات", (x) => x.services],
    ["محدودیت", (x) => x.limitation],
    ["اطمینان داده", (x) => x.confidence],
  ];

  return (
    <Page title="مقایسه محله‌ها" back={routes.areas}>
      <div className="grid grid-cols-2 gap-3">
        {[
          ["محله اول", a, setA, b],
          ["محله دوم", b, setB, a],
        ].map((item) => {
          const [label, value, set, other] = item as [string, string, (v: string) => void, string];
          return (
            <Field key={label} label={label}>
              {(a11y) => (
                <Select {...a11y} value={value} onChange={(e) => set(e.target.value)}>
                  {areas.map((x) => (
                    <option key={x.slug} value={x.slug} disabled={x.slug === other}>
                      {x.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          );
        })}
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full table-fixed text-[13px]">
          <caption className="sr-only">مقایسه دو محله</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="w-24 p-3 text-start text-muted">
                معیار
              </th>
              {selected.map((x) => (
                <th key={x.slug} scope="col" className="p-3 text-start text-base">
                  {x.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, get]) => (
              <tr key={label} className="border-b border-line align-top last:border-0">
                <th scope="row" className="p-3 text-start font-normal text-muted">
                  {label}
                </th>
                {selected.map((x) => (
                  <td key={x.slug} className="p-3 font-bold leading-6">
                    {get(x)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Notice>داده نمایشی است؛ برای تصمیم نهایی بازدید و استعلام لازم است.</Notice>
      <ButtonLink href={routes.scenario} full>
        سناریوی «اگر / آنگاه»
      </ButtonLink>
    </Page>
  );
}

function ScenarioBody() {
  const areas = useAreas();
  const profile = useUserStore((s) => s.profile) ?? DEMO_PROFILE;
  const nonCash = profile.gold + profile.currency;
  const [convertible, setConvertible] = useState(Math.min(profile.convertible, nonCash));
  const [loan, setLoan] = useState(profile.loan === "loan");
  const base = calculateBuyingPower(profile);
  const next = calculateBuyingPower({ ...profile, convertible, loan: loan ? "loan" : "none", loanAmount: profile.loanAmount || 500_000_000 });
  const diff = next.power - base.power;

  return (
    <>
      <Intro title="اگر تصمیمت تغییر کند؟" description="مقدار تبدیل دارایی و وام را عوض کن و اثرش را ببین." />
      <Card className="space-y-2">
        <label htmlFor="convertible" className="flex justify-between gap-2 text-sm font-bold">
          <span>تبدیل طلا و ارز</span>
          <span className="text-primary-text">{money(convertible)}</span>
        </label>
        <input
          id="convertible"
          type="range"
          min={0}
          max={nonCash}
          step={50_000_000}
          value={convertible}
          onChange={(e) => setConvertible(Number(e.target.value))}
          disabled={nonCash === 0}
          className="h-11 w-full accent-primary"
          aria-valuetext={money(convertible)}
        />
        <div className="flex gap-2">
          <Button variant="outline" full onClick={() => setConvertible(0)}>
            نمی‌فروشم
          </Button>
          <Button variant="outline" full onClick={() => setConvertible(nonCash)}>
            همه را تبدیل کنم
          </Button>
        </div>
      </Card>
      <Switch label="با وام" description={money(profile.loanAmount || 500_000_000)} checked={loan} onChange={setLoan} />
      <Card className="text-center">
        <p className="text-[13px] text-muted">توان خرید در این سناریو</p>
        <p data-testid="scenario-power" className="text-2xl font-extrabold text-primary-text">
          {money(next.power)}
        </p>
        <p className="text-xs text-muted">{diff === 0 ? "بدون تغییر نسبت به وضعیت فعلی" : `${money(Math.abs(diff))} ${diff > 0 ? "بیشتر" : "کمتر"} از وضعیت فعلی`}</p>
      </Card>
      {areas.map((area) => (
        <ListRow key={area.slug} icon={MapPin} title={area.name} subtitle={sizeRange(next.power, area)} href={routes.area(area.slug)} />
      ))}
      <Notice>تحلیل «اگر / آنگاه» است؛ سود یا رشد قیمت تضمین نمی‌شود.</Notice>
      <ButtonLink href={routes.market} variant="secondary" full>
        بازار طلا و ارز
      </ButtonLink>
    </>
  );
}

export function ScenarioView() {
  const hydrated = useHydrated();
  return (
    <Page title="سناریوها" back={routes.compare}>
      {hydrated ? <ScenarioBody /> : <Skeleton />}
    </Page>
  );
}

export function SavedView() {
  const hydrated = useHydrated();
  const areas = useAreas();
  const saved = useLibraryStore((s) => s.savedAreas);
  const items = areas.filter((a) => saved.includes(a.slug));
  return (
    <Page title="مناطق ذخیره‌شده" back={routes.profile}>
      {!hydrated ? (
        <Skeleton />
      ) : items.length === 0 ? (
        <EmptyState icon={Bookmark} title="هنوز محله‌ای ذخیره نکرده‌ای" action={<ButtonLink href={routes.areas}>دیدن پیشنهادها</ButtonLink>} />
      ) : (
        items.map((area) => (
          <div key={area.slug} className="flex items-center gap-2">
            <ListRow icon={MapPin} title={area.name} subtitle={priceRange(area)} href={routes.area(area.slug)} />
            <Button variant="danger" onClick={() => useLibraryStore.getState().toggleSavedArea(area.slug)} aria-label={`حذف ${area.name}`}>
              حذف
            </Button>
          </div>
        ))
      )}
    </Page>
  );
}
