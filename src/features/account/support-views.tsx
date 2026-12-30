"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck, Headset } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useMiniApp, useMiniAppMainButton } from "@/components/mini-app/mini-app-provider";
import { z } from "zod";
import { Page, Intro } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { routes } from "@/constants/routes";
import { useHydrated } from "@/hooks/use-hydrated";
import { faDigits, relativeDay, toEnglishDigits } from "@/lib/format";
import { supportService } from "@/services";
import { useChatStore } from "@/stores/chat-store";
import { useLibraryStore } from "@/stores/library-store";
import { useUserStore } from "@/stores/user-store";

export const phoneSchema = z
  .string()
  .trim()
  .refine((v) => /^09\d{9}$/.test(toEnglishDigits(v)), "شماره موبایل معتبر وارد کن (۰۹…)");

const DAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه"];
const SLOTS = ["۱۰ تا ۱۲", "۱۴ تا ۱۶", "۱۷ تا ۱۹"];

const consultSchema = z.object({
  topic: z.string().min(1, "موضوع را انتخاب کن"),
  summary: z.string().trim().min(10, "حداقل ۱۰ نویسه بنویس").max(500, "حداکثر ۵۰۰ نویسه"),
  day: z.string().min(1, "روز را انتخاب کن"),
  slot: z.string({ error: "بازه زمانی را انتخاب کن" }).min(1, "بازه زمانی را انتخاب کن"),
  phone: phoneSchema,
  consent: z.boolean().refine((v) => v, "برای ارسال باید تأیید کنی"),
});
type ConsultValues = z.infer<typeof consultSchema>;

