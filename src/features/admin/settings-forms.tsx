"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { toEnglishDigits } from "@/lib/format";
import { useAdminStore } from "@/stores/admin-store";
import { useUiStore } from "@/stores/ui-store";

const saved = () => useUiStore.getState().showToast("ذخیره شد");

function Facts({ items }: { items: [string, string][] }) {
  return (
    <Card>
      <dl className="space-y-3 text-[13px]">
        {items.map(([term, value]) => (
          <div key={term} className="flex flex-wrap justify-between gap-x-4">
            <dt className="text-muted">{term}</dt>
            <dd className="font-bold">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function Form({ onSubmit, label, children }: { onSubmit: () => void; label: string; children: ReactNode }) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      {children}
      <Button type="submit">{label}</Button>
    </form>
  );
}

export function ChatbotForm() {
  const [draft, setDraft] = useState(useAdminStore.getState().chatbot);
  const [error, setError] = useState("");
  return (
    <Form
      label="ذخیره تنظیمات چت‌بات"
      onSubmit={() => {
        if (!draft.welcome.trim()) return setError("پیام خوش‌آمد را بنویس.");
        setError("");
        useAdminStore.getState().setChatbot(draft);
        saved();
      }}
    >
      <Switch label="دستیار فعال" checked={draft.active} onChange={(active) => setDraft({ ...draft, active })} />
      <Field label="پیام خوش‌آمد" error={error}>
        {(a11y) => <Textarea {...a11y} value={draft.welcome} onChange={(e) => setDraft({ ...draft, welcome: e.target.value })} />}
      </Field>
      <Field label="دستور پایهٔ پاسخ‌گویی" hint="در نسخهٔ نمایشی روی پاسخ‌های نمونه اثری ندارد.">
        {(a11y) => <Textarea {...a11y} value={draft.instruction} onChange={(e) => setDraft({ ...draft, instruction: e.target.value })} />}
      </Field>
      <h3 className="font-extrabold">منابع دادهٔ اولیه</h3>
      <Facts
        items={[
          ["فقط داده‌های تأییدشده", "محله‌ها، امکانات و قیمت‌های منتشرشده"],
          ["منابع تکمیلی", "راهنمای خرید و پرسش‌های رایج"],
          ["در صورت نبود داده", "اعلام کمبود داده؛ بدون حدس قیمت"],
        ]}
      />
    </Form>
  );
}

export function ChatLimitForm() {
  const limit = useAdminStore.getState().limit;
  const [free, setFree] = useState(String(limit.freeMessages));
  const [warnAt, setWarnAt] = useState(String(limit.warnAt));
  const [error, setError] = useState("");
  return (
    <Form
      label="ذخیره سقف چت"
      onSubmit={() => {
        const freeMessages = Number(toEnglishDigits(free));
        const warn = Number(toEnglishDigits(warnAt));
        if (!Number.isInteger(freeMessages) || freeMessages < 1 || freeMessages > 1000) return setError("عددی بین ۱ تا ۱۰۰۰ وارد کن.");
        if (!Number.isInteger(warn) || warn < 0 || warn >= freeMessages) return setError("هشدار باید کمتر از تعداد پیام رایگان باشد.");
        setError("");
        useAdminStore.getState().setLimit({ freeMessages, warnAt: warn });
        saved();
      }}
    >
      <Field label="تعداد پیام رایگان" error={error}>
        {(a11y) => <Input {...a11y} inputMode="numeric" value={free} onChange={(e) => setFree(e.target.value)} />}
      </Field>
      <Field label="نمایش هشدار وقتی این تعداد پیام باقی مانده">
        {(a11y) => <Input {...a11y} inputMode="numeric" value={warnAt} onChange={(e) => setWarnAt(e.target.value)} />}
      </Field>
      <Facts
        items={[
          ["پس از پایان سهمیه", "کاربر تا فعال شدن اشتراک متوقف می‌شود"],
          ["دامنهٔ شمارش", "برای هر حساب، بدون بازنشانی"],
          ["مسیر ادامه", "طرح‌های اشتراک vahidi ai"],
          ["بازگشت پس از خرید", "ادامهٔ همان گفتگو"],
        ]}
      />
      <p className="text-xs leading-6 text-muted">
        فقط پیام‌های پذیرفته‌شده محاسبه می‌شوند و گفتگوهای قبلی قابل خواندن می‌مانند. اشتراک با خرید دوره فرق دارد: خرید دوره از سایت ارائه‌دهنده سهمیه را باز نمی‌کند.
      </p>
    </Form>
  );
}

export function CoursePromoForm() {
  const [draft, setDraft] = useState(useAdminStore.getState().promo);
  const [error, setError] = useState("");
  const text = (key: "title" | "text" | "url" | "button") => (value: string) => setDraft({ ...draft, [key]: value });
  return (
    <Form
      label="ذخیره معرفی دوره"
      onSubmit={() => {
        if (!draft.title.trim() || !draft.text.trim() || !draft.button.trim()) return setError("عنوان، متن و دکمه را کامل کن.");
        if (!/^https:\/\/\S+$/.test(draft.url.trim())) return setError("نشانی صفحهٔ خرید باید با https شروع شود.");
        setError("");
        useAdminStore.getState().setPromo({ ...draft, url: draft.url.trim() });
        saved();
      }}
    >
      <Switch label="معرفی خودکار" checked={draft.enabled} onChange={(enabled) => setDraft({ ...draft, enabled })} />
      <Field label="عنوان کارت" error={error}>
        {(a11y) => <Input {...a11y} value={draft.title} onChange={(e) => text("title")(e.target.value)} />}
      </Field>
      <Field label="متن کارت" hint="متن نمایشی تبلیغ است؛ دوره‌ای در کاتالوگ ثبت نمی‌شود.">
        {(a11y) => <Textarea {...a11y} value={draft.text} onChange={(e) => text("text")(e.target.value)} />}
      </Field>
      <Field label="نشانی صفحهٔ خرید ارائه‌دهنده">
        {(a11y) => <Input {...a11y} dir="ltr" inputMode="url" value={draft.url} onChange={(e) => text("url")(e.target.value)} />}
      </Field>
      <Field label="عنوان دکمه">
        {(a11y) => <Input {...a11y} value={draft.button} onChange={(e) => text("button")(e.target.value)} />}
      </Field>
      <Facts
        items={[
          ["زمان و تکرار", "بعد از پاسخ به پیام مرتبط؛ حداکثر ۱ بار در گفتگو"],
          ["اگر کاربر پیشنهاد خودکار را خاموش کند", "تبلیغ نمایش داده نمی‌شود"],
          ["پرداخت", "در سایت ارائه‌دهنده، نه داخل vahidi ai"],
        ]}
      />
    </Form>
  );
}
