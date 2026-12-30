"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toEnglishDigits } from "@/lib/format";
import { useAdminStore } from "@/stores/admin-store";
import { useUiStore } from "@/stores/ui-store";
import type { AdminSettings, ChatbotSettings, ChatLimitSettings, GuardrailsSettings, PromoSettings } from "@/server/defaults";
import { AdminButton, AdminInput, AdminLabel, AdminTextarea, Empty, Spinner } from "./ui";
import { putAdminSettings } from "./use-admin-data";

const saved = () => useUiStore.getState().showToast("ذخیره شد و روی سرور اعمال شد.");
const failed = (message: string) => useUiStore.getState().showToast(message);

/** Loads live admin settings from the API; falls back to the store only while loading. */
function useLiveSettings() {
  const [live, setLive] = useState<AdminSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/admin/settings", { cache: "no-store" });
        if (res.status === 401) throw new Error("دسترسی مدیر لازم است.");
        if (!res.ok) throw new Error(`خطای سرور (${res.status})`);
        const body = (await res.json()) as AdminSettings;
        if (cancelled) return;
        setLive(body);
        useAdminStore.getState().applyServer(body);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "بارگذاری ناموفق بود");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return { live, error };
}

function Shell({ label, onSubmit, children }: { label: string; onSubmit: () => void | Promise<void>; children: ReactNode }) {
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await onSubmit();
    } finally {
      setBusy(false);
    }
  };
  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      {children}
      <AdminButton type="submit" disabled={busy}>
        {busy ? "در حال ذخیره…" : label}
      </AdminButton>
    </form>
  );
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-start"
    >
      <span className="text-xs font-bold text-slate-200">{label}</span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-[#ffc501]" : "bg-slate-600"}`}>
        <span className={`absolute top-1 size-4 rounded-full bg-white transition-all ${checked ? "right-6" : "right-1"}`} />
      </span>
    </button>
  );
}

function Loading() {
  return <Spinner label="در حال خواندن تنظیمات زندهٔ سرور…" />;
}

function ErrorNote({ message }: { message: string }) {
  return <Empty>{message}</Empty>;
}

export function ChatbotForm() {
  const { live, error } = useLiveSettings();
  if (error) return <ErrorNote message={error} />;
  if (!live) return <Loading />;
  return <ChatbotFormInner key={JSON.stringify(live.chatbot)} initial={live.chatbot} />;
}

function ChatbotFormInner({ initial }: { initial: ChatbotSettings }) {
  const [draft, setDraft] = useState(initial);
  return (
    <Shell
      label="ذخیرهٔ دستیار هوشمند"
      onSubmit={async () => {
        if (!draft.welcome.trim()) return failed("پیام خوش‌آمد را بنویس.");
        if (!draft.name.trim()) return failed("نام دستیار را بنویس.");
        const result = await putAdminSettings({ chatbot: draft });
        if (!result.ok) return failed(result.message);
        useAdminStore.getState().setChatbot(draft);
        saved();
      }}
    >
      <Switch label="دستیار فعال است" checked={draft.active} onChange={(active) => setDraft({ ...draft, active })} />
      <label className="block">
        <AdminLabel>نام دستیار</AdminLabel>
        <AdminInput dir="auto" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
      </label>
      <label className="block">
        <AdminLabel>حوزهٔ تخصص</AdminLabel>
        <AdminInput value={draft.expertise} onChange={(e) => setDraft({ ...draft, expertise: e.target.value })} />
      </label>
      <label className="block">
        <AdminLabel>سبک پاسخ</AdminLabel>
        <AdminInput value={draft.style} onChange={(e) => setDraft({ ...draft, style: e.target.value })} placeholder="مثلاً: کوتاه، بدون تضمین سود" />
      </label>
      <label className="block">
        <AdminLabel>پیام خوش‌آمد</AdminLabel>
        <AdminTextarea value={draft.welcome} onChange={(e) => setDraft({ ...draft, welcome: e.target.value })} />
      </label>
      <label className="block">
        <AdminLabel>دستور پایهٔ پاسخ‌گویی (به پرامپت سیستم اضافه می‌شود)</AdminLabel>
        <AdminTextarea value={draft.instruction} onChange={(e) => setDraft({ ...draft, instruction: e.target.value })} />
      </label>
      <p className="text-[10px] leading-5 text-slate-500">
        این مقادیر در همان لحظه روی مسیر واقعی چت اعمال می‌شوند؛ نیازی به انتشار مجدد نیست. قیمت‌ها و اعداد همچنان فقط از بستهٔ دادهٔ سرور می‌آیند.
      </p>
    </Shell>
  );
}

export function GuardrailsForm() {
  const { live, error } = useLiveSettings();
  if (error) return <ErrorNote message={error} />;
  if (!live) return <Loading />;
  return <GuardrailsFormInner key={JSON.stringify(live.guardrails)} initial={live.guardrails} />;
}