function ConsultForm() {
  const [done, setDone] = useState(false);
  const lastQuestion = useChatStore.getState().conversations[0]?.messages.find((m) => m.role === "user")?.text ?? "";
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ConsultValues>({
    resolver: zodResolver(consultSchema),
    defaultValues: {
      topic: "انتخاب محله",
      summary: lastQuestion,
      day: "",
      slot: "",
      phone: useUserStore.getState().session?.phone ?? "",
      consent: false,
    },
  });
  const { platform, haptic } = useMiniApp();
  const isTelegram = platform === "telegram";

  const submit = handleSubmit(async ({ topic, summary, day, slot, phone }) => {
    const request = await supportService.requestConsult({ topic, summary, day, slot, phone });
    const library = useLibraryStore.getState();
    library.addConsult(request);
    library.notify({ id: request.id, title: "درخواست مشاوره ثبت شد", body: `${request.day} · ${request.slot}`, href: routes.consultStatus });
    haptic("success");
    setDone(true);
  });
  // The consult form's single primary action moves to the Telegram MainButton inside the Mini App.
  useMiniAppMainButton("ثبت درخواست", () => void submit(), isTelegram && !done);

  if (done)
    return (
      <div role="status" className="my-auto flex flex-col items-center gap-3 text-center">
        <CircleCheck size={56} className="text-teal" aria-hidden />
        <h2 className="text-xl font-extrabold">درخواست ثبت شد</h2>
        <p className="text-[13px] text-muted">این نسخه نمایشی است و تماسی گرفته نمی‌شود.</p>
        <ButtonLink href={routes.consultStatus} full>
          پیگیری درخواست
        </ButtonLink>
      </div>
    );

  return (
    <form noValidate onSubmit={submit} className="space-y-3">
      <Intro title="مشاوره با کارشناس" description="خلاصه را مرور کن؛ فقط با تأیید خودت ارسال می‌شود." />
      <Field label="موضوع" error={errors.topic?.message}>
        {(a11y) => (
          <Select {...a11y} {...register("topic")}>
            {["انتخاب محله", "برنامه‌ریزی مالی", "بررسی سند و معامله"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="خلاصه درخواست" error={errors.summary?.message}>
        {(a11y) => <Textarea {...a11y} {...register("summary")} />}
      </Field>
      <Field label="روز" error={errors.day?.message}>
        {(a11y) => (
          <Select {...a11y} {...register("day")}>
            <option value="">انتخاب کن</option>
            {DAYS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </Select>
        )}
      </Field>
      <ChoiceChips legend="بازه زمانی" options={SLOTS.map((s) => ({ value: s, label: s }))} {...register("slot")} />
      {errors.slot && (
        <p role="alert" className="text-xs text-danger">
          {errors.slot.message}
        </p>
      )}
      <Field label="شماره موبایل" error={errors.phone?.message}>
        {(a11y) => <Input {...a11y} {...register("phone")} inputMode="tel" autoComplete="tel" dir="ltr" placeholder="09120000000" />}
      </Field>
      <label className="flex min-h-11 items-center gap-3 text-[13px]">
        <input type="checkbox" className="size-5 accent-primary" {...register("consent")} />
        ارسال این خلاصه برای کارشناس را تأیید می‌کنم.
      </label>
      {errors.consent && (
        <p role="alert" className="text-xs text-danger">
          {errors.consent.message}
        </p>
      )}
      <Notice>تعرفه نمونه است و پرداخت پس از هماهنگی انجام می‌شود.</Notice>
      {!isTelegram && (
        <Button type="submit" full loading={isSubmitting}>
          ثبت درخواست
        </Button>
      )}
    </form>
  );
}

export function ConsultView() {
  const hydrated = useHydrated();
  return (
    <Page title="درخواست مشاوره" back={routes.home}>
      {hydrated ? <ConsultForm /> : <Skeleton />}
    </Page>
  );
}

export function ConsultStatusView() {
  const hydrated = useHydrated();
  const consults = useLibraryStore((s) => s.consults);
  return (
    <Page title="پیگیری مشاوره" back={routes.profile}>
      {!hydrated ? (
        <Skeleton />
      ) : consults.length === 0 ? (
        <EmptyState icon={Headset} title="درخواستی نداری" action={<ButtonLink href={routes.consult}>درخواست مشاوره</ButtonLink>} />
      ) : (
        consults.map((c) => (
          <Card key={c.id} className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold">{c.topic}</h2>
              <Badge tone={c.status === "pending" ? "warn" : "neutral"}>{c.status === "pending" ? "در انتظار هماهنگی" : "لغو شده"}</Badge>
            </div>
            <p className="text-[13px] text-muted">{c.summary}</p>
            <p className="text-xs text-muted">
              {c.day} · {c.slot} · {faDigits(c.phone)}
            </p>
            {c.status === "pending" && (
              <ConfirmButton question="درخواست لغو شود؟" onConfirm={() => useLibraryStore.getState().cancelConsult(c.id)}>
                لغو درخواست
              </ConfirmButton>
            )}
          </Card>
        ))
      )}
    </Page>
  );
}

const ticketSchema = z.object({
  category: z.string().min(1),
  message: z.string().trim().min(10, "حداقل ۱۰ نویسه بنویس").max(1000, "حداکثر ۱۰۰۰ نویسه"),
});

const FAQ = [
  ["آیا قیمت‌ها زنده‌اند؟", "خیر. در این نسخه همه قیمت‌ها و نرخ‌ها داده نمونه‌اند."],
  ["اطلاعات مالی من کجا ذخیره می‌شود؟", "فقط در مرورگر همین دستگاه. از تنظیمات می‌توانی آن را دریافت یا حذف کنی."],
  ["پیشنهادها تضمین سود دارند؟", "خیر. تحلیل‌ها برای کمک به تصمیم‌اند و توصیه قطعی سرمایه‌گذاری نیستند."],
  ["گفتگوی صوتی صدایم را ضبط می‌کند؟", "خیر. گفتگو شبیه‌سازی می‌شود و میکروفون اختیاری فقط برای نمایش موج صداست."],
] as const;

export function SupportView() {
  const hydrated = useHydrated();
  const tickets = useLibraryStore((s) => s.tickets);
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof ticketSchema>>({ resolver: zodResolver(ticketSchema), defaultValues: { category: "سؤال عمومی", message: "" } });
  const message = useWatch({ control, name: "message" });

  const submit = handleSubmit(async (values) => {
    useLibraryStore.getState().addTicket(await supportService.createTicket(values));
    reset();
    setSent(true);
  });

  return (
    <Page title="پشتیبانی" back={routes.profile}>
      <Intro title="سؤال‌های متداول" />
      {FAQ.map(([q, a]) => (
        <details key={q} className="rounded-control border border-line bg-surface px-4">
          <summary className="cursor-pointer py-3 text-sm font-bold">{q}</summary>
          <p className="pb-3 text-[13px] leading-7 text-muted">{a}</p>
        </details>
      ))}
      <form noValidate onSubmit={submit} className="space-y-3 pt-2">
        <h2 className="text-lg font-extrabold">ارسال پیام</h2>
        <Field label="دسته">
          {(a11y) => (
            <Select {...a11y} {...register("category")}>
              {["سؤال عمومی", "مشکل فنی", "پرداخت و سفارش"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="پیام" error={errors.message?.message}>
          {(a11y) => <Textarea {...a11y} {...register("message")} />}
        </Field>
        {sent && !message && (
          <p role="status" className="rounded-control bg-teal-soft px-4 py-3 text-sm font-bold text-teal-text">
            پیامت ثبت شد.
          </p>
        )}
        <Button type="submit" full loading={isSubmitting} disabled={!hydrated}>
          ارسال پیام
        </Button>
      </form>
      {hydrated &&
        tickets.map((t) => (
          <Card key={t.id} className="space-y-1">
            <p className="text-xs text-muted">
              {t.category} · {relativeDay(t.createdAt)}
            </p>
            <p className="text-[13px]">{t.message}</p>
          </Card>
        ))}
    </Page>
  );
}
