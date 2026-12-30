"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BookOpenText, Plus, Trash2 } from "lucide-react";
import { useUiStore } from "@/stores/ui-store";
import { AdminButton, AdminInput, AdminLabel, AdminTextarea, Empty, Panel, PanelTitle, Spinner, StatusPill } from "./ui";

interface KnowledgeDoc {
  id: string;
  title: string;
  content: string;
  tags: string[];
  status: "published" | "draft" | "disabled";
  created_at: string;
  updated_at: string;
}

export function KnowledgeManager() {
  const [docs, setDocs] = useState<KnowledgeDoc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState("");
  const toast = (message: string) => useUiStore.getState().showToast(message);

  const load = useCallback(() => {
    let alive = true;
    fetch("/api/admin/knowledge", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) throw new Error("دسترسی مدیر لازم است.");
        if (!res.ok) throw new Error(`خطای سرور (${res.status})`);
        return (await res.json()) as KnowledgeDoc[];
      })
      .then((list) => {
        if (!alive) return;
        setDocs(list);
        setError(null);
      })
      .catch((err: unknown) => {
        if (alive) setError(err instanceof Error ? err.message : "بارگذاری دانش‌نامه ناموفق بود");
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => load(), [load]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (title.trim().length < 2 || content.trim().length < 10) return toast("عنوان و متن را کامل‌تر بنویس (حداقل ۱۰ نویسه).");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/knowledge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: title.trim(), content: content.trim(), tags: tags.split(/[،,]/).map((t) => t.trim()).filter(Boolean) }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) return toast(body?.error ?? "ذخیره نشد");
      setTitle("");
      setContent("");
      setTags("");
      toast("سند اضافه شد.");
      load();
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (id: string, status: KnowledgeDoc["status"]) => {
    const res = await fetch("/api/admin/knowledge", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (!res.ok) return toast("تغییر وضعیت ناموفق بود");
    load();
  };

  const remove = async (id: string) => {
    const res = await fetch("/api/admin/knowledge", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!res.ok) return toast("حذف ناموفق بود");
    toast("سند حذف شد.");
    await load();
  };

  return (
    <div className="grid gap-5 xl:grid-cols-5">
      <Panel className="xl:col-span-2">
        <PanelTitle title="افزودن سند دانش" hint="متن ساده یا ساختار FAQ؛ چیزی که مدل می‌تواند به‌عنوان مرجع بخواند" />
        <form noValidate onSubmit={submit} className="space-y-4">
          <label className="block">
            <AdminLabel>عنوان</AdminLabel>
            <AdminInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: FAQ — تحویل و هزینه‌های معامله" />
          </label>
          <label className="block">
            <AdminLabel>متن سند</AdminLabel>
            <AdminTextarea className="min-h-40" value={content} onChange={(e) => setContent(e.target.value)} placeholder="هر خط یک پرسش/پاسخ یا یک حقیقت کوتاه…" />
          </label>
          <label className="block">
            <AdminLabel>برچسب‌ها (با ویرگول جدا کن)</AdminLabel>
            <AdminInput value={tags} onChange={(e) => setTags(e.target.value)} placeholder="هزینه، وام، شمال تهران" />
          </label>
          <AdminButton type="submit" disabled={busy} className="w-full">
            <Plus size={15} /> {busy ? "در حال ذخیره…" : "افزودن به دانش‌نامه"}
          </AdminButton>
        </form>
        <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-[10px] leading-5 text-amber-200/80">
          بازیابی این اسناد «کلیدواژه‌ای» است، نه embeddingهای برداری — هیچ ادعای درک معنایی وجود ندارد. RAG به‌معنای «آموزش مدل» نیست؛ این اسناد به پرامپت مرجع اضافه می‌شوند.
        </div>
      </Panel>

      <Panel className="xl:col-span-3">
        <PanelTitle title="اسناد دانش‌نامه" hint="فقط اسناد «منتشرشده» در پاسخ‌ها استفاده می‌شوند" />
        {error ? (
          <Empty>{error}</Empty>
        ) : !docs ? (
          <Spinner />
        ) : docs.length === 0 ? (
          <Empty>هنوز سندی اضافه نشده. اولین سند را از فرم کنار اضافه کن.</Empty>
        ) : (
          <ul className="max-h-[70vh] space-y-3 overflow-y-auto pe-1">
            {docs.map((doc) => (
              <li key={doc.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className="flex min-w-0 items-start gap-2">
                    <BookOpenText size={15} className="mt-0.5 shrink-0 text-[#ffd54a]" />
                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold text-slate-100">{doc.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-[10px] leading-5 text-slate-500">{doc.content}</span>
                    </span>
                  </span>
                  <StatusPill value={doc.status === "published" ? "منتشر" : doc.status === "draft" ? "پیش‌نویس" : "غیرفعال"} tone={doc.status === "published" ? "ok" : doc.status === "draft" ? "warn" : "neutral"} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {doc.tags.length > 0 && doc.tags.map((tag) => <span key={tag} className="rounded-md bg-white/5 px-1.5 py-0.5 text-[9px] text-slate-400">{tag}</span>)}
                  <span className="ms-auto flex items-center gap-1.5">
                    {doc.status !== "published" && (
                      <button onClick={() => setStatus(doc.id, "published")} className="rounded-lg border border-emerald-400/30 px-2 py-1 text-[10px] font-bold text-emerald-300 hover:bg-emerald-400/10">انتشار</button>
                    )}
                    {doc.status === "published" && (
                      <button onClick={() => setStatus(doc.id, "disabled")} className="rounded-lg border border-white/10 px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-white/5">غیرفعال</button>
                    )}
                    <button onClick={() => setStatus(doc.id, "draft")} className="rounded-lg border border-white/10 px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-white/5">پیش‌نویس</button>
                    <button onClick={() => remove(doc.id)} aria-label="حذف سند" className="rounded-lg border border-rose-400/30 p-1.5 text-rose-300 hover:bg-rose-400/10">
                      <Trash2 size={13} />
                    </button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
