"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { KeyRound, Pencil, Trash2, X } from "lucide-react";
import { useUiStore } from "@/stores/ui-store";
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
  keys: EnvListItem[];
}

const groupOrder = ["هوش مصنوعی", "صدا", "ورود‌ها و دمو"];

export function EnvManager() {
  const [payload, setPayload] = useState<ConfigPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = (message: string) => useUiStore.getState().showToast(message);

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

  if (error) return <Panel><p className="text-xs text-rose-300">{error}</p></Panel>;
  if (!payload) return <Spinner label="در حال خواندن پیکربندی…" />;
  const { masterKeyConfigured, keys } = payload;
  const groups = groupOrder.map((name) => ({ name, items: keys.filter((key) => key.group === name) })).filter((group) => group.items.length);
  const unset = keys.filter((k) => k.source === "unset").length;

  return (
    <div className="space-y-5">
      {!masterKeyConfigured && (
        <div className="rounded-2xl border border-amber-400/25 bg-amber-400/5 p-4 text-[11px] leading-6 text-amber-200/90">
          <strong>ویرایش از پنل غیرفعال است.</strong> روی سرور (یا Vercel) <code dir="ltr">CONFIG_MASTER_KEY</code> را تنظیم کن — مثلاً با{" "}
          <code dir="ltr">openssl rand -hex 32</code>. تا آن زمان مقادیر فقط از متغیرهای محیطی واقعی خوانده می‌شوند و همین‌جا نمایش داده می‌شوند.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
        <span>{keys.length} متغیر قابل مدیریت · {unset} تا تنظیم‌نشده</span>
        <span>تغییرها رمزنگاری‌شده (AES-256-GCM) و بدون restart اعمال می‌شوند؛ کلید هرگز برگردانده نمی‌شود</span>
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
                      <div className="flex flex-wrap items-center gap-2">
                        <code dir="ltr" className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] font-bold text-[#ffd54a]">{item.key}</code>
                        <StatusPill
                          value={item.source === "panel" ? "از پنل" : item.source === "env" ? "از متغیر محیطی" : "تنظیم نشده"}
                          tone={item.source === "panel" ? "ok" : item.source === "env" ? "neutral" : "warn"}
                        />
                        {item.secret && <StatusPill value="محرمانه" tone="neutral" />}
                      </div>
                      <p className="mt-1 text-xs font-bold text-slate-100">{item.label}</p>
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

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-[10px] leading-6 text-slate-500">
        <p className="mb-1 flex items-center gap-1.5 font-bold text-slate-300"><KeyRound size={12} /> چرا این کلیدها در فهرست نیستند؟</p>
        <p dir="auto">
          <code>DATABASE_URL</code> و هم‌تیمی‌هایش (SSL/Pool/…) محل داده را تعیین می‌کنند و تغییرشان از پنل یعنی قطعی ناگهانی اتصال‌هاست؛{" "}
          <code>ADMIN_TOKEN</code> و <code>ADMIN_USER_IDS</code> همان چیزی هستند که این پنل را محافظت می‌کنند (تغییرشان از همان‌جا که درش هستی یعنی دور زدن قفل)؛{" "}
          <code>CONFIG_MASTER_KEY</code> کلید رمزنگاری همین مقادیر است. این‌ها فقط از تنظیمات Vercel/سرور قابل تغییرند.
        </p>
      </div>
    </div>
  );
}
