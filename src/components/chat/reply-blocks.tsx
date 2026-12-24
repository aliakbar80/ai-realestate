import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { routes } from "@/constants/routes";
import { faNumber, money, toman } from "@/lib/format";
import type { AreaMatch, ChatBlock } from "@/types";

interface Props {
  block: ChatBlock;
  onOpen: (href: string) => void;
}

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

export function ReplyBlock({ block, onOpen }: Props) {
  switch (block.kind) {
    case "power":
      return (
        <Frame title="قدرت خرید" note={block.sample ? "محاسبه با اعداد نمونه؛ هنوز پروفایل تو ثبت نشده است." : "محاسبه بر اساس پروفایل تو."}>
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
