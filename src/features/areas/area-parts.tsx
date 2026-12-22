import { Badge } from "@/components/ui/badge";
import { areaRange } from "@/features/finance/buying-power";
import { faNumber, money } from "@/lib/format";
import type { Area } from "@/types";

export const FIT = {
  high: { label: "تناسب بالا", tone: "teal" },
  medium: { label: "تناسب متوسط", tone: "warn" },
  low: { label: "تناسب کم", tone: "neutral" },
} as const;

export const priceRange = (area: Area) =>
  `${faNumber(area.pricePerMeterMin / 1_000_000)} تا ${money(area.pricePerMeterMax)} هر متر`;

export function sizeRange(power: number, area: Area) {
  const { min, max } = areaRange(power, area.pricePerMeterMin, area.pricePerMeterMax);
  return max <= 0 ? "بودجه کافی نیست" : `حدود ${faNumber(min)} تا ${faNumber(max)} متر`;
}

/** Data source, freshness and confidence — required by the conversation patterns frame. */
export function SourceNote({ area }: { area: Area }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
      <Badge tone="neutral">اطمینان {area.confidence}</Badge>
      <span>داده نمایشی · به‌روزرسانی {area.updatedAt}</span>
    </div>
  );
}
