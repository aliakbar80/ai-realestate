"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useAppRouter, useEmbedded } from "@/components/layout/embedded";
import { Button } from "@/components/ui/button";
import { useMiniApp } from "@/components/mini-app/mini-app-provider";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { routes } from "@/constants/routes";
import { userProfileService } from "@/services";
import { useLibraryStore } from "@/stores/library-store";
import { useUiStore } from "@/stores/ui-store";
import { useUserStore } from "@/stores/user-store";
import type { FinancialProfile } from "@/types";
import { GOAL_LABELS, PROPERTY_LABELS, intakeSchema, profileToValues, valuesToProfile, type IntakeValues } from "./intake-schema";

const EMPTY: IntakeValues = {
  goal: "long-term",
  city: "تهران",
  district: "",
  propertyType: "apartment",
  areaMin: "40",
  areaMax: "65",
  cash: "",
  gold: "",
  currency: "",
  convertible: "",
  reserve: "",
  transactionCost: "",
  loan: "none",
  loanAmount: "",
  constraints: "",
};

const STEPS: { title: string; fields: (keyof IntakeValues)[] }[] = [
  { title: "هدف و ملک موردنظر", fields: ["goal", "city", "district", "propertyType", "areaMin", "areaMax"] },
  { title: "دارایی‌ها", fields: ["cash", "gold", "currency", "convertible"] },
  { title: "وام، هزینه‌ها و محدودیت‌ها", fields: ["reserve", "transactionCost", "loan", "loanAmount", "constraints"] },
];

const toOptions = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

/** `wizard` walks through three short steps; otherwise every section is editable at once. */
export function IntakeForm({ profile, wizard }: { profile: FinancialProfile | null; wizard?: boolean }) {
  const router = useAppRouter();
  const embedded = useEmbedded();
  const [step, setStep] = useState(0);
  const [saved, setSaved] = useState(false);
  const { haptic } = useMiniApp();
  const {
    register,
    handleSubmit,
    trigger,
    control,
    formState: { errors, isSubmitting },
  } = useForm<IntakeValues>({
    resolver: zodResolver(intakeSchema),
    defaultValues: profile ? profileToValues(profile) : EMPTY,
    mode: "onTouched",
  });
  const loan = useWatch({ control, name: "loan" });

  const save = handleSubmit(
    async (values) => {
      const next = await userProfileService.save(valuesToProfile(values));
      useUserStore.getState().setProfile(next);
      useLibraryStore.getState().notify({ id: "n_profile", title: "پروفایل مالی ذخیره شد", body: "قدرت خرید دوباره محاسبه شد.", href: routes.power });
      useUiStore.getState().showToast("پروفایل مالی ذخیره شد");
      haptic("success");
      setSaved(true);
      if (embedded) embedded.profileSaved();
      else if (wizard) router.push(routes.power);
    },
    (invalid) => {
      // Jump to the first step that still has a problem.
      const index = STEPS.findIndex((s) => s.fields.some((f) => invalid[f]));
      if (wizard && index >= 0) setStep(index);
    },
  );

  const next = async () => {
    if (await trigger(STEPS[step]!.fields, { shouldFocus: true })) setStep((s) => s + 1);
  };

  const money = (name: keyof IntakeValues, label: string, hint?: string) => (
    <Field label={`${label} (میلیون تومان)`} error={errors[name]?.message} hint={hint}>
      {(a11y) => <Input {...a11y} {...register(name)} inputMode="decimal" autoComplete="off" placeholder="مثلاً ۳۰۰۰" />}
    </Field>
  );

  const sections = [
    <div key="goal" className="space-y-3">
      <ChoiceChips legend="هدف سرمایه‌گذاری" options={toOptions(GOAL_LABELS)} {...register("goal")} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="شهر" error={errors.city?.message}>
          {(a11y) => <Input {...a11y} {...register("city")} />}
        </Field>
        <Field label="منطقه یا محله" error={errors.district?.message}>
          {(a11y) => <Input {...a11y} {...register("district")} placeholder="اختیاری" />}
        </Field>
      </div>
      <Field label="نوع ملک">
        {(a11y) => (
          <Select {...a11y} {...register("propertyType")}>
            {toOptions(PROPERTY_LABELS).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="حداقل متراژ" error={errors.areaMin?.message}>
          {(a11y) => <Input {...a11y} {...register("areaMin")} inputMode="numeric" />}
        </Field>
        <Field label="حداکثر متراژ" error={errors.areaMax?.message}>
          {(a11y) => <Input {...a11y} {...register("areaMax")} inputMode="numeric" />}
        </Field>
      </div>
    </div>,
    <div key="assets" className="space-y-3">
      {money("cash", "نقدینگی", "پولی که همین حالا در دسترس است")}
      {money("gold", "ارزش طلا")}
      {money("currency", "ارزش ارز")}
      {money("convertible", "مبلغ قابل تبدیل از طلا و ارز", "ارزش دارایی، لزوماً بودجه خرید نیست.")}
    </div>,
    <div key="costs" className="space-y-3">
      {money("reserve", "ذخیره اضطراری")}
      {money("transactionCost", "هزینه معامله و جانبی")}
      <ChoiceChips legend="تأمین مالی" options={[{ value: "none", label: "بدون وام" }, { value: "loan", label: "با وام" }]} {...register("loan")} />
      {loan === "loan" && money("loanAmount", "مبلغ وام")}
      <Field label="محدودیت‌ها و اطلاعات دیگر" error={errors.constraints?.message}>
        {(a11y) => <Textarea {...a11y} {...register("constraints")} placeholder="مثلاً نزدیک مترو، سن بنا کمتر از ۱۵ سال" />}
      </Field>
    </div>,
  ];

  const onLast = step === STEPS.length - 1;

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        if (wizard && !onLast) {
          e.preventDefault();
          void next();
        } else void save(e);
      }}
      onChange={() => setSaved(false)}
    >
      {wizard ? (
        <>
          <div>
            <p className="text-xs font-bold text-primary-text">گام {["۱", "۲", "۳"][step]} از ۳</p>
            <h2 className="text-xl font-extrabold">{STEPS[step]!.title}</h2>
            <div aria-hidden className="mt-2 grid grid-cols-3 gap-1.5">
              {STEPS.map((s, i) => (
                <span key={s.title} className={i <= step ? "h-1.5 rounded-full bg-primary" : "h-1.5 rounded-full bg-line"} />
              ))}
            </div>
          </div>
          {sections[step]}
        </>
      ) : (
        STEPS.map((s, i) => (
          <section key={s.title} className="space-y-3 rounded-card border border-line bg-surface p-4">
            <h2 className="font-extrabold">{s.title}</h2>
            {sections[i]}
          </section>
        ))
      )}

      <Notice secure>این اطلاعات فقط روی همین دستگاه ذخیره می‌شود.</Notice>
      {saved && !wizard && (
        <p role="status" className="rounded-control bg-teal-soft px-4 py-3 text-sm font-bold text-teal-text">
          تغییرات ذخیره شد.
        </p>
      )}

      <div className="flex gap-2">
        {wizard && step > 0 && (
          <Button variant="outline" onClick={() => setStep((s) => s - 1)}>
            گام قبل
          </Button>
        )}
        <Button type="submit" full loading={isSubmitting}>
          {!wizard ? "ذخیره تغییرات" : onLast ? "محاسبه قدرت خرید" : "ادامه"}
        </Button>
      </div>
      {wizard && (
        <Button variant="ghost" full onClick={() => router.push(routes.chat)}>
          فعلاً رد می‌کنم
        </Button>
      )}
    </form>
  );
}
