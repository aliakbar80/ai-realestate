import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { routes } from "@/constants/routes";
import { faNumber, money, toman } from "@/lib/format";
import type { AreaMatch, ChatBlock } from "@/types";

interface Props {
  block: ChatBlock;
  onOpen: (href: string) => void;
  onAsk: (question: string) => void;
}

const POWER_NOTE = {
  profile: "محاسبه بر اساس پروفایل تو.",
  sample: "محاسبه با اعداد نمونه؛ هنوز پروفایل تو ثبت نشده است.",
  stated: "بر اساس عددی که گفتی؛ ذخیره و هزینه معامله کم نشده و همهٔ طلا قابل تبدیل فرض شده.",
};

const size = (min: number, max: number) => (max <= 0 ? "بودجه کافی نیست" : `${faNumber(min)} تا ${faNumber(max)} متر`);

function Frame({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="animate-rise overflow-hidden rounded-card border border-line bg-surface">
      <h3 className="border-b border-line px-4 py-2.5 text-[13px] font-extrabold">{title}</h3>
      {children}
      {note && <p className="border-t border-line px-4 py-2 text-[11px] text-muted">{note}</p>}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 px-4 py-1.5 text-[13px]">
      <dt className="text-muted">{label}</dt>
      <dd className="font-bold">{value}</dd>
    </div>
  );
}

function AreaRow({ area, onOpen }: { area: AreaMatch; onOpen: Props["onOpen"] }) {
  return (
    <li>
      <button type="button" onClick={() => onOpen(routes.area(area.slug))} className="flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-surface-2">
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
            {area.name}
            <Badge tone={area.fits ? "teal" : "warn"}>{area.fits ? "در بودجه" : "متراژ کم"}</Badge>
          </span>
          <span className="block text-[13px] font-bold text-primary-text">{size(area.sizeMin, area.sizeMax)}</span>
          <span className="block text-xs text-muted">
            {area.price} · مترو {area.metro} · اطمینان {area.confidence}
          </span>
        </span>
        <ChevronLeft size={16} className="shrink-0 text-muted" aria-hidden />
      </button>
    </li>
  );
}

