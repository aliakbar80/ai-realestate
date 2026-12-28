import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { faNumber } from "@/lib/format";

/** Figma «چت · توقف گفتگو تا خرید اشتراک». */
export function QuotaPaused({ total, choosingPlan, onShowPlans }: { total: number; choosingPlan: boolean; onShowPlans: () => void }) {
  const disabled = (
    <p className="rounded-control border border-line bg-surface-2 px-4 py-3 text-center text-xs text-muted">ارسال پیام تا فعال شدن اشتراک غیرفعال است.</p>
  );
  // The plans are already on screen: keep the footer small so it doesn't cover them.
  if (choosingPlan) return disabled;
  return (
    <div className="space-y-2">
      <p className="text-center text-xs text-muted">
        {faNumber(total)} از {faNumber(total)} پیام رایگان استفاده شده
      </p>
      <Card className="space-y-2">
        <h2 className="font-extrabold">سهمیه رایگان تمام شد</h2>
        <p className="text-[13px] leading-6">برای فرستادن پیام جدید، اشتراک vahidi ai را فعال کن.</p>
        <p className="text-xs leading-6 text-muted">پیام‌های قبلی محفوظ‌اند و خرید همین‌جا داخل گفتگو انجام می‌شود.</p>
      </Card>
      {disabled}
      <Button full onClick={onShowPlans}>
        مشاهده و خرید اشتراک
      </Button>
    </div>
  );
}
