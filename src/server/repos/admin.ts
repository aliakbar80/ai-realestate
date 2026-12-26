import { getDb } from "../db";
import { DEFAULT_ADMIN, type AdminPatch, type AdminSettings } from "../defaults";

/** Admin screens edit what the chat does for everyone; the value lives in the database. */
export function getAdminSettings(): AdminSettings {
  const rows = getDb().prepare("SELECT key, value FROM admin_settings").all() as { key: string; value: string }[];
  const stored = Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value) as unknown]));
  return {
    chatbot: { ...DEFAULT_ADMIN.chatbot, ...(stored.chatbot as object | undefined) },
    limit: { ...DEFAULT_ADMIN.limit, ...(stored.limit as object | undefined) },
    promo: { ...DEFAULT_ADMIN.promo, ...(stored.promo as object | undefined) },
  };
}

export function saveAdminSettings(patch: AdminPatch) {
  const current = getAdminSettings();
  const next: AdminSettings = {
    chatbot: { ...current.chatbot, ...patch.chatbot },
    limit: { ...current.limit, ...patch.limit },
    promo: { ...current.promo, ...patch.promo },
  };
  const statement = getDb().prepare(
    "INSERT INTO admin_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  );
  for (const [key, value] of Object.entries(next)) statement.run(key, JSON.stringify(value));
  return next;
}
