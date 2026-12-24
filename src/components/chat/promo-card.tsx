import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { CoursePromo } from "@/types";

export function PromoCard({ promo }: { promo: CoursePromo }) {
  return (
    <Card className="space-y-2">
      <Badge>پیشنهاد تبلیغاتی</Badge>
      <h3 className="font-extrabold">{promo.title}</h3>
      <p className="text-[13px] leading-6 text-muted">{promo.text}</p>
      <ButtonLink href={promo.url} target="_blank" rel="noopener noreferrer sponsored" variant="outline" full>
        <ExternalLink size={16} aria-hidden /> {promo.button}
      </ButtonLink>
      <p className="text-[11px] text-muted">خرید و پرداخت در سایت ارائه‌دهنده انجام می‌شود.</p>
    </Card>
  );
}
