/**
 * Environment configuration that the admin panel can change at runtime.
 *
 * Security model, deliberately narrow:
 *  - Only the allowlisted keys below may be stored/edited here. Infrastructure
 *    secrets that decide WHERE data lives (DATABASE_*) and who may administer
 *    (ADMIN_TOKEN, ADMIN_USER_IDS, CONFIG_MASTER_KEY itself) are excluded.
 *  - Values are encrypted at rest with AES-256-GCM. The master key lives ONLY
 *    in `CONFIG_MASTER_KEY` (64 hex or 32-byte base64); without it the panel
 *    cannot read or write overrides and the API says so honestly.
 *  - Secret values are write-only over the wire: the list endpoint returns
 *    non-secret values and a boolean for secrets, never the secret itself.
 *  - Every set/delete is written to the admin audit log (key name only).
 *  - Effective value = panel override (if decryptable) ?? process.env (empty
 *    counts as unset). Nothing is cached across requests, so an edit applies
 *    on the next call without a restart.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { HttpError } from "./http";
import { all, run } from "./db";
import { logAdminAction } from "./repos/audit";

export type EnvKeyType = "secret" | "string" | "url" | "model" | "enum" | "int";

export interface EnvKeyDef {
  key: string;
  label: string;
  description: string;
  secret: boolean;
  group: string;
  type: EnvKeyType;
  options?: string[];
  min?: number;
  max?: number;
  placeholder?: string;
}

export const ENV_KEYS: EnvKeyDef[] = [
  // --- هوش مصنوعی ---
  { key: "AI_API_KEY", label: "کلید سرویس هوش مصنوعی", description: "کلید گپ‌جی‌پی‌تی یا هر endpoint سازگار با OpenAI؛ بدون آن چت و صدای خواندهٔ سرور کار نمی‌کنند.", secret: true, group: "هوش مصنوعی", type: "secret", placeholder: "sk-…" },
  { key: "AI_BASE_URL", label: "نشانی پایهٔ API (OpenAI-compatible)", description: "پیش‌فرض: https://api.gapgpt.ir/v1 — http فقط برای میزبان محلی پذیرفته می‌شود.", secret: false, group: "هوش مصنوعی", type: "url", placeholder: "https://api.gapgpt.ir/v1" },
  { key: "AI_MODEL", label: "مدل اصلی چت", description: "مدلی که اول صدا زده می‌شود.", secret: false, group: "هوش مصنوعی", type: "model", placeholder: "gpt-6-luna" },
  { key: "AI_FALLBACK_MODEL", label: "مدل جایگزین چت", description: "وقتی مدل اصلی امتناع کند یا خطا بدهد.", secret: false, group: "هوش مصنوعی", type: "model", placeholder: "gapgpt/deepseek-v4.1-flash" },
  { key: "AI_STT_MODEL", label: "مدل تبدیل گفتار به متن", description: "برای مرورگرهایی که خودشان فارسی را نمی‌نویسند.", secret: false, group: "هوش مصنوعی", type: "model", placeholder: "gapgpt/whisper-1" },
  // --- صدا ---
  { key: "TTS_PROVIDER", label: "ارائهٔ صدای خوانده‌شده", description: "edge (رایگان) | ttsmaker | gapgpt | off", secret: false, group: "صدا", type: "enum", options: ["edge", "ttsmaker", "gapgpt", "off"] },
  { key: "EDGE_TTS_VOICE", label: "صدای Edge", description: "fa-IR-DilaraNeural یا fa-IR-FaridNeural", secret: false, group: "صدا", type: "string", placeholder: "fa-IR-DilaraNeural" },
  { key: "AI_TTS_MODEL", label: "مدل خواندن متن (TTS)", description: "مسیر گپ‌جی‌پی‌تی /audio/speech.", secret: false, group: "صدا", type: "model", placeholder: "gemini-3.8-flash-tts" },
  { key: "AI_TTS_VOICE", label: "نام صدای TTS", description: "مثلاً Charon برای Gemini TTS.", secret: false, group: "صدا", type: "string", placeholder: "Charon" },
  { key: "AI_TTS_FALLBACK_MODEL", label: "مدل TTS جایگزین", description: "اگر مدل اصلی TTS خطا داد.", secret: false, group: "صدا", type: "model", placeholder: "gpt-4o-mini-tts" },
  { key: "AI_TTS_FALLBACK_VOICE", label: "نام صدای TTS جایگزین", description: "مثلاً alloy.", secret: false, group: "صدا", type: "string", placeholder: "alloy" },
  { key: "TTSMAKER_API_KEY", label: "کلید TTSMaker", description: "پلن Pro یا Studio لازم است؛ فقط همین‌جا ذخیره می‌شود، هرگز برگردانده نمی‌شود.", secret: true, group: "صدا", type: "secret" },
  { key: "TTSMAKER_VOICE_ID", label: "شناسهٔ صدای TTSMaker", description: "عدد؛ اگر خالی بماند، اولین صدای فارسی حساب استفاده می‌شود.", secret: false, group: "صدا", type: "int", min: 1, max: 1_000_000_000 },
  // --- ورود‌ها و دمو ---
  { key: "OTP_DEMO", label: "ورود با کد آزمایشی", description: "on = کد در پاسخ API برمی‌گردد (بدون درگاه پیامک).", secret: false, group: "ورود‌ها و دمو", type: "enum", options: ["on", "off"] },
  { key: "TELEGRAM_BOT_TOKEN", label: "توکن ربات تلگرام", description: "با آن ورود از Mini App تلگرام واقعاً اعتبارسنجی می‌شود.", secret: true, group: "ورود‌ها و دمو", type: "secret" },
  { key: "TELEGRAM_AUTH_MAX_AGE", label: "عمر مجاز initData تلگرام (ثانیه)", description: "پیش‌فرض 86400.", secret: false, group: "ورود‌ها و دمو", type: "int", min: 60, max: 2_592_000 },
  { key: "TELEGRAM_DEMO", label: "ورود نمایشی تلگرام", description: "off توصیه می‌شود وقتی توکن واقعی داری.", secret: false, group: "ورود‌ها و دمو", type: "enum", options: ["on", "off"] },
  { key: "BALE_BOT_TOKEN", label: "توکن بازوی بله", description: "با آن ورود از Mini App بله واقعاً اعتبارسنجی می‌شود.", secret: true, group: "ورود‌ها و دمو", type: "secret" },
  { key: "BALE_AUTH_MAX_AGE", label: "عمر مجاز initData بله (ثانیه)", description: "پیش‌فرض 86400.", secret: false, group: "ورود‌ها و دمو", type: "int", min: 60, max: 2_592_000 },
  { key: "BALE_DEMO", label: "ورود نمایشی بله", description: "پیش‌فرض خاموش؛ بدون توکن عمداً 501 می‌دهد.", secret: false, group: "ورود‌ها و دمو", type: "enum", options: ["on", "off"] },
];

const BY_KEY = new Map(ENV_KEYS.map((def) => [def.key, def]));

export type MasterKeySource = "env" | "db";
export interface MasterKeyState {
  key: Buffer;
  source: MasterKeySource;
}

/** Reads the database-stored key without creating it. Null when absent or undecodable. */
async function readDbMasterKey(): Promise<Buffer | null> {
  try {
    const rows = await all<{ value: string }>("SELECT value FROM meta WHERE key = 'panel_master_key'", []);
    const raw = rows[0]?.value;
    if (!raw) return null;
    const buf = Buffer.from(raw, "base64");
    return buf.length === 32 ? buf : null;
  } catch {
    return null;
  }
}

