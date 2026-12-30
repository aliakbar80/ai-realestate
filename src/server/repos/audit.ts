/**
 * Append-only logs: who changed admin settings, and how each chat call ended.
 * No user text is stored — only sizes and outcomes (privacy by construction).
 */
import { randomUUID } from "node:crypto";
import { all, run } from "../db";

export async function logAdminAction(actor: string, action: string, detail: Record<string, unknown> = {}) {
  try {
    await run("INSERT INTO admin_audit (id, created_at, actor, action, detail) VALUES (?, ?, ?, ?, ?)", [
      `au_${randomUUID().slice(0, 12)}`,
      new Date().toISOString(),
      actor,
      action,
      JSON.stringify(detail),
    ]);
  } catch (error) {
    // Audit must never break the action it describes.
    console.error("[audit]", error instanceof Error ? error.message : error);
  }
}

export interface ChatLogRow {
  id: string;
  created_at: string;
  outcome: string;
  model: string | null;
  fell_back: number;
  chars_in: number;
  chars_out: number;
  duration_ms: number;
}

export async function logChatCall(input: {
  outcome: "ok" | "guardrail_block" | "error";
  model?: string | null;
  fellBack?: boolean;
  charsIn?: number;
  charsOut?: number;
  durationMs?: number;
}) {
  try {
    await run(
      "INSERT INTO chat_logs (id, created_at, outcome, model, fell_back, chars_in, chars_out, duration_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [
        `cl_${randomUUID().slice(0, 12)}`,
        new Date().toISOString(),
        input.outcome,
        input.model ?? null,
        input.fellBack ? 1 : 0,
        input.charsIn ?? 0,
        input.charsOut ?? 0,
        Math.max(0, Math.round(input.durationMs ?? 0)),
      ],
    );
  } catch (error) {
    console.error("[chat_logs]", error instanceof Error ? error.message : error);
  }
}

export async function listChatLogs(limit = 50): Promise<ChatLogRow[]> {
  return all<ChatLogRow>("SELECT * FROM chat_logs ORDER BY created_at DESC LIMIT ?", [Math.min(Math.max(limit, 1), 200)]);
}

export async function chatLogSummary() {
  const rows = await all<{ outcome: string; n: number }>("SELECT outcome, COUNT(*) AS n FROM chat_logs GROUP BY outcome", []);
  const [timed] = await all<{ avg_ms: number | null; n: number }>("SELECT AVG(duration_ms) AS avg_ms, COUNT(*) AS n FROM chat_logs WHERE outcome = 'ok'", []);
  const summary = { ok: 0, guardrail_block: 0, error: 0, avg_ms: null as number | null };
  for (const row of rows) {
    if (row.outcome === "ok") summary.ok = row.n;
    else if (row.outcome === "guardrail_block") summary.guardrail_block = row.n;
    else if (row.outcome === "error") summary.error = row.n;
  }
  summary.avg_ms = timed?.avg_ms ?? null;
  return summary;
}

export async function listAdminAudit(limit = 50) {
  return all<{ id: string; created_at: string; actor: string; action: string; detail: string }>(
    "SELECT * FROM admin_audit ORDER BY created_at DESC LIMIT ?",
    [Math.min(Math.max(limit, 1), 200)],
  );
}
