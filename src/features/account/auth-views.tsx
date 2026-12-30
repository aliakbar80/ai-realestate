"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Intro, Page } from "@/components/layout/page";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/states";
import { routes } from "@/constants/routes";
import { useHydrated } from "@/hooks/use-hydrated";
import { faDigits, toEnglishDigits } from "@/lib/format";
import { authService } from "@/services";
import { useUiStore } from "@/stores/ui-store";
import { useUserStore } from "@/stores/user-store";
import { phoneSchema } from "./support-views";

export function LoginView() {
  const router = useRouter();
  const hydrated = useHydrated();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ phone: string }>({ resolver: zodResolver(z.object({ phone: phoneSchema })), defaultValues: { phone: "" } });

  const [error, setError] = useState("");
  const submit = handleSubmit(async ({ phone }) => {
    const normalized = toEnglishDigits(phone.trim());
    setError("");
    try {
      const { demoCode } = await authService.requestCode(normalized);
      useUserStore.getState().setPendingPhone(normalized);
      useUserStore.getState().setDemoCode(demoCode ?? "");
      router.push(routes.otp);
    } catch (e) {
      setError(e instanceof Error ? e.message : "ارسال کد ناموفق بود.");
    }
  });

  return (
    <Page title="ورود" back={routes.home}>
      <Intro title="به vahidi ai خوش آمدی" description="با شماره موبایل یا تلگرام وارد شو." />
      <form noValidate onSubmit={submit} className="space-y-3">
        <Field label="شماره موبایل" error={errors.phone?.message}>
          {(a11y) => <Input {...a11y} {...register("phone")} inputMode="tel" autoComplete="tel" dir="ltr" placeholder="09120000000" />}
        </Field>
        <Button type="submit" full loading={isSubmitting} disabled={!hydrated}>
          دریافت کد
        </Button>
        {error && <Notice>{error}</Notice>}
      </form>
      <ButtonLink href={routes.telegram} variant="outline" full>
        <Send size={17} aria-hidden /> ورود با تلگرام
      </ButtonLink>
      <ButtonLink href={routes.home} variant="ghost" full>
        ادامه بدون ورود
      </ButtonLink>
      <Notice>درگاهی برای پیامک وصل نیست؛ کد روی صفحهٔ بعد نشان داده می‌شود.</Notice>
    </Page>
  );
}

export function OtpView() {
  const router = useRouter();
  const hydrated = useHydrated();
  const phone = useUserStore((s) => s.pendingPhone);
  const demoCode = useUserStore((s) => s.demoCode);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  /** One call signs in with whatever code is typed — or tapped, when there is no SMS gateway. */
  const enter = async (value: string) => {
    setBusy(true);
    setError("");
    try {
      const session = await authService.verifyCode(phone, toEnglishDigits(value));
      useUserStore.getState().setSession(session);
      useUserStore.getState().setPendingPhone("");
      useUserStore.getState().setDemoCode("");
      useUiStore.getState().showToast("وارد شدی");
      router.replace(routes.home);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تأیید ناموفق بود.");
      setBusy(false);
    }
  };

  const verify = async (event: React.FormEvent) => {
    event.preventDefault();
    if (toEnglishDigits(code).length !== 5) return setError("کد ۵ رقمی را کامل وارد کن.");
    return enter(code);
  };

  return (
    <Page title="کد تأیید" back={routes.login}>
      {!hydrated ? (
        <Skeleton lines={1} />
      ) : !phone && !busy ? (
        <ButtonLink href={routes.login}>اول شماره موبایل را وارد کن</ButtonLink>
      ) : (
        <form noValidate onSubmit={verify} className="space-y-3">
          <Intro title="کد را وارد کن" description={`کد ۵ رقمی برای ${faDigits(phone)} ساخته شد و تا ۵ دقیقه معتبر است.`} />
          {demoCode && (
            <>
              <Notice>
                کد آزمایشی:{" "}
                <b data-testid="otp-demo-code" data-code={demoCode} dir="ltr">
                  {faDigits(demoCode)}
                </b>{" "}
                — پیامکی ارسال نمی‌شود.
              </Notice>
              <Button type="button" variant="secondary" full loading={busy} onClick={() => enter(demoCode)}>
                ورود خودکار با کد {faDigits(demoCode)}
              </Button>
            </>
          )}
          <Field label="کد ۵ رقمی" error={error}>
            {(a11y) => (
              <Input {...a11y} value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={5} dir="ltr" className="text-center text-xl tracking-[0.6em]" />
            )}
          </Field>
          <Button type="submit" full loading={busy}>
            تأیید و ورود
          </Button>
          <ButtonLink href={routes.login} variant="ghost" full>
            تغییر شماره
          </ButtonLink>
        </form>
      )}
    </Page>
  );
}

export function TelegramView() {
  const router = useRouter();
  const hydrated = useHydrated();
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      const user = await authService.telegram();
      useUserStore.getState().setSession(user);
      useUiStore.getState().showToast("وارد شدی");
      router.replace(routes.home);
    } catch (e) {
      useUiStore.getState().showToast(e instanceof Error ? e.message : "ورود ناموفق بود.");
      setBusy(false);
    }
  };
  return (
    <Page title="ورود با تلگرام" back={routes.login}>
      <Intro title="تأیید در تلگرام" description="در نسخه واقعی، ربات تلگرام درخواست ورود را برایت می‌فرستد." />
      <Button full onClick={confirm} loading={busy} disabled={!hydrated}>
        <Send size={17} aria-hidden /> شبیه‌سازی تأیید
      </Button>
      <ButtonLink href={routes.login} variant="ghost" full>
        ورود با شماره موبایل
      </ButtonLink>
      <Notice secure>هیچ اتصالی به تلگرام برقرار نمی‌شود.</Notice>
    </Page>
  );
}