function GuardrailsFormInner({ initial }: { initial: GuardrailsSettings }) {
  const [draft, setDraft] = useState(initial);
  return (
    <Shell
      label="ذخیرهٔ گاردریل‌ها"
      onSubmit={async () => {
        const result = await putAdminSettings({ guardrails: draft });
        if (!result.ok) return failed(result.message);
        useAdminStore.getState().setGuardrails(draft);
        saved();
      }}
    >
      <Switch label="مسدودسازی تزریق پرامپت (سمت سرور، پیش از مدل)" checked={draft.promptInjectionBlock} onChange={(promptInjectionBlock) => setDraft({ ...draft, promptInjectionBlock })} />
      <Switch label="یادآوری اینکه قیمت‌ها نمونه و غیرالزام‌آورند" checked={draft.priceDisclaimer} onChange={(priceDisclaimer) => setDraft({ ...draft, priceDisclaimer })} />
      <p className="text-[10px] leading-5 text-slate-500">
        گاردریل تزریق پرامپت در «مسیر» چت اجرا می‌شود: وقتی الگوی حمله تشخیص داده شود، اصلاً مدلی فراخوانی نمی‌شود و پاسخ ثابت بازمی‌گردد. این یک فیلتر قطعی است، نه قول مدل.
      </p>
    </Shell>
  );
}

export function ChatLimitForm() {
  const { live, error } = useLiveSettings();
  if (error) return <ErrorNote message={error} />;
  if (!live) return <Loading />;
  return <ChatLimitFormInner key={JSON.stringify(live.limit)} initial={live.limit} />;
}

function ChatLimitFormInner({ initial }: { initial: ChatLimitSettings }) {
  const [free, setFree] = useState(String(initial.freeMessages));
  const [warnAt, setWarnAt] = useState(String(initial.warnAt));
  return (
    <Shell
      label="ذخیرهٔ سقف چت"
      onSubmit={async () => {
        const freeMessages = Number(toEnglishDigits(free));
        const warn = Number(toEnglishDigits(warnAt));
        if (!Number.isInteger(freeMessages) || freeMessages < 0 || freeMessages > 1000) return failed("عددی بین ۰ تا ۱۰۰۰ وارد کن.");
        if (!Number.isInteger(warn) || warn < 0 || warn >= Math.max(freeMessages, 1)) return failed("هشدار باید کمتر از تعداد پیام رایگان باشد.");
        const next = { freeMessages, warnAt: warn };
        const result = await putAdminSettings({ limit: next });
        if (!result.ok) return failed(result.message);
        useAdminStore.getState().setLimit(next);
        saved();
      }}
    >
      <label className="block">
        <AdminLabel>تعداد پیام رایگان برای هر حساب</AdminLabel>
        <AdminInput inputMode="numeric" value={free} onChange={(e) => setFree(e.target.value)} />
      </label>
      <label className="block">
        <AdminLabel>نمایش هشدار وقتی این تعداد پیام باقی مانده</AdminLabel>
        <AdminInput inputMode="numeric" value={warnAt} onChange={(e) => setWarnAt(e.target.value)} />
      </label>
      <p className="text-[10px] leading-5 text-slate-500">فقط پیام‌های پذیرفته‌شده محاسبه می‌شوند. خرید دوره، سهمیهٔ چت را باز نمی‌کند.</p>
    </Shell>
  );
}

export function CoursePromoForm() {
  const { live, error } = useLiveSettings();
  if (error) return <ErrorNote message={error} />;
  if (!live) return <Loading />;
  return <CoursePromoFormInner key={JSON.stringify(live.promo)} initial={live.promo} />;
}

function CoursePromoFormInner({ initial }: { initial: PromoSettings }) {
  const [draft, setDraft] = useState(initial);
  const set = (key: keyof PromoSettings) => (value: string) => setDraft({ ...draft, [key]: value });
  return (
    <Shell
      label="ذخیرهٔ معرفی دوره"
      onSubmit={async () => {
        if (!draft.title.trim() || !draft.text.trim() || !draft.button.trim()) return failed("عنوان، متن و دکمه را کامل کن.");
        if (!/^https:\/\/\S+$/.test(draft.url.trim())) return failed("نشانی باید با https شروع شود.");
        const next = { ...draft, url: draft.url.trim() };
        const result = await putAdminSettings({ promo: next });
        if (!result.ok) return failed(result.message);
        useAdminStore.getState().setPromo(next);
        saved();
      }}
    >
      <Switch label="نمایش کارت معرفی دوره در چت" checked={draft.enabled} onChange={(enabled) => setDraft({ ...draft, enabled })} />
      <label className="block">
        <AdminLabel>عنوان کارت</AdminLabel>
        <AdminInput value={draft.title} onChange={(e) => set("title")(e.target.value)} />
      </label>
      <label className="block">
        <AdminLabel>متن کارت</AdminLabel>
        <AdminTextarea value={draft.text} onChange={(e) => set("text")(e.target.value)} />
      </label>
      <label className="block">
        <AdminLabel>نشانی صفحهٔ خرید</AdminLabel>
        <AdminInput dir="ltr" inputMode="url" value={draft.url} onChange={(e) => set("url")(e.target.value)} />
      </label>
      <label className="block">
        <AdminLabel>عنوان دکمه</AdminLabel>
        <AdminInput value={draft.button} onChange={(e) => set("button")(e.target.value)} />
      </label>
    </Shell>
  );
}
