import { all, run } from "../db";
import { DEFAULT_ADMIN, type AdminPatch, type AdminSettings } from "../defaults";
import { logAdminAction } from "./audit";

/** Admin screens edit what the chat does for everyone; the value lives in the database. */
export async function getAdminSettings(): Promise<AdminSettings> {
  const rows = await all<{ key: string; value: string }>("SELECT key, value FROM admin_settings");
  const stored = Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value) as unknown]));
  return {
    chatbot: { ...DEFAULT_ADMIN.chatbot, ...(stored.chatbot as object | undefined) },
    limit: { ...DEFAULT_ADMIN.limit, ...(stored.limit as object | undefined) },
    promo: { ...DEFAULT_ADMIN.promo, ...(stored.promo as object | undefined) },
    guardrails: { ...DEFAULT_ADMIN.guardrails, ...(stored.guardrails as object | undefined) },
  };
}

export async function saveAdminSettings(patch: AdminPatch, actor = "demo/local") {
  const current = await getAdminSettings();
  const changed = Object.keys(patch).filter((key) => patch[key as keyof AdminPatch] !== undefined) as (keyof AdminSettings)[];
  // Snapshot the previous values of the changed keys so the audit trail doubles as a rollback reference.
  const before = Object.fromEntries(changed.map((key) => [key, current[key]]));
  const next: AdminSettings = {
    chatbot: { ...current.chatbot, ...patch.chatbot },
    limit: { ...current.limit, ...patch.limit },
    promo: { ...current.promo, ...patch.promo },
    guardrails: { ...current.guardrails, ...patch.guardrails },
  };
  for (const [key, value] of Object.entries(next)) {
    await run("INSERT INTO admin_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [key, JSON.stringify(value)]);
  }
  if (changed.length) await logAdminAction(actor, "admin.settings.update", { keys: changed, before });
  return next;
}