/** Read-or-create the database-stored key (one-time INSERT under an existing DB-wide config). */
async function getDbMasterKey(): Promise<Buffer | null> {
  const existing = await readDbMasterKey();
  if (existing) return existing;
  try {
    const key = randomBytes(32);
    // DO NOTHING: two concurrent first-writers race; the winner's row is authoritative.
    await run("INSERT INTO meta (key, value) VALUES ('panel_master_key', ?) ON CONFLICT(key) DO NOTHING", [key.toString("base64")]);
    return (await readDbMasterKey()) ?? null;
  } catch {
    return null; // no usable database — the caller reports "panel disabled" honestly
  }
}

/**
 * The key that encrypts panel overrides. Server-configured `CONFIG_MASTER_KEY`
 * always wins; when it is absent, one is generated and kept inside the same
 * database (`meta.panel_master_key`) so the panel works with zero extra setup.
 * Honest trade-off, shown in the UI: anyone who can read the database can read
 * those values — set CONFIG_MASTER_KEY on the server for real at-rest secrecy.
 */
export async function masterKeyState(): Promise<MasterKeyState | null> {
  const raw = process.env.CONFIG_MASTER_KEY?.trim();
  if (raw) {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) return { key: Buffer.from(raw, "hex"), source: "env" };
    try {
      const buf = Buffer.from(raw, "base64");
      return buf.length === 32 ? { key: buf, source: "env" } : null;
    } catch {
      return null;
    }
  }
  const key = await getDbMasterKey();
  return key ? { key, source: "db" } : null;
}

