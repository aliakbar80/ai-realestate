"use client";

import { RefreshCw } from "lucide-react";
import { HeaderButton } from "@/components/layout/header-button";
import { Intro, Page } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { routes } from "@/constants/routes";
import { useAsync } from "@/hooks/use-async";
import { faNumber } from "@/lib/format";
import { recommendationService } from "@/services";

const loadRates = () => recommendationService.getMarketRates();

export function MarketView() {
  const { state, retry } = useAsync(loadRates);
  return (
    <Page title="بازار طلا و ارز" back={routes.scenario} actions={<HeaderButton label="تازه‌سازی" icon={RefreshCw} onClick={retry} />}>
      <Intro title="نمای بازار" description="برای مقایسه با سناریوی خرید ملک." />
      <Badge tone="warn">دادهٔ نمونه — زنده نیست</Badge>
      {state.status === "loading" && <Skeleton lines={4} />}
      {state.status === "error" && <ErrorState onRetry={retry} />}
      {state.status === "success" && (
        <ul className="space-y-2">
          {state.data.map((rate) => (
            <li key={rate.id}>
              <Card className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] text-muted">{rate.name}</p>
                  <p className="font-extrabold">{rate.value}</p>
                </div>
                {rate.change !== null && (
                  <Badge tone={rate.change >= 0 ? "teal" : "danger"}>
                    <span dir="ltr">
                      {rate.change >= 0 ? "+" : "−"}
                      {faNumber(Math.abs(rate.change))}٪
                    </span>
                  </Badge>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Notice>این نرخ‌ها نمایشی‌اند و مبنای معامله نیستند.</Notice>
      <ButtonLink href={routes.scenario} full>
        اثر تبدیل دارایی را ببین
      </ButtonLink>
    </Page>
  );
}
