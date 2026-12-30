"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdminStats } from "@/server/repos/admin-stats";

export interface AdminStatsPayload {
  stats: AdminStats;
  lists: {
    users: { id: string; name: string; kind: string; created_at: string }[];
    tickets: { user_id: string; id: string; category: string; message: string; created_at: string }[];
    consults: { user_id: string; id: string; topic: string; summary: string; created_at: string; status: string }[];
    orders: { user_id: string; id: string; title: string; amount: number; status: string; created_at: string }[];
  };
  db:
    | { engine: string; fallback: string | null; path: string | null; memory: boolean }
    | { engine: "unavailable"; error: string };
  ai: { model: string; fallbackModel: string; baseURLHost: string; keyConfigured: boolean };
  plans: { plan: string; accounts: number; sent: number }[];
}

async function fetchStats(): Promise<AdminStatsPayload> {
  const res = await fetch("/api/admin/stats", { cache: "no-store" });
  if (res.status === 401) throw new Error("دسترسی مدیر لازم است (ADMIN_TOKEN یا شناسهٔ ADMIN_USER_IDS).");
  if (!res.ok) throw new Error(`خطای سرور (${res.status})`);
  return (await res.json()) as AdminStatsPayload;
}

/** One fetch for the whole admin surface; every number shown comes from this. */
export function useAdminStats() {
  const [data, setData] = useState<AdminStatsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    let alive = true;
    fetchStats()
      .then((payload) => {
        if (!alive) return;
        setData(payload);
        setError(null);
      })
      .catch((err: unknown) => {
        if (alive) setError(err instanceof Error ? err.message : "خطای ناشناخته");
      });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => load(), [load]);
  return { data, error, reload: load };
}

export async function putAdminSettings<T extends object>(patch: T): Promise<{ ok: true; body: unknown } | { ok: false; message: string }> {
  try {
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) return { ok: false, message: body?.error ?? `خطای سرور (${res.status})` };
    return { ok: true, body };
  } catch {
    return { ok: false, message: "اتصال شبکه برقرار نشد؛ تغییرات ذخیره نشد." };
  }
}


export interface AdminLogsPayload {
  logs: { id: string; created_at: string; outcome: string; model: string | null; fell_back: number; chars_in: number; chars_out: number; duration_ms: number }[];
  audit: { id: string; created_at: string; actor: string; action: string; detail: string }[];
  summary: { ok: number; guardrail_block: number; error: number; avg_ms: number | null };
}

/** Chat-call outcomes + the admin audit trail; no user text is ever returned. */
export function useAdminLogs() {
  const [data, setData] = useState<AdminLogsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    let alive = true;
    fetch("/api/admin/logs", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) throw new Error("دسترسی مدیر لازم است.");
        if (!res.ok) throw new Error(`خطای سرور (${res.status})`);
        return (await res.json()) as AdminLogsPayload;
      })
      .then((payload) => {
        if (!alive) return;
        setData(payload);
        setError(null);
      })
      .catch((err: unknown) => {
        if (alive) setError(err instanceof Error ? err.message : "خطای ناشناخته");
      });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => load(), [load]);
  return { data, error, reload: load };
}
