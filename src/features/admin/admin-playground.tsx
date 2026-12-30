"use client";

import { useEffect, useRef, useState } from "react";
import { SendHorizontal, Square } from "lucide-react";
import { AdminButton, AdminTextarea, Panel, PanelTitle, StatusPill } from "./ui";

/**
 * Playground against the REAL chat backend (/api/chat): same guardrails,
 * same admin settings, same model route. Nothing is persisted — this page
 * never calls the conversations API.
 */
export function AdminPlayground() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [status, setStatus] = useState<"idle" | "running" | "error">("idle");
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const send = async () => {
    const text = input.trim();
    if (!text || status === "running") return;
    setOutput("");
    setStatus("running");
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, history: [], profile: null }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const event = JSON.parse(line) as { type: string; text?: string; reason?: string };
            if (event.type === "delta" && event.text) setOutput((prev) => prev + event.text);
            if (event.type === "error") setStatus("error");
          } catch {
            /* partial line; wait for more */
          }
        }
      }
      setStatus((current) => (current === "running" ? "idle" : current));
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setStatus("idle");
        return;
      }
      setOutput((prev) => prev || "پاسخی دریافت نشد؛ تنظیمات /api/chat و کلید مدل را بررسی کن.");
      setStatus("error");
    }
  };

  return (
    <Panel>
      <PanelTitle title="سؤال بپرس؛ مدل واقعی جواب می‌دهد" hint="همان مسیر کاربران: گاردریل‌ها، تنظیمات مدیر و کلید سمت سرور — هیچ چیز در حساب ذخیره نمی‌شود" />
      <div className="space-y-3">
        <AdminTextarea value={input} onChange={(e) => setInput(e.target.value)} placeholder="مثلاً: هزینه‌های معاملهٔ ملک چقدر است؟" rows={3} aria-label="سؤال از مدل" />
        <div className="flex flex-wrap items-center gap-2">
          {status === "running" ? (
            <AdminButton type="button" onClick={() => abortRef.current?.abort()} className="from-rose-400 to-rose-500 text-rose-950">
              <Square size={14} /> توقف
            </AdminButton>
          ) : (
            <AdminButton type="button" onClick={send}>
              <SendHorizontal size={14} /> ارسال به مدل
            </AdminButton>
          )}
          {status === "error" && <StatusPill value="خطا در پاسخ" tone="bad" />}
          {status === "running" && <StatusPill value="در حال تولید…" tone="warn" />}
        </div>
        {output && (
          <div className="rounded-xl border border-white/10 bg-black/30 p-4 text-xs leading-7 whitespace-pre-wrap text-slate-100" dir="auto">
            {output}
          </div>
        )}
      </div>
    </Panel>
  );
}
