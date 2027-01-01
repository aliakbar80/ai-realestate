"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  BrainCircuit,
  Check,
  Cloud,
  Ear,
  Mic,
  Search,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useUiStore } from "@/stores/ui-store";
import { faNumber } from "@/lib/format";
import { cn } from "@/lib/cn";
import { AdminButton, AdminInput, AdminLabel, Panel, Spinner, StatusPill } from "./ui";

interface ModelKey {
  key: string;
  label: string;
  description: string;
  secret: boolean;
  source: "panel" | "env" | "unset";
  value?: string;
  overridden: boolean;
  placeholder?: string;
  type: string;
  options?: string[];
  group: string;
}

type Provider = "edge" | "ttsmaker" | "gapgpt" | "off";
const TEXT_KEYS = ["AI_API_KEY", "AI_BASE_URL", "AI_MODEL", "AI_FALLBACK_MODEL"];
const TTS_EDITOR_KEYS = ["AI_TTS_MODEL", "AI_TTS_VOICE", "AI_TTS_FALLBACK_MODEL", "AI_TTS_FALLBACK_VOICE", "TTSMAKER_API_KEY", "TTSMAKER_VOICE_ID"];
const sourceTone = (source: ModelKey["source"]) =>
  source === "panel" ? ("ok" as const) : source === "env" ? ("neutral" as const) : ("warn" as const);
const sourceLabel = (source: ModelKey["source"]) => (source === "panel" ? "از پنل" : source === "env" ? "از env" : "تنظیم نشده");

