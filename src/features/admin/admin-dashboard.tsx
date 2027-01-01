"use client";

import { CircleDollarSign, CreditCard, Database, PhoneCall, ShoppingBag, Users, Waypoints } from "lucide-react";
import { faNumber } from "@/lib/format";
import { Empty, Kpi, Panel, PanelTitle, Spinner, StatusPill } from "./ui";
import { useAdminStats } from "./use-admin-data";

const when = (iso: string) => {
  try {
    return new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
  } catch {
    return iso;
  }
};

export function AdminDashboard() {
  const { data, error, reload } = useAdminStats();

  if (error) {
    return (
      <Panel>
        <PanelTitle title="داشبورد در دسترس نیست" />
        <p className="text-xs text-rose-300">{error}</p>
        <button onClick={reload} className="mt-3 rounded-xl border border-white/10 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-white/5">
          تلاش دوباره
        </button>
      </Panel>
    );
  }
  if (!data) return <Spinner label="در حال خواندن آمار زنده…" />;

  const { stats, lists, db } = data;
  const dbOk = db.engine !== "unavailable";
  const memory = dbOk && "memory" in db ? db.memory : false;
  const fallback = dbOk && "fallback" in db ? db.fallback : null;
  const engineLabel = dbOk ? (db.engine === "postgres" ? "PostgreSQL" : memory ? "SQLite (حافظه — فقط نمایشی)" : "SQLite") : "نامعلوم";

  return (
    <div className="space-y-5">
      {/* Hero strip */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-l from-[#1b2e66] via-[#141d3a] to-[#0b1220] p-5">
        <div aria-hidden className="pointer-events-none absolute -top-24 -left-24 size-72 rounded-full bg-[#ffc501]/10 blur-3xl" />
        <p className="text-[10px] font-bold tracking-[0.18em] text-[#ffd54a]">LIVE · پایگاه داده</p>
        <h2 className="mt-1 text-xl font-black text-white">داشبورد مدیریت vahidi ai</h2>
        <p className="mt-1 max-w-xl text-[11px] leading-6 text-slate-400">
          همهٔ اعداد این صفحه مستقیماً از پایگاه داده خوانده می‌شود. اگر بخشی خالی است، یعنی آن رویداد هنوز رخ نداده — چیزی جایگزین نمی‌شود.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
          <StatusPill value={dbOk ? `موتور: ${engineLabel}` : "پایگاه داده در دسترس نیست"} tone={dbOk ? (memory ? "warn" : "ok") : "bad"} />
          {fallback && <StatusPill value={`جایگزین‌شده از: ${fallback}`} tone="warn" />}
        </div>
      </div>

      {/* AI route */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[10px] text-slate-400">
        <Waypoints size={13} className="text-[#ffd54a]" />
        <span className="font-bold text-slate-300">مسیر هوش مصنوعی (از محیط اجرا):</span>
        <span dir="ltr">مدل: {data.ai.model} ← در صورت امتناع: {data.ai.fallbackModel}</span>
        <span dir="ltr">هاست: {data.ai.baseURLHost}</span>
        <StatusPill value={data.ai.keyConfigured ? "کلید تنظیم شده" : "کلید تنظیم نشده — چت پاسخی نمی‌دهد"} tone={data.ai.keyConfigured ? "ok" : "bad"} />
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Kpi label="کاربران" value={faNumber(stats.users)} sub={`+${faNumber(stats.newUsersToday)} امروز`} accent="blue" />
        <Kpi label="گفتگوها" value={faNumber(stats.conversations)} sub={`+${faNumber(stats.newConversationsToday)} امروز`} accent="blue" />
        <Kpi label="پیام‌های ذخیره‌شده" value={faNumber(stats.messages)} sub={`${faNumber(stats.sentMessages)} پیام مصرف‌شده`} accent="gold" />
        <Kpi label="سفارش‌ها" value={faNumber(stats.orders)} sub="سبد دوره‌ها" accent="teal" />
        <Kpi label="مشاوره‌های در انتظار" value={faNumber(stats.pendingConsults)} sub={`از ${faNumber(stats.consults)} کل`} accent={stats.pendingConsults ? "rose" : "teal"} />
        <Kpi label="اسناد دانش‌نامه" value={faNumber(stats.knowledgeDocs)} sub="مرجع RAG (کلیدواژه‌ای)" accent="gold" />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {/* Recent users */}
        <Panel>
          <PanelTitle title="آخرین کاربران" hint="۸ ثبت‌نام اخیر؛ نوع حساب و زمان ساخت" />
          {lists.users.length === 0 ? (
            <Empty>هنوز کاربری ثبت نشده است.</Empty>
          ) : (
            <ul className="divide-y divide-white/5">
              {lists.users.map((user) => (
                <li key={user.id} className="flex items-center gap-3 py-2.5">
                  <span aria-hidden className="grid size-9 place-items-center rounded-xl bg-white/5 text-slate-300"><Users size={15} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-bold text-slate-100">{user.name}</span>
                    <span className="block text-[10px] text-slate-500" dir="ltr">{user.id.slice(0, 8)}…</span>
                  </span>
                  <StatusPill value={user.kind === "guest" ? "مهمان" : "عضو"} tone={user.kind === "guest" ? "warn" : "ok"} />
                  <span className="text-[10px] text-slate-500">{when(user.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Recent orders */}
        <Panel>
          <PanelTitle title="آخرین سفارش‌ها" hint="مبلغ و وضعیت پرداخت همان‌چیزی است که در orders ثبت شده" />
          {lists.orders.length === 0 ? (
            <Empty>هنوز سفارشی ثبت نشده است.</Empty>
          ) : (
            <ul className="divide-y divide-white/5">
              {lists.orders.map((order) => (
                <li key={`${order.user_id}-${order.id}`} className="flex items-center gap-3 py-2.5">
                  <span aria-hidden className="grid size-9 place-items-center rounded-xl bg-white/5 text-slate-300"><ShoppingBag size={15} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-bold text-slate-100">{order.title}</span>
                    <span className="block text-[10px] text-slate-500"><CircleDollarSign size={10} className="inline" /> {faNumber(order.amount)} تومان</span>
                  </span>
                  <StatusPill value={order.status} tone={order.status === "paid" ? "ok" : "warn"} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Recent consults */}
        <Panel>
          <PanelTitle title="آخرین درخواست‌های مشاوره" hint="برای هماهنگی کارشناس با مشتری" />
          {lists.consults.length === 0 ? (
            <Empty>درخواست مشاوره‌ای ثبت نشده است.</Empty>
          ) : (
            <ul className="divide-y divide-white/5">
              {lists.consults.map((consult) => (
                <li key={`${consult.user_id}-${consult.id}`} className="flex items-center gap-3 py-2.5">
                  <span aria-hidden className="grid size-9 place-items-center rounded-xl bg-white/5 text-slate-300"><PhoneCall size={15} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-bold text-slate-100">{consult.topic}</span>
                    <span className="block truncate text-[10px] text-slate-500">{consult.summary}</span>
                  </span>
                  <StatusPill value={consult.status === "pending" ? "در انتظار" : consult.status} tone={consult.status === "pending" ? "warn" : "ok"} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Recent tickets */}
        <Panel>
          <PanelTitle title="آخرین تیکت‌ها" hint="برای پیگیری پشتیبانی" />
          {lists.tickets.length === 0 ? (
            <Empty>تیکتی ثبت نشده است.</Empty>
          ) : (
            <ul className="divide-y divide-white/5">
              {lists.tickets.map((ticket) => (
                <li key={`${ticket.user_id}-${ticket.id}`} className="flex items-center gap-3 py-2.5">
                  <span aria-hidden className="grid size-9 place-items-center rounded-xl bg-white/5 text-slate-300"><CreditCard size={15} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[10px] font-bold text-slate-500">{ticket.category}</span>
                    <span className="block truncate text-xs text-slate-200">{ticket.message}</span>
                  </span>
                  <span className="text-[10px] text-slate-500">{when(ticket.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <p className="flex flex-wrap items-center gap-2 text-[10px] text-slate-600">
        <Database size={11} /> منبع: جدول‌های users، conversations، messages، orders، consults، tickets، reports، usage، knowledge_docs — بدون هیچ دادهٔ نمونه.
      </p>
    </div>
  );
}
