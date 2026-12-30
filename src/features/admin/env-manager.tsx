"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { KeyRound, Pencil, Trash2, X } from "lucide-react";
import { useUiStore } from "@/stores/ui-store";
import { cn } from "@/lib/cn";
import { AdminButton, AdminInput, AdminLabel, Panel, PanelTitle, Spinner, StatusPill } from "./ui";

interface EnvListItem {
  key: string;
  label: string;
  description: string;
  secret: boolean;
  group: string;
  source: "panel" | "env" | "unset";
  value?: string;
  overridden: boolean;
  placeholder?: string;
  type: string;
  options?: string[];
}

interface ConfigPayload {
  masterKeyConfigured: boolean;
  masterKeySource: "env" | "db" | null;
  overridesEnabled: boolean;
  keys: EnvListItem[];
}

const groupOrder = ["هوش مصنوعی", "صدا", "ورود‌ها و دمو"];

/** Keys the panel deliberately never touches — listed so the page answers «چرا بقیه نیستند؟» itself. */
const INFRA_KEYS: { key: string; label: string; reason: string }[] = [
  { key: "DATABASE_URL", label: "نشانی پایگاه‌داده", reason: "محل واقعی داده؛ overrideها هم داخل همین دیتابیس ذخیره می‌شوند، پس تغییرش از داخل خودش یعنی مرغ و تخم‌مرغ + قطع ناگهانی همهٔ اتصال‌ها." },
  { key: "DATABASE_SSL", label: "TLS پایگاه‌داده", reason: "فقط لحظهٔ ساخت اتصال خوانده می‌شود؛ بعد از بالا آمدن اثر ندارد." },
  { key: "DATABASE_POOL", label: "تعداد اتصال‌های هم‌زمان", reason: "فقط موقع ساختن pool مصرف می‌شود." },
  { key: "DATABASE_CONNECT_TIMEOUT", label: "مهلت اتصال به پایگاه‌داده (ms)", reason: "فقط موقع ساخت pool مصرف می‌شود." },
  { key: "DATABASE_PATH", label: "مسیر فایل SQLite", reason: "فقط موقع روشن‌شدن سرویس تعیین می‌شود." },
  { key: "DATABASE_MEMORY", label: "اجبار حالت حافظه‌ای", reason: "فقط موقع روشن‌شدن خوانده می‌شود." },
  { key: "DATABASE_FALLBACK", label: "جایگزینی موقت SQLite به‌جای PostgreSQL", reason: "فقط موقع روشن‌شدن خوانده می‌شود." },
  { key: "ADMIN_TOKEN", label: "توکن دسترسی اسکریپتی به پنل", reason: "این همان چیزی است که قفل /api/admin/* را باز می‌کند؛ تغییرش از همان‌جا که هستی یعنی دور زدن قفل." },
  { key: "ADMIN_USER_IDS", label: "شناسهٔ کاربران مدیر (نشست مرورگر)", reason: "باز هم خودِ قفل پنل است؛ از env سرور/Vercel تغییرش بده." },
  { key: "CONFIG_MASTER_KEY", label: "کلید رمزنگاری مقادیر این صفحه", reason: "اگر روی سرور نباشد، پنل خودش یک کلید تصادفی در همان دیتابیس می‌سازد (بدون تنظیم دستی)؛ روی سرور بگذاری امن‌تر است، وگرنه دیدن دیتابیس یعنی دیدن همهٔ مقادیر." },
  { key: "NEXT_PUBLIC_SITE_URL", label: "نشانی عمومی سایت", reason: "در زمان بیلد (next build) داخل باندل‌ها جایگزین می‌شود؛ فقط با بیلد تازه عوض می‌شود." },
  { key: "OTP_DEMO / TELEGRAM_DEMO / BALE_DEMO", label: "فلگ‌های نمایشی ورود", reason: "این‌ها قابل تنظیم‌اند (پایین)؛ اینجا فقط نمونه آمد." },
].filter((item) => item.key !== "OTP_DEMO / TELEGRAM_DEMO / BALE_DEMO");

const SCRIPT_KEYS = "BASE_URL · TELEGRAM_SMOKE_TOKEN · BALE_SMOKE_TOKEN · CHROMIUM_PATH · STUB_PORT · SHOTS_DIR · ONLY — فقط برای اسکریپت‌های تست محلی (scripts/)، نه برای خود اپلیکیشن.";