export function ReplyBlock({ block, onOpen, onAsk }: Props) {
  switch (block.kind) {
    case "power":
      return (
        <Frame title="قدرت خرید" note={POWER_NOTE[block.basis]}>
          <p data-testid="chat-power" className="px-4 pt-3 text-center text-2xl font-extrabold text-primary-text">
            {money(block.power)}
          </p>
          <dl className="py-2">
            <Row label="کل دارایی" value={money(block.totalAssets)} />
            <Row label="ذخیره و هزینه معامله" value={money(block.reserved)} />
            {block.loan > 0 && <Row label="وام" value={money(block.loan)} />}
          </dl>
        </Frame>
      );
    case "areas":
      return (
        <Frame title="محله‌ها با بودجهٔ تو" note="داده نمایشی؛ برای جزئیات روی هر محله بزن.">
          <ul className="divide-y divide-line">
            {block.items.map((area) => (
              <AreaRow key={area.slug} area={area} onOpen={onOpen} />
            ))}
          </ul>
        </Frame>
      );
    case "compare":
      return (
        <Frame title="مقایسه" note="داده نمایشی است.">
          <table className="w-full table-fixed text-xs">
            <thead>
              <tr>
                <th className="w-1/4 p-2" />
                {block.items.map((a) => (
                  <th key={a.slug} className="p-2 text-start text-[13px]">{a.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["متراژ", (a: AreaMatch) => size(a.sizeMin, a.sizeMax)],
                  ["قیمت", (a: AreaMatch) => a.price],
                  ["مترو", (a: AreaMatch) => a.metro],
                  ["محدودیت", (a: AreaMatch) => a.limitation],
                ] as const
              ).map(([label, get]) => (
                <tr key={label} className="border-t border-line align-top">
                  <th className="p-2 text-start font-normal text-muted">{label}</th>
                  {block.items.map((a) => (
                    <td key={a.slug} className="p-2 font-bold leading-6">{get(a)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Frame>
      );
    case "scenarios":
      return (
        <Frame title="اگر / آنگاه" note={`متراژ بر اساس قیمت ${block.area}.`}>
          <ul className="divide-y divide-line">
            {block.rows.map((row) => (
              <li key={row.label} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                <span className="font-bold">{row.label}</span>
                <span className="text-end">
                  <span className="block font-extrabold text-primary-text">{money(row.power)}</span>
                  <span className="block text-xs text-muted">{size(row.sizeMin, row.sizeMax)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Frame>
      );
    case "market":
      return (
        <Frame title="نرخ‌های بازار" note="نرخ‌ها نمونه‌اند و زنده نیستند.">
          <dl className="py-2">
            {block.rates.map((rate) => (
              <Row key={rate.id} label={rate.name} value={rate.value} />
            ))}
          </dl>
        </Frame>
      );
    case "area":
      return (
        <Frame title={block.area.name} note="داده نمایشی است.">
          <ul>
            <AreaRow area={block.area} onOpen={onOpen} />
          </ul>
          <dl className="border-t border-line py-2">
            <Row label="دسترسی و خدمات" value={block.highlights} />
            <Row label="خدمات" value={block.services} />
          </dl>
          <p className="px-4 pb-3 text-[13px] leading-6">{block.summary}</p>
        </Frame>
      );
    case "price":
      return (
        <Frame title={`قیمت ${faNumber(block.meters)} متر`} note={`بودجه: ${money(block.budget)} · داده نمایشی`}>
          <ul className="divide-y divide-line">
            {block.rows.map((row) => (
              <li key={row.name} className="space-y-1 px-4 py-2.5 text-[13px]">
                <span className="flex items-center justify-between gap-2 font-bold">
                  {row.name}
                  <Badge tone={row.gap ? "warn" : "teal"}>{row.gap ? `${money(row.gap)} کم` : "در بودجه"}</Badge>
                </span>
                <span className="block text-xs text-muted">
                  {money(row.min)} تا {money(row.max)}
                </span>
              </li>
            ))}
          </ul>
        </Frame>
      );
    case "loan":
      return (
        <Frame title="قسط وام" note="برآورد؛ نرخ و شرایط واقعی را از بانک بپرس.">
          <p className="px-4 pt-3 text-center text-2xl font-extrabold text-primary-text">{money(block.monthly)}</p>
          <p className="text-center text-xs text-muted">در ماه</p>
          <dl className="py-2">
            <Row label="مبلغ وام" value={money(block.amount)} />
            <Row label="نرخ سالانه" value={`${faNumber(block.annualPercent)}٪`} />
            <Row label="مدت" value={`${faNumber(block.months)} ماه`} />
            <Row label="کل بازپرداخت" value={money(block.total)} />
          </dl>
        </Frame>
      );
    case "savings":
      return (
        <Frame title="برنامه پس‌انداز" note="با فرض ثابت ماندن قیمت‌ها.">
          <dl className="py-2">
            <Row label="هدف" value={`${faNumber(block.meters)} متر در ${block.area}`} />
            <Row label="قیمت تقریبی" value={money(block.price)} />
            <Row label="کمبود فعلی" value={money(block.gap)} />
            <Row label="پس‌انداز ماهانه" value={money(block.monthly)} />
            <Row label="زمان لازم" value={`${faNumber(block.months)} ماه`} />
          </dl>
        </Frame>
      );
    case "rent":
      return (
        <Frame title="تبدیل رهن و اجاره" note={`با تبدیل ${faNumber(block.monthlyPercent)}٪ در ماه.`}>
          <dl className="py-2">
            <Row label="رهن فعلی" value={money(block.deposit)} />
            <Row label="اجاره فعلی" value={money(block.rent)} />
            <Row label="رهن کامل" value={money(block.fullDeposit)} />
            <Row label="اجاره بدون رهن" value={money(block.fullRent)} />
          </dl>
        </Frame>
      );
    case "costs":
      return (
        <Frame title="هزینه‌های معامله" note="درصدها فرضی‌اند، نه تعرفهٔ رسمی.">
          <dl className="py-2">
            <Row label="قیمت ملک" value={money(block.price)} />
            {block.rows.map((row) => (
              <Row key={row.label} label={row.label} value={money(row.amount)} />
            ))}
          </dl>
        </Frame>
      );
    case "checklist":
      return (
        <Frame title={block.title} note="راهنمای کلی است، نه مشاورهٔ حقوقی.">
          {block.groups.map((group) => (
            <fieldset key={group.title} className="border-b border-line px-4 py-2 last:border-b-0">
              <legend className="float-start w-full text-xs font-bold text-primary-text">{group.title}</legend>
              {group.items.map((item) => (
                <label key={item} className="flex min-h-10 w-full items-center gap-2 text-[13px]">
                  <input type="checkbox" className="size-4 accent-primary" /> {item}
                </label>
              ))}
            </fieldset>
          ))}
        </Frame>
      );
    case "capabilities":
      return (
        <Frame title={`امکانات (${faNumber(block.items.length)})`}>
          {[...new Set(block.items.map((item) => item.group))].map((group, index) => {
            const items = block.items.filter((item) => item.group === group);
            return (
              <details key={group} open={index === 0} className="border-b border-line last:border-b-0">
                <summary className="flex min-h-11 cursor-pointer items-center justify-between px-4 text-[13px] font-extrabold text-primary-text">
                  {group} <span className="text-xs text-muted">{faNumber(items.length)}</span>
                </summary>
                <ul className="divide-y divide-line border-t border-line">
                  {items.map((item) => (
                    <li key={item.title}>
                      <button type="button" onClick={() => onAsk(item.example)} className="block w-full px-4 py-2.5 text-start hover:bg-surface-2">
                        <span className="block text-[13px] font-bold">{item.title}</span>
                        <span className="block text-xs text-muted">«{item.example}»</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </Frame>
      );
    case "result":
      return (
        <Frame title={block.title} note={block.note || undefined}>
          <p data-testid="chat-result" className="px-4 pt-3 text-center text-2xl font-extrabold text-primary-text">{block.headline}</p>
          {block.caption && <p className="px-4 text-center text-xs text-muted">{block.caption}</p>}
          <dl className="py-2">
            {block.rows.map((row) => (
              <Row key={row.label} label={row.label} value={row.value} />
            ))}
          </dl>
        </Frame>
      );
    case "courses":
      return (
        <Frame title="آموزش‌ها">
          <ul className="divide-y divide-line">
            {block.items.map((course) => (
              <li key={course.slug}>
                <button type="button" onClick={() => onOpen(routes.course(course.slug))} className="flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{course.title}</span>
                    <span className="block text-xs text-muted">
                      {toman(course.price)}
                      {course.freeLessons > 0 && " · نمونه رایگان"}
                    </span>
                  </span>
                  <ChevronLeft size={16} className="shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </Frame>
      );
  }
}
