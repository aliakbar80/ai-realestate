"use client";

import Link from "next/link";
import { findSection } from "./sections";
import { AdminDashboard } from "./admin-dashboard";
import { AdminDataSection, AdminReports } from "./admin-sections";
import { ChatbotForm, ChatLimitForm, CoursePromoForm, GuardrailsForm } from "./settings-forms";
import { KnowledgeManager } from "./knowledge-manager";
import { AdminPlayground } from "./admin-playground";
import { AdminLogs } from "./admin-logs";
import { EnvManager } from "./env-manager";
import { ModelManager } from "./model-manager";
import { Panel, PanelTitle } from "./ui";

const FORMS: Record<string, () => React.ReactNode> = {
  chatbot: ChatbotForm,
  "chat-limit": ChatLimitForm,
  guardrails: GuardrailsForm,
  "course-promo": CoursePromoForm,
  knowledge: KnowledgeManager,
  playground: AdminPlayground,
  "ai-logs": AdminLogs,
  env: EnvManager,
  models: ModelManager,
};

export function AdminPage({ slug }: { slug: string }) {
  const section = findSection(slug);
  if (!section) {
    return (
      <Panel>
        <PanelTitle title="بخش ناشناخته" hint="این نشانی در ناوبری پنل نیست." />
        <Link href="/admin" className="text-xs font-bold text-[#ffd54a] hover:underline">بازگشت به داشبورد</Link>
      </Panel>
    );
  }

  const Icon = section.icon;
  const body =
    slug === "dashboard" ? (
      <AdminDashboard />
    ) : slug === "reports" ? (
      <AdminReports />
    ) : slug === "users" || slug === "orders" || slug === "tickets" || slug === "consults" ? (
      <AdminDataSection kind={slug} />
    ) : FORMS[slug] ? (
      (() => {
        const Form = FORMS[slug];
        return (
          <Panel>
            <Form />
          </Panel>
        );
      })()
    ) : (
      <Panel>
        <PanelTitle title="این بخش هنوز پیاده‌سازی نشده" />
      </Panel>
    );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl border border-[#ffc501]/25 bg-gradient-to-br from-[#ffc501]/15 to-transparent text-[#ffd54a]">
            <Icon size={20} strokeWidth={1.6} />
          </span>
          <span>
            <p className="text-[10px] font-bold tracking-[0.16em] text-[#ffd54a]">{section.group.toUpperCase()} · ADMIN</p>
            <h1 className="mt-0.5 text-xl font-black text-white">{section.title}</h1>
            <p className="mt-0.5 max-w-2xl text-[11px] leading-6 text-slate-500">{section.description}</p>
          </span>
        </div>
      </header>
      {body}
    </div>
  );
}