export function EnvManager() {
  const [payload, setPayload] = useState<ConfigPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [toggleBusy, setToggleBusy] = useState(false);
  const toast = useCallback((message: string) => useUiStore.getState().showToast(message), []);

  const load = useCallback(() => {
    let alive = true;
    fetch("/api/admin/config", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) throw new Error("دسترسی مدیر لازم است.");
        if (!res.ok) throw new Error(`خطای سرور (${res.status})`);
        return (await res.json()) as ConfigPayload;
      })
      .then((body) => {
        if (!alive) return;
        setPayload(body);
        setError(null);
      })
      .catch((err: unknown) => {
        if (alive) setError(err instanceof Error ? err.message : "بارگذاری ناموفق بود");
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => load(), [load]);

  const submit = async (event: FormEvent, key: string) => {
    event.preventDefault();
    if (!draft.trim()) return toast("مقدار خالی است.");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/config", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, value: draft }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) return toast(body?.error ?? "ذخیره نشد");
      setEditing(null);
      setDraft("");
      toast("ذخیره و رمزنگاری شد؛ از درخواست بعدی اعمال می‌شود.");
      load();
    } finally {
      setBusy(false);
    }
  };

  const remove = async (key: string) => {
    const res = await fetch("/api/admin/config", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key }),
    });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) return toast(body?.error ?? "حذف نشد");
    toast("مقدار پنل حذف شد؛ در صورت تنظیم بودن متغیر محیطی، به آن برمی‌گردد.");
    load();
  };

  const togglePanel = async () => {
    if (!payload) return;
    const next = !payload.overridesEnabled;
    setToggleBusy(true);
    try {
      const res = await fetch("/api/admin/config", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      const body = (await res.json().catch(() => null)) as { overridesEnabled?: boolean; error?: string } | null;
      if (!res.ok) return toast(body?.error ?? "تغییر وضعیت نشد");
      toast(next ? "فعال شد؛ از درخواست بعدی مقادیر پنل اعمال می‌شوند." : "خاموش شد؛ مقادیر ذخیره می‌مانند ولی اعمال نمی‌شوند.");
      load();
    } finally {
      setToggleBusy(false);
    }
  };

  if (error) return <Panel><p className="text-xs text-rose-300">{error}</p></Panel>;
  if (!payload) return <Spinner label="در حال خواندن پیکربندی…" />;
  const { masterKeyConfigured, overridesEnabled, keys } = payload;
  const groups = groupOrder.map((name) => ({ name, items: keys.filter((key) => key.group === name) })).filter((group) => group.items.length);
  const unset = keys.filter((k) => k.source === "unset").length;

  return (
    <div className="space-y-5">
      {/* ─── master switch ─── */}
      <div className={cn("flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 transition-colors", overridesEnabled ? "border-emerald-400/30 bg-emerald-400/5" : "border-amber-400/30 bg-amber-400/5")}>
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-slate-100">تغییر متغیرهای محیطی از پنل</p>
          <p className="mt-0.5 max-w-xl text-[10px] leading-5 text-slate-400">
            {overridesEnabled
              ? "فعال است — مقادیر ذخیره‌شده در این صفحه و «مدیریت مدل»، جای متغیرهای محیطی را می‌گیرند و از درخواست بعدی اعمال می‌شوند."
              : "خاموش است — مقادیر ذخیره‌شده پاک نمی‌شوند، ولی نادیده گرفته می‌شوند و همه‌چیز از env واقعی خوانده می‌شود."}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={overridesEnabled}
          aria-label="فعال یا غیرفعال کردن تغییر متغیرهای محیطی از پنل"
          disabled={toggleBusy}
          onClick={togglePanel}
          className={cn("relative h-9 w-16 shrink-0 rounded-full border transition-colors disabled:opacity-50", overridesEnabled ? "border-emerald-400/50 bg-emerald-400/20" : "border-white/15 bg-white/5")}
        >
          <span className={cn("absolute top-1 size-6 rounded-full shadow transition-all", overridesEnabled ? "start-8 bg-emerald-400" : "start-1 bg-slate-500")} />
        </button>
        <p className="w-full text-[9px] leading-5 text-slate-500">
          کلید رمزنگاری:{" "}
          {payload.masterKeySource === "env"
            ? "روی سرور (CONFIG_MASTER_KEY) — بهترین حالت"
            : payload.masterKeySource === "db"
              ? "به‌صورت خودکار داخل پایگاه‌داده ساخته و نگهداری می‌شود — بدون تنظیم سرور کار می‌کند؛ با دیدن دیتابیس مقادیر هم لو می‌روند، پس روی سرور واقعی CONFIG_MASTER_KEY بگذار"
              : "موجود نیست"}
        </p>
      </div>

      {!masterKeyConfigured && (
        <div className="rounded-2xl border border-amber-400/25 bg-amber-400/5 p-4 text-[11px] leading-6 text-amber-200/90">
          <strong>ویرایش از پنل ممکن نشد.</strong> نه <code dir="ltr">CONFIG_MASTER_KEY</code> روی سرور هست و نه پایگاه‌داده در دسترس است — یعنی نه می‌شود مقادیر را رمزنگاری کرد و نه جایی برای ذخیره‌شان هست.{" "}
          اول <code dir="ltr">DATABASE_URL</code> را بگذار (یک پستگرس رایگان کافی است) یا <code dir="ltr">CONFIG_MASTER_KEY</code> را ست کن؛ بعد همین صفحه خودش کار می‌کند.
        </div>
      )}
      {masterKeyConfigured && !overridesEnabled && (
        <p className="rounded-2xl border border-amber-400/25 bg-amber-400/5 p-4 text-[11px] leading-6 text-amber-200/90">
          مقادیر زیر <strong>ذخیره‌اند ولی اعمال نمی‌شوند</strong>. برای فعال کردنشان همان دکمهٔ بالا را روشن کن.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
        <span>{keys.length} متغیر قابل مدیریت · {unset} تا تنظیم‌نشده</span>
        <span>تغییرها رمزنگاری‌شده (AES-256-GCM) و بدون restart اعمال می‌شوند؛ کلید هرگز برگردانده نمی‌شود؛ بدون تنظیم سرور هم کار می‌کند (کلید در دیتابیس)</span>
      </div>

      {groups.map(({ name, items }) => (
        <Panel key={name}>
          <PanelTitle title={name} hint={name === "ورود‌ها و دمو" ? "بدون توکن، ورود تلگرام/بله عمداً بسته است (به‌غیر از دموی صریح)" : undefined} />
          <ul className="divide-y divide-white/5">
            {items.map((item) => {
              const isEditing = editing === item.key;
              return (
                <li key={item.key} className="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {/* Persian name first; the literal env key sits under it */}
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-extrabold text-slate-100">{item.label}</p>
                        <StatusPill
                          value={item.source === "panel" ? "از پنل" : item.source === "env" ? "از متغیر محیطی" : "تنظیم نشده"}
                          tone={item.source === "panel" ? "ok" : item.source === "env" ? "neutral" : "warn"}
                        />
                        {item.secret && <StatusPill value="محرمانه" tone="neutral" />}
                      </div>
                      <code dir="ltr" className="mt-0.5 block text-left text-[9px] text-slate-500">{item.key}</code>
                      <p className="mt-0.5 text-[10px] leading-5 text-slate-500">{item.description}</p>
                      {!item.secret && item.value !== undefined && <p dir="ltr" className="mt-1 truncate text-left text-[10px] text-slate-400">{item.value}</p>}
                      {!item.secret && item.value === undefined && <p className="mt-1 text-[10px] text-slate-600">—</p>}
                    </div>
                    <div className="flex shrink-0 items-start gap-1.5">
                      {masterKeyConfigured && !isEditing && (
                        <button type="button" onClick={() => { setEditing(item.key); setDraft(""); }} aria-label={`تغییر ${item.key}`} className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/5">
                          <Pencil size={14} />
                        </button>
                      )}
                      {masterKeyConfigured && isEditing && (
                        <button type="button" onClick={() => setEditing(null)} aria-label="بستن" className="rounded-lg border border-white/10 p-2 text-slate-400 hover:bg-white/5">
                          <X size={14} />
                        </button>
                      )}
                      {masterKeyConfigured && item.overridden && !isEditing && (
                        <button type="button" onClick={() => remove(item.key)} aria-label={`حذف مقدار پنل ${item.key}`} className="rounded-lg border border-rose-400/30 p-2 text-rose-300 hover:bg-rose-400/10">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing && (
                    <form onSubmit={(event) => submit(event, item.key)} className="mt-2 flex flex-wrap items-end gap-2">
                      <label className="min-w-56 flex-1">
                        <AdminLabel>{item.secret ? "مقدار تازه (هرگز ذخیره یا نمایش داده نمی‌شود)" : "مقدار تازه"}</AdminLabel>
                        <AdminInput
                          type={item.secret ? "password" : "text"}
                          dir="ltr"
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="off"
                          spellCheck={false}
                          value={draft}
                          onChange={(event) => setDraft(event.target.value)}
                          placeholder={item.placeholder}
                          list={item.options ? `opts-${item.key}` : undefined}
                        />
                        {item.options && (
                          <datalist id={`opts-${item.key}`}>
                            {item.options.map((option) => (
                              <option key={option} value={option} />
                            ))}
                          </datalist>
                        )}
                      </label>
                      <AdminButton type="submit" disabled={busy}>{busy ? "در حال ذخیره…" : "ذخیره"}</AdminButton>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
      ))}

      {/* ─── why the rest are not here + the literal names ─── */}
      <Panel>
        <div className="mb-2 flex items-center gap-1.5">
          <KeyRound size={13} className="text-[#ffd54a]" />
          <h2 className="text-xs font-extrabold text-slate-100">چرا بقیه در پنل نیستند؟ (فقط از سرور)</h2>
        </div>
        <ul className="divide-y divide-white/5">
          {INFRA_KEYS.map((item) => (
            <li key={item.key} className="py-2.5">
              <p className="text-[11px] font-extrabold text-slate-200">{item.label}</p>
              <code dir="ltr" className="mt-0.5 block text-left text-[9px] text-slate-500">{item.key}</code>
              <p className="mt-0.5 text-[9px] leading-5 text-slate-600">{item.reason}</p>
            </li>
          ))}
        </ul>
        <p dir="auto" className="mt-2 border-t border-white/5 pt-2 text-[9px] leading-5 text-slate-600">{SCRIPT_KEYS}</p>
      </Panel>
    </div>
  );
}
