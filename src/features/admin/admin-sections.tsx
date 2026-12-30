"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { faNumber } from "@/lib/format";
import { Panel, PanelTitle, Kpi, Spinner, Empty, StatusPill } from "./ui";
import { useAdminStats } from "./use-admin-data";
import type { AdminStatsPayload } from "./use-admin-data";

/** Read-only operational lists, backed by the same /api/admin/stats payload. */
export function AdminDataSection({ kind }: { kind: "users" | "orders" | "tickets" | "consults" }) {
  const { data, error, reload } = useAdminStats();
  if (error)
    return (
      <Panel>
        <p className="text-xs text-rose-300">{error}</p>
        <button onClick={reload} className="mt-2 rounded-lg border border-white/10 px-3 py-1.5 text-[11px] font-bold text-slate-200">تلاش دوباره</button>
      </Panel>
    );
  if (!data) return <Spinner label="در حال خواندن…" />;
  if (kind === "users") return <UsersList users={data.lists.users} />;
  if (kind === "orders") return <OrdersList orders={data.lists.orders} />;
  if (kind === "tickets") return <TicketsList tickets={data.lists.tickets} />;
  return <ConsultsList consults={data.lists.consults} />;
}

const when = (iso: string) => {
  try {
    return new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
  } catch {
    return iso;
  }
};

