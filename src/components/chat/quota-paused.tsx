import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { routes } from "@/constants/routes";
import { faNumber } from "@/lib/format";

/** Figma «چت · توقف گفتگو تا خرید اشتراک». */
export function QuotaPaused({ total, conversationId = "" }: { total: number; conversationId?: string }) {
  return (
    <div className="space-y-2">
      <p className="text-center text-xs text-muted">
        {faNumber(total)} از {faNumber(total)} پیام رایگان استفاده شده
      </p>
      <Card className="space-y-2">
        <h2 className="font-extrabold">سهمیه رایگان تمام شد</h2>
        <p className="text-[13px] leading-6">برای فرستادن پیام جدید، اشتراک ملک‌آرا را فعال کن.</p>
        <p className="text-xs leading-6 text-muted">پیام‌های قبلی محفوظ‌اند و بعد از خرید به همین گفتگو برمی‌گردی.</p>
      </Card>
      <p className="rounded-control border border-line bg-surface-2 px-4 py-3 text-center text-xs text-muted">ارسال پیام تا فعال شدن اشتراک غیرفعال است.</p>
      <ButtonLink href={`${routes.plans}?chat=${encodeURIComponent(conversationId)}`} full>
        مشاهده و خرید اشتراک
      </ButtonLink>
    </div>
  );
}