/**
 * Master switch for the whole override layer, stored in `admin_settings`
 * (row "panelConfig", JSON `{ overridesEnabled: boolean }`). Default: on —
 * existing deployments keep working. Turning it off makes every panel value
 * dormant (they are NOT deleted); the app reads process.env again.
 */
export async function panelConfigEnabled(): Promise<boolean> {
  try {
    const rows = await all<{ value: string }>("SELECT value FROM admin_settings WHERE key = 'panelConfig'", []);
    const row = rows[0];
    if (!row) return true;
    const parsed = JSON.parse(row.value) as { overridesEnabled?: unknown };
    return parsed.overridesEnabled !== false;
  } catch {
    return true; // an unreadable row must not silently disable the panel
  }
}

export async function setPanelConfigEnabled(enabled: boolean, actor: string) {
  await run(
    "INSERT INTO admin_settings (key, value) VALUES ('panelConfig', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [JSON.stringify({ overridesEnabled: enabled })],
  );
  await logAdminAction(actor, "admin.config.toggle", { overridesEnabled: enabled });
  return enabled;
}

/** Env-only master key check (kept for tools/tests; the app uses `masterKeyState`). */
export function masterKey(): Buffer | null {
  const raw = process.env.CONFIG_MASTER_KEY?.trim();
  if (!raw) return null;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  try {
    const buf = Buffer.from(raw, "base64");
    return buf.length === 32 ? buf : null;
  } catch {
    return null;
  }
}

const ALGORITHM = "aes-256-gcm";

function encrypt(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64")}.${tag.toString("base64")}.${body.toString("base64")}`;
}

function decrypt(payload: string, key: Buffer): string {
  const [version, ivB64, tagB64, bodyB64] = payload.split(".");
  if (version !== "v1" || !ivB64 || !tagB64 || !bodyB64) throw new Error("bad payload format");
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(bodyB64, "base64")), decipher.final()]).toString("utf8");
}

/** All panel overrides, decrypted. Undecryptable rows are skipped (and logged) — never served. Empty when the master switch is off. */
async function panelOverrides(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!(await panelConfigEnabled())) return out;
  const state = await masterKeyState();
  if (!state) return out;
  // Rows written before CONFIG_MASTER_KEY was set were encrypted with the database-stored key:
  // keep them readable by falling back to it (read-only; never create it here).
  const alt = state.source === "env" ? await readDbMasterKey() : null;
  const rows = await all<{ key: string; value_enc: string }>("SELECT key, value_enc FROM env_overrides", []).catch(() => []);
  for (const row of rows) {
    if (!BY_KEY.has(row.key)) continue; // a key outside the allowlist is never honored
    try {
      out.set(row.key, decrypt(row.value_enc, state.key));
    } catch (primaryError) {
      if (alt) {
        try {
          out.set(row.key, decrypt(row.value_enc, alt));
          continue;
        } catch {
          // fall through to the honest skip below
        }
      }
      console.error(`[config] ردیف ${row.key} قابل رمزگشایی نیست؛ نادیده گرفته می‌شود (کلید رمزنگاری عوض شده؟)`);
      void primaryError;
    }
  }
  return out;
}

export type EnvSource = "panel" | "env" | "unset";

export interface ResolvedKey {
  def: EnvKeyDef;
  /** Effective value; for secrets this is server-internal and must not reach the browser. */
  value?: string;
  source: EnvSource;
}

/** Every allowlisted key resolved: panel override (if readable) → env → unset. */
export async function resolveConfig(): Promise<ResolvedKey[]> {
  const overrides = await panelOverrides();
  return ENV_KEYS.map((def) => {
    const fromPanel = overrides.get(def.key);
    if (fromPanel !== undefined) return { def, value: fromPanel, source: "panel" as const };
    const fromEnv = process.env[def.key]?.trim();
    if (fromEnv) return { def, value: fromEnv, source: "env" as const };
    return { def, value: undefined, source: "unset" as const };
  });
}