function UsersList({ users }: { users: AdminStatsPayload["lists"]["users"] }) {
  return (
    <Panel>
      <PanelTitle title="آخرین کاربران" hint="۸ ثبت‌نام اخیر — منبع: جدول users" />
      {users.length === 0 ? (
        <Empty>کاربری ثبت نشده است.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-start text-xs">
            <thead className="text-slate-500">
              <tr>
                {["نام", "شناسه", "نوع حساب", "ثبت‌نام"].map((h) => (
                  <th key={h} className="border-b border-white/10 py-2 text-start font-bold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-white/5 last:border-0">
                  <td className="py-3 font-bold text-slate-100">{u.name}</td>
                  <td className="py-3 text-slate-500" dir="ltr">{u.id.slice(0, 12)}…</td>
                  <td className="py-3"><StatusPill value={u.kind === "guest" ? "مهمان" : "عضو"} tone={u.kind === "guest" ? "warn" : "ok"} /></td>
                  <td className="py-3 text-slate-400">{when(u.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function OrdersList({ orders }: { orders: AdminStatsPayload["lists"]["orders"] }) {
  return (
    <Panel>
      <PanelTitle title="آخرین سفارش‌ها" hint="مبلغ و وضعیت همان چیزی است که در جدول orders ثبت شده" />
      {orders.length === 0 ? (
        <Empty>سفارشی ثبت نشده است.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-start text-xs">
            <thead className="text-slate-500">
              <tr>
                {["دوره", "مبلغ (تومان)", "وضعیت", "تاریخ"].map((h) => (
                  <th key={h} className="border-b border-white/10 py-2 text-start font-bold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={`${o.user_id}-${o.id}`} className="border-b border-white/5 last:border-0">
                  <td className="py-3 font-bold text-slate-100">{o.title}</td>
                  <td className="py-3 tabular-nums text-slate-300">{faNumber(o.amount)}</td>
                  <td className="py-3"><StatusPill value={o.status} tone={o.status === "paid" ? "ok" : "warn"} /></td>
                  <td className="py-3 text-slate-400">{when(o.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function TicketsList({ tickets }: { tickets: AdminStatsPayload["lists"]["tickets"] }) {
  return (
    <Panel>
      <PanelTitle title="آخرین تیکت‌های پشتیبانی" hint="۸ مورد اخیر — منبع: جدول tickets" />
      {tickets.length === 0 ? (
        <Empty>تیکتی ثبت نشده است.</Empty>
      ) : (
        <ul className="divide-y divide-white/5">
          {tickets.map((t) => (
            <li key={`${t.user_id}-${t.id}`} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusPill value={t.category} tone="neutral" />
                <span className="text-[10px] text-slate-500">{when(t.created_at)}</span>
              </div>
              <p className="mt-1.5 text-xs leading-6 text-slate-200">{t.message}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ConsultsList({ consults }: { consults: AdminStatsPayload["lists"]["consults"] }) {
  return (
    <Panel>
      <PanelTitle title="آخرین درخواست‌های مشاوره" hint="وضعیت واقعاً در جدول consults ثبت‌شده" />
      {consults.length === 0 ? (
        <Empty>درخواستی ثبت نشده است.</Empty>
      ) : (
        <ul className="divide-y divide-white/5">
          {consults.map((c) => (
            <li key={`${c.user_id}-${c.id}`} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-100">{c.topic}</span>
                <StatusPill value={c.status === "pending" ? "در انتظار" : c.status} tone={c.status === "pending" ? "warn" : "ok"} />
              </div>
              <p className="mt-1 text-[11px] leading-6 text-slate-400">{c.summary}</p>
              <p className="mt-1 text-[10px] text-slate-600">{when(c.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function AdminReports() {
  const { data, error } = useAdminStats();
  if (error) return <Panel><p className="text-xs text-rose-300">{error}</p></Panel>;
  if (!data) return <Spinner label="در حال محاسبهٔ گزارش…" />;
  const { stats, plans } = data;
  const activation = stats.users ? Math.round((stats.conversations / stats.users) * 10) / 10 : 0;
  return (
    <div className="space-y-5">
      <Panel>
        <PanelTitle title="شاخص‌های تجمیعی" hint="همه از COUNT/SUM روی جدول‌های واقعی؛ بدون برآورد و نمونه" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Kpi label="کاربران کل" value={faNumber(stats.users)} accent="blue" />
          <Kpi label="گفتگو به ازای هر کاربر" value={faNumber(activation)} sub="میانگین — شاخص درگیری" accent="gold" />
          <Kpi label="گزارش‌های ذخیره‌شده" value={faNumber(stats.savedReports)} accent="teal" />
          <Kpi label="پیام‌های مصرف‌شده" value={faNumber(stats.sentMessages)} sub="SUM از جدول usage" accent="gold" />
        </div>
      </Panel>
      <Panel>
        <PanelTitle title="توزیع پلن‌ها" hint="GROUP BY plan روی جدول usage — حساب‌ها و پیام‌های مصرف‌شده" />
        {plans.length === 0 ? (
          <Empty>حسابی ثبت نشده است.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[28rem] text-start text-xs">
              <thead className="text-slate-500">
                <tr>
                  {["پلن", "حساب‌ها", "پیام‌های مصرف‌شده"].map((h) => (
                    <th key={h} className="border-b border-white/10 py-2 text-start font-bold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {plans.map((row) => (
                  <tr key={row.plan} className="border-b border-white/5 last:border-0">
                    <td className="py-2.5 font-bold text-slate-200" dir="ltr">{row.plan}</td>
                    <td className="py-2.5 tabular-nums text-slate-300">{faNumber(row.accounts)}</td>
                    <td className="py-2.5 tabular-nums text-slate-300">{faNumber(row.sent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel>
        <PanelTitle title="نکتهٔ صادقانه دربارهٔ عمق گزارش" />
        <p className="text-[11px] leading-6 text-slate-400">
          این گزارش عمداً محدود به داده‌هایی است که واقعاً ثبت می‌شوند. نمودار روند زمانی، قیف و نرخ بازگشت به‌دلیل نبود رویدادنگاری (event log) در این نسخه نمایش داده نمی‌شود و هیچ عدد ساختگی جای آن‌ها نمی‌نشیند.
        </p>
        <Link href="/admin/knowledge" className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#ffd54a] hover:underline">
          به دانش‌نامه برو <ArrowLeft size={12} />
        </Link>
      </Panel>
    </div>
  );
}
