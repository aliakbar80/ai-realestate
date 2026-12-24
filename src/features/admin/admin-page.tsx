"use client";

import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/states";
import { useHydrated } from "@/hooks/use-hydrated";
import { useUiStore } from "@/stores/ui-store";
import { SECTIONS, type Section } from "./sections";
import { ChatbotForm, ChatLimitForm, CoursePromoForm } from "./settings-forms";

const FORMS: Record<string, () => React.ReactNode> = {
  chatbot: ChatbotForm,
  "chat-limit": ChatLimitForm,
  "course-promo": CoursePromoForm,
};

function Records({ rows }: { rows: NonNullable<Section["rows"]> }) {
  return (
    <Card className="space-y-2">
      <h2 className="text-sm font-extrabold">موارد قابل بررسی</h2>
      <table className="w-full table-fixed text-start text-xs">
        <thead className="text-muted">
          <tr>
            {["عنوان", "جزئیات", "وضعیت"].map((h) => (
              <th key={h} scope="col" className="py-2 text-start font-bold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([title, detail, status]) => (
            <tr key={title} className="border-t border-line align-top">
              <td className="py-3 pe-2 font-bold break-words">{title}</td>
              <td className="py-3 pe-2 text-muted break-words">{detail}</td>
              <td className="py-3 font-bold break-words text-primary-text">{status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export function AdminPage({ slug }: { slug: string }) {
  const hydrated = useHydrated();
  const section = SECTIONS.find((s) => s.slug === slug);
  if (!section) return null;
  const Form = FORMS[slug];
  const { action } = section;

  return (
    <>
      <p className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-surface px-[15px] py-[9px] text-[13px] text-muted">
        <span>خانهٔ عملیات / {section.nav}</span>
        <span className="rounded-xl bg-primary-soft px-[9px] py-1 text-[11px] font-bold text-primary-text">محیط نمونه</span>
      </p>
      <header className="space-y-[3px]">
        <p className="text-[11px] font-bold text-primary-text">{section.eyebrow}</p>
        <h1 className="text-[29px] leading-[43px] font-extrabold">{section.title}</h1>
        <p className="text-[13px] text-muted">{section.description}</p>
      </header>

      {section.stats && (
        <ul className="grid gap-3 sm:grid-cols-3">
          {section.stats.map(([value, label]) => (
            <li key={label}>
              <Card className="h-full">
                <p className="text-xs font-bold text-muted">{label}</p>
                <p className="text-2xl font-extrabold">{value}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {section.rows && <Records rows={section.rows} />}
      {Form && (hydrated ? <Form /> : <Skeleton />)}

      <p className="text-xs leading-6 text-muted">
        نمای نمونه / بدون تغییر در دادهٔ واقعی. این بخش ورود و کنترل دسترسی ندارد و تنظیمات فقط در همین مرورگر ذخیره می‌شود.
      </p>
      {action &&
        (action.href ? (
          <ButtonLink href={action.href}>{action.label}</ButtonLink>
        ) : (
          <Button disabled={!hydrated} onClick={() => useUiStore.getState().showToast("در نسخهٔ نمایشی اجرا نمی‌شود.")}>
            {action.label}
          </Button>
        ))}
    </>
  );
}
