"use client";

import { RefreshCw } from "lucide-react";
import { faNumber } from "@/lib/format";
import { Empty, Kpi, Panel, PanelTitle, Spinner, StatusPill } from "./ui";
import { useAdminLogs } from "./use-admin-data";

const when = (iso: string) => {
  try {
    return new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "medium" }).format(new Date(iso));
  } catch {
    return iso;
  }
};

const outcomeLabel = (outcome: string) =>
  outcome === "ok" ? { value: "موفق", tone: "ok" as const } : outcome === "guardrail_block" ? { value: "مسدود (گاردریل)", tone: "warn" as const } : { value: "خطا", tone: "bad" as const };

export function AdminLogs() {
  const { data, error, reload } = useAdminLogs();
  if (error) return <Panel><p className="text-xs text-rose-300">{error}</p></Panel>;
  if (!data) return <Spinner label="در حال خواندن گزارش…" />;
  const { logs, audit, summary } = data;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="فراخوانی موفق" value={faNumber(summary.ok)} accent="teal" />
        <Kpi label="مسدودشده با گاردریل" value={faNumber(summary.guardrail_block)} accent="rose" />
        <Kpi label="خطاها" value={faNumber(summary.error)} accent="rose" />
        <Kpi label="میانگین تأخیر موفق" value={summary.avg_ms == null ? "—" : `${faNumber(Math.round(summary.avg_ms))} ms`} accent="gold" />
      </div>

      <Panel>
        <PanelTitle title="آخرین فراخوانی‌های مدل" hint="فقط اندازهٔ ورودی/خروجی و نتیجه — متن کاربر هرگز ذخیره نمی‌شود" />
        {logs.length === 0 ? (
          <Empty>هنوز فراخوانی‌ای ثبت نشده. اولین پیام را از چت یا «جرّب مدل» بفرست.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[42rem] text-start text-xs">
              <thead className="text-slate-500">
                <tr>
                  {["زمان", "نتیجه", "مدل", "جایگزین", "ورودی", "خروجی", "تأخیر"].map((h) => (
                    <th key={h} className="border-b border-white/10 py-2 text-start font-bold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => {
                  const label = outcomeLabel(log.outcome);
                  return (
                    <tr key={log.id} className="border-b border-white/5 last:border-0">
                      <td className="py-2.5 text-slate-400">{when(log.created_at)}</td>
                      <td className="py-2.5"><StatusPill value={label.value} tone={label.tone} /></td>
                      <td className="py-2.5 text-slate-300" dir="ltr">{log.model ?? "—"}</td>
                      <td className="py-2.5 text-slate-400">{log.fell_back ? "بله" : "—"}</td>
                      <td className="py-2.5 tabular-nums text-slate-400">{faNumber(log.chars_in)}</td>
                      <td className="py-2.5 tabular-nums text-slate-400">{faNumber(log.chars_out)}</td>
                      <td className="py-2.5 tabular-nums text-slate-400">{faNumber(log.duration_ms)} ms</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <button onClick={reload} className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#ffd54a] hover:underline"><RefreshCw size={12} /> به‌روزرسانی</button>
      </Panel>

      <Panel>
        <PanelTitle title="ردیابی تغییرات پنل" hint="چه کسی کدام کلید تنظیمات را عوض کرد — بدون مقدارهای ذخیره‌شده" />
        {audit.length === 0 ? (
          <Empty>تغییری در تنظیمات ثبت نشده است.</Empty>
        ) : (
          <ul className="divide-y divide-white/5">
            {audit.map((row) => {
              let keys: string[] = [];
              try {
                keys = (JSON.parse(row.detail) as { keys?: string[] }).keys ?? [];
              } catch {
                /* detail not JSON; show nothing extra */
              }
              return (
                <li key={row.id} className="flex flex-wrap items-center gap-2 py-2.5 text-xs">
                  <span className="tabular-nums text-slate-500">{when(row.created_at)}</span>
                  <span className="font-bold text-slate-200">{row.action}</span>
                  <code className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-400" dir="ltr">{row.actor}</code>
                  {keys.length > 0 && <span className="text-[10px] text-slate-500">کلیدها: {keys.join("، ")}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