/** Convenience accessor for server paths. Unknown/missing keys become undefined. */
export async function effectiveEnv(key: string): Promise<string | undefined> {
  if (!BY_KEY.has(key)) return undefined;
  const resolved = await resolveConfig();
  return resolved.find((entry) => entry.def.key === key)?.value;
}

/** What the browser may see: secrets are booleans, never strings. */
export interface EnvListItem {
  key: string;
  label: string;
  description: string;
  secret: boolean;
  group: string;
  source: EnvSource;
  /** Present only for non-secret keys. */
  value?: string;
  overridden: boolean;
  placeholder?: string;
  type: EnvKeyType;
  options?: string[];
}

export async function envList(): Promise<EnvListItem[]> {
  const resolved = await resolveConfig();
  const overriddenKeys = new Set(
    (await masterKeyState())
      ? (await all<{ key: string }>("SELECT key FROM env_overrides", []).catch(() => [])).map((row) => row.key)
      : [],
  );
  return resolved.map(({ def, value, source }) => ({
    key: def.key,
    label: def.label,
    description: def.description,
    secret: def.secret,
    group: def.group,
    source,
    ...(def.secret ? {} : { value }),
    overridden: overriddenKeys.has(def.key),
    ...(def.placeholder ? { placeholder: def.placeholder } : {}),
    type: def.type,
    ...(def.options ? { options: def.options } : {}),
  }));
}

const printable = /^[\x21-\x7E]+$/;

/** Validates a proposed override; returns an error message or null when fine. */
export function validateOverride(def: EnvKeyDef, raw: string): string | null {
  const value = raw.trim();
  if (!value) return "مقدار خالی است.";
  switch (def.type) {
    case "secret": {
      if (value.length < 8 || value.length > 400) return "کلید باید بین ۸ تا ۴۰۰ نویسهٔ قابل چاپ باشد.";
      if (!printable.test(value)) return "کلید فقط می‌تواند نویسه‌های قابل چاپ ASCII داشته باشد.";
      return null;
    }
    case "string":
      if (value.length > 80) return "حداکثر ۸۰ نویسه.";
      if (!/^[\w.\- ]+$/u.test(value)) return "نویسه‌های مجاز: حروف، عدد، نقطه، خط تیره و فاصله.";
      return null;
    case "url": {
      let url: URL;
      try {
        url = new URL(value);
      } catch {
        return "نشانی معتبر نیست.";
      }
      const local = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
      if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return "فقط https (یا http محلی) پذیرفته می‌شود.";
      if (url.username || url.password) return "نشانی نباید شامل نام کاربری یا گذرواژه باشد.";
      return null;
    }
    case "model":
      if (!/^[A-Za-z0-9][\w./:\-]{0,79}$/.test(value)) return "نام مدل معتبر نیست.";
      return null;
    case "enum":
      return def.options?.includes(value) ? null : `یکی از این‌ها را انتخاب کن: ${def.options?.join("، ")}`;
    case "int": {
      if (!/^\d+$/.test(value)) return "عدد صحیح وارد کن.";
      const n = Number(value);
      if (def.min !== undefined && n < def.min) return `باید حداقل ${def.min} باشد.`;
      if (def.max !== undefined && n > def.max) return `باید حداکثر ${def.max} باشد.`;
      return null;
    }
  }
}

export async function setOverride(key: string, raw: string, actor: string) {
  const def = BY_KEY.get(key);
  if (!def) throw new HttpError(400, "این متغیر در پنل قابل تغییر نیست.");
  const state = await masterKeyState();
  if (!state) throw new HttpError(400, "کلید رمزنگاری در دسترس نیست: نه CONFIG_MASTER_KEY روی سرور هست و نه پایگاه‌داده کار می‌کند. اول DATABASE_URL (یا CONFIG_MASTER_KEY) را بگذار.");
  const error = validateOverride(def, raw);
  if (error) throw new HttpError(400, error);
  await run(
    "INSERT INTO env_overrides (key, value_enc, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_enc = excluded.value_enc, updated_at = excluded.updated_at",
    [key, encrypt(raw.trim(), state.key), new Date().toISOString()],
  );
  await logAdminAction(actor, "admin.config.set", { key });
}

export async function deleteOverride(key: string, actor: string) {
  const def = BY_KEY.get(key);
  if (!def) throw new HttpError(400, "این متغیر در پنل قابل تغییر نیست.");
  await run("DELETE FROM env_overrides WHERE key = ?", [key]);
  await logAdminAction(actor, "admin.config.delete", { key });
}