export function ModelManager() {
  const [keys, setKeys] = useState<ModelKey[] | null>(null);
  const [masterKeyConfigured, setMasterKeyConfigured] = useState(true);
  const [overridesEnabled, setOverridesEnabled] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [result, setResult] = useState<{ action: string; ok: boolean; body: Record<string, unknown> } | null>(null);
  const [models, setModels] = useState<string[] | null>(null);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsQuery, setModelsQuery] = useState("");
  const [sttReady, setSttReady] = useState<boolean | null>(null);
  const [target, setTarget] = useState<"AI_MODEL" | "AI_FALLBACK_MODEL">("AI_MODEL");
  const toast = useCallback((message: string) => useUiStore.getState().showToast(message), []);

  const load = useCallback(() => {
    let alive = true;
    fetch("/api/admin/models", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) throw new Error("دسترسی مدیر لازم است.");
        if (!res.ok) throw new Error(`خطای سرور (${res.status})`);
        return (await res.json()) as { masterKeyConfigured: boolean; overridesEnabled: boolean; keys: ModelKey[] };
      })
      .then((body) => {
        if (!alive) return;
        setKeys(body.keys);
        setMasterKeyConfigured(body.masterKeyConfigured);
        setOverridesEnabled(body.overridesEnabled ?? true);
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

  useEffect(() => {
    let alive = true;
    fetch("/api/voice", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { stt?: boolean } | null) => {
        if (alive) setSttReady(Boolean(body?.stt));
      })
      .catch(() => {
        if (alive) setSttReady(null);
      });
    return () => {
      alive = false;
    };
  }, []);

  const save = useCallback(
    async (key: string, value: string) => {
      const res = await fetch("/api/admin/config", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, value }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        toast(body?.error ?? "ذخیره نشد");
        return false;
      }
      return true;
    },
    [toast],
  );

  const submit = async (event: FormEvent, key: string) => {
    event.preventDefault();
    if (!draft.trim()) return toast("مقدار خالی است.");
    setBusy(true);
    const ok = await save(key, draft);
    setBusy(false);
    if (ok) {
      setEditing(null);
      setDraft("");
      toast("ذخیره شد؛ از درخواست بعدی اعمال می‌شود.");
      load();
    }
  };

  const remove = async (key: string) => {
    const res = await fetch("/api/admin/config", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key }),
    });
    if (!res.ok) return toast("حذف نشد");
    toast("به مقدار محیطی برگشت.");
    load();
  };

  const quickSet = async (key: string, value: string) => {
    if (await save(key, value)) {
      toast("تنظیم شد؛ از درخواست بعدی اعمال می‌شود.");
      load();
    }
  };

  const test = async (action: "test-text" | "test-tts" | "test-stt") => {
    setTesting(action);
    setResult(null);
    try {
      const res = await fetch("/api/admin/models", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      setResult({ action, ok: Boolean(body.ok), body });
    } catch {
      setResult({ action, ok: false, body: { message: "اتصال برقرار نشد" } });
    } finally {
      setTesting(null);
    }
  };

  const fetchModels = async () => {
    setModelsLoading(true);
    setModelsError(null);
    try {
      const res = await fetch("/api/admin/models", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "list-models" }),
      });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; models?: string[]; message?: string; count?: number } | null;
      if (!res.ok || !body?.ok) throw new Error(body?.message ?? `خطای سرور (${res.status})`);
      setModels(body.models ?? []);
      toast(`${faNumber(body.count ?? 0)} مدل از حساب شما آمد.`);
    } catch (err) {
      setModelsError(err instanceof Error ? err.message : "فهرست مدل‌ها خوانده نشد");
    } finally {
      setModelsLoading(false);
    }
  };

  if (error) return <Panel><p className="text-xs text-rose-300">{error}</p></Panel>;
  if (!keys) return <Spinner label="در حال خواندن مرکز مدل‌ها…" />;
  const byKey = new Map(keys.map((item) => [item.key, item]));
  const get = (key: string) => byKey.get(key)!;
  const isSet = (key: string) => get(key)?.source !== "unset";

  const provider = (get("TTS_PROVIDER")?.value?.toLowerCase() ?? "edge") as Provider;
  const ttsReady =
    provider === "off" ? null : provider === "edge" ? true : provider === "ttsmaker" ? isSet("TTSMAKER_API_KEY") : isSet("AI_API_KEY");

  /* ---------- shared bits ---------- */

  const sourcePill = (item: ModelKey) => <StatusPill value={sourceLabel(item.source)} tone={sourceTone(item.source)} />;

  const editRow = (item: ModelKey) => {
    const isEditing = editing === item.key;
    return (
      <li key={item.key} className="py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold text-slate-100">{item.label}</span>
              {sourcePill(item)}
              {item.secret && <StatusPill value="محرمانه" tone="neutral" />}
            </span>
            <code dir="ltr" className="mt-0.5 block text-left text-[9px] text-slate-500">{item.key}</code>
            {!item.secret && item.value !== undefined && <span dir="ltr" className="mt-0.5 block truncate text-left text-[11px] font-bold text-slate-300">{item.value}</span>}
            {!item.secret && item.value === undefined && <span className="mt-0.5 block text-[10px] text-slate-600">تنظیم نشده</span>}
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {masterKeyConfigured && !isEditing && (
              <button type="button" onClick={() => { setEditing(item.key); setDraft(""); }} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] font-bold text-slate-300 hover:bg-white/5">
                {item.secret ? "تغییر کلید" : "تغییر"}
              </button>
            )}
            {isEditing && (
              <button type="button" onClick={() => setEditing(null)} aria-label="بستن" className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/5">
                <X size={13} />
              </button>
            )}
            {masterKeyConfigured && item.overridden && !isEditing && (
              <button type="button" onClick={() => remove(item.key)} aria-label={`حذف ${item.key}`} title="برگرداندن به مقدار متغیر محیطی" className="rounded-lg border border-rose-400/30 px-2.5 py-1.5 text-[10px] font-bold text-rose-300 hover:bg-rose-400/10">
                بازگشت به env
              </button>
            )}
          </span>
        </div>
        {isEditing && (
          <form onSubmit={(event) => submit(event, item.key)} className="mt-2 flex flex-wrap items-end gap-2">
            <label className="min-w-48 flex-1">
              <AdminLabel>{item.secret ? "مقدار تازه (هرگز برنمی‌گردد)" : item.label}</AdminLabel>
              <AdminInput
                type={item.secret ? "password" : "text"}
                dir="ltr"
                autoComplete="off"
                spellCheck={false}
                placeholder={item.placeholder}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                list={item.options ? `mopts-${item.key}` : undefined}
              />
              {item.options && (
                <datalist id={`mopts-${item.key}`}>
                  {item.options.map((option) => <option key={option} value={option} />)}
                </datalist>
              )}
            </label>
            <AdminButton type="submit" disabled={busy}>{busy ? "…" : "ذخیره"}</AdminButton>
          </form>
        )}
      </li>
    );
  };

  const statusTile = (icon: ReactNode, title: string, ready: boolean | null, sub: string, labels?: { on: string; off: string }) => (
    <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
      <span aria-hidden className={cn("grid size-12 shrink-0 place-items-center rounded-xl", ready === true ? "bg-emerald-400/10 text-emerald-300" : ready === false ? "bg-amber-400/10 text-amber-300" : "bg-slate-400/10 text-slate-400")}>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-[10px] font-bold text-slate-500">{title}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-[11px] font-extrabold text-slate-100">
          <span aria-hidden className={cn("size-2 rounded-full", ready === true ? "bg-emerald-400" : ready === false ? "bg-amber-400" : "bg-slate-500")} />
          {ready === null ? "خاموش" : ready ? labels?.on ?? "پیکربندی شده" : labels?.off ?? "نیازمند کلید"}
        </span>
        <span className="mt-0.5 block truncate text-[9px] text-slate-500" dir="ltr">{sub}</span>
      </span>
    </div>
  );

  const resultBox = (action: string): ReactNode => {
    if (result?.action !== action) return null;
    const body = result.body;
    const attempts = Array.isArray(body.attempts) ? (body.attempts as { model: string; ok: boolean; latencyMs: number; error?: string }[]) : null;
    const maxLatency = attempts ? Math.max(...attempts.map((a) => a.latencyMs), 1) : 1;
    return (
      <div className={cn("mt-3 rounded-2xl border p-4 text-[11px] leading-6", result.ok ? "border-emerald-400/30 bg-emerald-400/5" : "border-rose-400/30 bg-rose-400/5")} dir="auto">
        <p className={cn("font-extrabold", result.ok ? "text-emerald-300" : "text-rose-300")}>{result.ok ? "✓ موفق" : body.skipped ? "این تست خودکار ممکن نیست" : "✗ ناموفق"}</p>
        {typeof body.message === "string" && <p className="mt-1 text-slate-300">{body.message}</p>}
        {typeof body.tested === "string" && <p className="mt-1 text-slate-300" dir="ltr"><code>{body.tested}</code> — {faNumber(Number(body.latencyMs ?? 0))} ms</p>}
        {typeof body.bytes === "number" && <p className="mt-1 text-slate-300" dir="ltr">{String(body.provider)} · {String(body.voice ?? body.model ?? "")} · {faNumber(body.bytes)} bytes · {faNumber(Number(body.latencyMs ?? 0))} ms</p>}
        {typeof body.voices === "number" && <p className="mt-1 text-slate-300">{faNumber(body.voices)} صدا در حساب پیدا شد.</p>}
        {attempts && (
          <ul className="mt-2 space-y-1.5" dir="ltr">
            {attempts.map((attempt, index) => (
              <li key={index} className="flex items-center gap-2">
                <span className={cn("w-4 shrink-0 text-center", attempt.ok ? "text-emerald-400" : "text-rose-400")}>{attempt.ok ? "✓" : "✗"}</span>
                <span className="w-56 shrink-0 truncate text-slate-300">{attempt.model}</span>
                <span className="h-2 w-40 overflow-hidden rounded-full bg-white/10">
                  <span className={cn("block h-full rounded-full", attempt.ok ? "bg-gradient-to-r from-amber-300 to-amber-500" : "bg-rose-400/70")} style={{ width: `${Math.max(6, (attempt.latencyMs / maxLatency) * 100)}%` }} />
                </span>
                <span className="tabular-nums text-slate-500">{faNumber(attempt.latencyMs)} ms</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  const providerCards: { id: Provider; title: string; sub: string; icon: ReactNode; need: string | null }[] = [
    { id: "edge", title: "Edge (رایگان)", sub: "صداهای نورال مایکروسافت فارسی — بدون کلید", icon: <Volume2 size={22} />, need: null },
    { id: "ttsmaker", title: "TTSMaker", sub: "طبیعی‌ترین صدای فارسی — پولی", icon: <Sparkles size={22} />, need: "TTSMAKER_API_KEY" },
    { id: "gapgpt", title: "گپ‌جی‌پی‌تی (TTS)", sub: "از کلید AI سرویس خودت — درصدی", icon: <Cloud size={22} />, need: "AI_API_KEY" },
    { id: "off", title: "خاموش", sub: "فقط متن؛ صدایی خوانده نمی‌شود", icon: <VolumeX size={22} />, need: null },
  ];
  const edgeVoiceCards = [
    { value: "fa-IR-DilaraNeural", label: "Dilara — زن", role: "صدای زن فارسی" },
    { value: "fa-IR-FaridNeural", label: "Farid — مرد", role: "صدای مرد فارسی" },
  ];
  const currentEdgeVoice = get("EDGE_TTS_VOICE")?.value ?? "fa-IR-DilaraNeural";

  return (
    <div className="space-y-5">
      {/* Hero — وضعیت کلی سه دامنه */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-l from-[#1b2e66] via-[#141d3a] to-[#0b1220] p-5">
        <div aria-hidden className="pointer-events-none absolute -top-20 -left-16 size-64 rounded-full bg-[#ffc501]/10 blur-3xl" />
        <p className="text-[10px] font-bold tracking-[0.18em] text-[#ffd54a]">MODEL CONTROL CENTER</p>
        <h2 className="mt-1 text-xl font-black text-white">مرکز کنترل مدل‌ها</h2>
        <p className="mt-1 max-w-2xl text-[11px] leading-6 text-slate-400">همهٔ مدل‌هایی که محصول واقعاً صدا می‌زند — در یک صفحه. هر تغییر، رمزنگاری‌شده ذخیره و از درخواست بعدی اعمال می‌شود.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {statusTile(<BrainCircuit size={22} />, "مدل متن (Chat)", isSet("AI_API_KEY"), get("AI_MODEL")?.value ?? get("AI_API_KEY")?.placeholder ?? "بدون کلید")}
          {statusTile(<Ear size={22} />, "گفتار به متن (STT)", sttReady, "پشتیبان سرور (سایدکار TinyASR)", { on: "موتور سرور بالاست", off: "موتور سرور خاموش" })}
          {statusTile(<Mic size={22} />, "متن به گفتار (TTS)", ttsReady, provider === "off" ? "خاموش" : provider)}
        </div>
      </div>

      {!masterKeyConfigured && (
        <p className="rounded-2xl border border-amber-400/25 bg-amber-400/5 p-4 text-[11px] leading-6 text-amber-200/90">
          ویرایش ممکن نشد: نه <code dir="ltr">CONFIG_MASTER_KEY</code> روی سرور هست و نه پایگاه‌داده در دسترس است (برای ذخیره و رمزنگاری). اول <code dir="ltr">DATABASE_URL</code> یا <code dir="ltr">CONFIG_MASTER_KEY</code> را بگذار. خواندن و «تست» کار می‌کند.
        </p>
      )}
      {masterKeyConfigured && !overridesEnabled && (
        <p className="rounded-2xl border border-amber-400/25 bg-amber-400/5 p-4 text-[11px] leading-6 text-amber-200/90">
          سوییچ «تغییر متغیرهای محیطی از پنل» در صفحهٔ <strong>متغیرهای محیطی</strong> خاموش است؛ مقادیر ذخیره‌شده اعمال نمی‌شوند. روشنش کن تا این صفحه هم دوباره اعمال شود.
        </p>
      )}

      {/* ───── مدل متن ───── */}
      <Panel>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-100">مدل متن (Chat)</h2>
            <p className="mt-0.5 text-[10px] leading-5 text-slate-500">کلید و نشانی سرویس و مدل اصلی/جایگزین — همان‌هایی که این لحظه چت صدا می‌زند.</p>
          </div>
          <AdminButton type="button" onClick={() => test("test-text")} disabled={testing !== null} className="from-sky-300 to-sky-500 text-sky-950">
            {testing === "test-text" ? "در حال تست…" : "تست واقعی مدل (کمتر از ۱۰ توکن)"}
          </AdminButton>
        </div>
        <ul className="divide-y divide-white/5">{TEXT_KEYS.map((key) => editRow(get(key)))}</ul>
        {resultBox("test-text")}

        {/* انتخاب گرافیکی از مدل‌های مدل فروشنده */}
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-extrabold text-slate-200">انتخاب از مدل‌های حساب شما</p>
            <div className="flex items-center gap-2">
              <div role="tablist" aria-label="هدف تنظیم" className="flex rounded-xl border border-white/10 p-0.5 text-[10px] font-bold">
                {([["AI_MODEL", "مدل اصلی"], ["AI_FALLBACK_MODEL", "مدل جایگزین"]] as const).map(([value, label]) => (
                  <button key={value} role="tab" aria-selected={target === value} onClick={() => setTarget(value)} className={cn("rounded-lg px-3 py-1.5 transition-colors", target === value ? "bg-[#ffc501] text-[#14234f]" : "text-slate-400 hover:text-slate-200")}>
                    {label}
                  </button>
                ))}
              </div>
              <button type="button" onClick={fetchModels} disabled={modelsLoading} className="rounded-xl border border-[#ffc501]/40 bg-[#ffc501]/10 px-3 py-1.5 text-[10px] font-extrabold text-[#ffd54a] hover:bg-[#ffc501]/20 disabled:opacity-50">
                {modelsLoading ? "در حال خواندن…" : "دریافت فهرست مدل‌ها"}
              </button>
            </div>
          </div>
          {modelsError && <p className="mt-2 text-[10px] text-rose-300">{modelsError}</p>}
          {models && (
            <>
              <label className="relative mt-3 block">
                <Search size={12} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-500" />
                <input value={modelsQuery} onChange={(event) => setModelsQuery(event.target.value)} placeholder={`جستجو در ${faNumber(models.length)} مدل…`} aria-label="جستجو در مدل‌ها" className="h-9 w-full rounded-xl border border-white/10 bg-white/5 ps-8 pe-3 text-[11px] outline-none focus:border-[#ffc501]/50" dir="ltr" />
              </label>
              <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto pe-1" dir="ltr">
                {models.filter((id) => id.toLowerCase().includes(modelsQuery.toLowerCase())).map((id) => {
                  const current = get(target)?.value === id;
                  return (
                    <li key={id} className="flex items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.04] px-3 py-1.5">
                      <code className="truncate text-[10px] text-slate-200">{id}</code>
                      {current ? <span className="flex shrink-0 items-center gap-1 text-[10px] font-bold text-emerald-300"><Check size={11} /> انتخاب شده</span>
                        : masterKeyConfigured ? (
                          <button type="button" onClick={() => quickSet(target, id)} className="shrink-0 rounded-lg border border-white/10 px-2 py-1 text-[10px] font-bold text-slate-200 hover:border-[#ffc501]/50 hover:text-[#ffd54a]">انتخاب</button>
                        ) : null}
                    </li>
                  );
                })}
                {models.filter((id) => id.toLowerCase().includes(modelsQuery.toLowerCase())).length === 0 && <li className="px-3 py-4 text-center text-[10px] text-slate-500">مدلی با این نام نیست.</li>}
              </ul>
            </>
          )}
          {!models && !modelsError && <p className="mt-2 text-[10px] text-slate-500">با «دریافت فهرست مدل‌ها»، مدل‌هایی که همین کلید به آن‌ها دسترسی دارد دقیقاً از خود سرویس می‌آیند — نه از حدس.</p>}
        </div>
      </Panel>

      {/* ───── متن به گفتار ───── */}
      <Panel>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-100">متن به گفتار (TTS)</h2>
            <p className="mt-0.5 text-[10px] leading-5 text-slate-500">کدام موتور این پروژه صحبت کند را همینجا انتخاب کن — کارت را بزن.</p>
          </div>
          <AdminButton type="button" onClick={() => test("test-tts")} disabled={testing !== null} className="from-teal-300 to-teal-500 text-teal-950">
            {testing === "test-tts" ? "در حال ساخت صدا…" : "تست واقعی صدا («سلام»)"}
          </AdminButton>
        </div>

        {/* کارت‌های provider */}
        <div role="radiogroup" aria-label="ارائه‌دهندهٔ صدا" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {providerCards.map((card) => {
            const selected = provider === card.id;
            const need = card.need ? isSet(card.need) : true;
            return (
              <button
                key={card.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={!masterKeyConfigured}
                onClick={() => quickSet("TTS_PROVIDER", card.id)}
                className={cn(
                  "group rounded-2xl border p-3 text-start transition-all",
                  selected ? "border-[#ffc501]/60 bg-gradient-to-b from-[#ffc501]/15 to-[#ffc501]/5 ring-2 ring-[#ffc501]/40" : "border-white/10 bg-white/[0.04] hover:border-white/20",
                  !masterKeyConfigured && "cursor-not-allowed opacity-70",
                )}
              >
                <span className={cn("flex items-center justify-between", selected ? "text-[#ffd54a]" : "text-slate-400 group-hover:text-slate-200")}>
                  {card.icon}
                  {selected && <Check size={16} className="text-[#ffc501]" />}
                </span>
                <span className="mt-2 block text-[11px] font-extrabold text-slate-100">{card.title}</span>
                <span className="mt-0.5 block text-[9px] leading-4 text-slate-500">{card.sub}</span>
                {card.need && (
                  <span className={cn("mt-1.5 inline-flex items-center gap-1 text-[9px] font-bold", need ? "text-emerald-400" : "text-amber-400")}>
                    <span className={cn("size-1.5 rounded-full", need ? "bg-emerald-400" : "bg-amber-400")} />
                    {need ? `${card.need} تنظیم شده` : `نیازمند ${card.need}`}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {resultBox("test-tts")}

        {/* صدای Edge — انتخاب بصری */}
        {provider === "edge" && (
          <div className="mt-4">
            <p className="mb-1.5 text-[10px] font-bold text-slate-500">صدای فارسی Edge</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {edgeVoiceCards.map((voice) => {
                const selected = currentEdgeVoice === voice.value;
                return (
                  <button key={voice.value} type="button" disabled={!masterKeyConfigured} onClick={() => quickSet("EDGE_TTS_VOICE", voice.value)} className={cn("flex items-center gap-3 rounded-2xl border p-3 text-start transition-all", selected ? "border-[#ffc501]/60 bg-[#ffc501]/10 ring-1 ring-[#ffc501]/40" : "border-white/10 bg-white/[0.04] hover:border-white/20", !masterKeyConfigured && "cursor-not-allowed opacity-70")}>
                    <span aria-hidden className={cn("grid size-11 place-items-center rounded-xl text-lg", voice.value.includes("Dilara") ? "bg-rose-400/10 text-rose-300" : "bg-sky-400/10 text-sky-300")}>
                      {voice.value.includes("Dilara") ? "♀" : "♂"}
                    </span>
                    <span>
                      <span className="block text-[11px] font-extrabold text-slate-100">{voice.label}</span>
                      <span className="block text-[9px] text-slate-500">{voice.role}</span>
                      <code dir="ltr" className="mt-0.5 block text-[8px] text-slate-600">{voice.value}</code>
                    </span>
                    {selected && <Check size={15} className="ms-auto text-[#ffc501]" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* جزئیات TTS و کلیدهایش */}
        <ul className="mt-3 divide-y divide-white/5 border-t border-white/5">{TTS_EDITOR_KEYS.map((key) => editRow(get(key)))}</ul>
      </Panel>

      {/* ───── گفتار به متن ───── */}
      <Panel>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-100">گفتار به متن (STT)</h2>
            <p className="mt-0.5 text-[10px] leading-5 text-slate-500">تشخیص اصلی داخل مرورگر خود کاربر انجام می‌شود (TinyASR با WASM؛ صدا از دستگاه بیرون نمی‌رود). این کارت سلامت <em>موتور پشتیبان سرور</em> (سایدکار TinyASR، مدل فارسی TelegramMessenger/TinyASR + Silero VAD) را می‌پرسد — وقتی مرورگر نتواند خودش تشخیص دهد. دکمهٔ «تست STT» را از همان سایدکار می‌پرسد؛ کلید لازم نیست.</p>
          </div>
          <button type="button" onClick={() => test("test-stt")} className="rounded-xl border border-white/10 px-3 py-2 text-[10px] font-bold text-slate-300 hover:bg-white/5">تست STT</button>
        </div>
        <div className="rounded-xl border border-white/5 bg-white/[0.03] px-4 py-3 text-[11px] leading-6 text-slate-400">
          اگر تست رد شد: سایدکار <code dir="ltr">tinyasr-httpd</code> باید روی همان ماشین Next.js بالا باشد و <code dir="ltr">TINYASR_URL</code> به آن اشاره کند (پیش‌فرض <code dir="ltr">http://127.0.0.1:8731</code>). نصب/تعمیر: <code dir="ltr">scripts/tinyasr-install.sh</code>.
        </div>
        {resultBox("test-stt")}
      </Panel>

      <p className="text-[10px] leading-6 text-slate-600">
        تغییرها در همین دیتابیس با AES-256-GCM ذخیره می‌شوند و از درخواست بعدی اعمال می‌شوند؛ کلیدها هرگز در پاسخ API یا لاگ ظاهر نمی‌شوند. «بازگشت به env» یعنی حذف مقدار پنل. کلید AI شما در این صفحه فقط برای تغییر نمایش داده می‌شود؛ مقدارش را حتی خود سرور هم ذخیره نمی‌کند — فقط رمز آن.
      </p>
    </div>
  );
}
