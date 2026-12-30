import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { AREAS } from "@/mocks/areas";
import { COURSES } from "@/mocks/courses";
import { MARKET_RATES } from "@/mocks/market";
import { PLANS } from "@/mocks/plans";
import { DEFAULT_ADMIN } from "./defaults";
import { createPostgresDriver } from "./drivers/postgres";
import { createSqliteDriver } from "./drivers/sqlite";
import { scoped, type Driver, type Row } from "./driver";
import { SCHEMA, SCHEMA_VERSION } from "./schema";

/** Where the local SQLite file lives when no PostgreSQL is configured. */
export function databasePath() {
  return process.env.DATABASE_PATH ?? join(process.cwd(), ".data", "melkara.db");
}

/**
 * Where the local database can actually live. Serverless hosts (Vercel, Lambda)
 * mount the code read-only, so a file cannot be created there: the local driver
 * then runs in memory instead of failing every request with EROFS.
 */
function localTarget(): { file: string; memory: boolean } {
  const file = databasePath();
  if (file === ":memory:" || process.env.DATABASE_MEMORY === "on") return { file: ":memory:", memory: true };
  try {
    mkdirSync(dirname(file), { recursive: true });
    return { file, memory: false };
  } catch {
    return { file: ":memory:", memory: true };
  }
}

export function databaseUrl() {
  const url = process.env.DATABASE_URL?.trim();
  return url ? url : null;
}

interface DbState {
  ready: Promise<Driver> | null;
  driver: Driver | null;
  /** Set when PostgreSQL was configured but the server could not be reached. */
  fallback: string | null;
  /** True when the local driver had to run in memory because the disk is read-only. */
  memory: boolean;
}

/** One connection per process, kept on `globalThis`: Next bundles server code per route. */
const globalState = globalThis as unknown as { __melkaraDb?: DbState };
const state = (globalState.__melkaraDb ??= { ready: null, driver: null, fallback: null, memory: false });

export function getDriver(): Promise<Driver> {
  state.ready ??= start();
  return state.ready;
}

async function start(): Promise<Driver> {
  const url = databaseUrl();
  if (url) {
    try {
      const driver = await prepare(await createPostgresDriver(url));
      state.driver = driver;
      state.fallback = null;
      return driver;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      if (process.env.DATABASE_FALLBACK !== "on") {
        state.ready = null;
        throw new Error(
          `اتصال به PostgreSQL برقرار نشد (${reason}). DATABASE_URL را بررسی کن؛ ` +
            `برای اینکه موقتاً با فایل محلی بالا بیاید DATABASE_FALLBACK=on بگذار.`,
        );
      }
      console.warn(`[db] PostgreSQL در دسترس نیست، موقتاً SQLite محلی: ${reason}`);
      state.fallback = reason;
    }
  }
  const local = localTarget();
  state.memory = local.memory;
  if (local.memory) {
    // Say which case this is: "no DATABASE_URL" is a configuration problem, not a read-only disk.
    const why = url ? "DATABASE_URL تنظیم شده ولی اتصال برقرار نشد (یا دیسک فقط‌خواندنی است)" : "DATABASE_URL تنظیم نشده";
    console.warn(`[db] ${why}؛ پایگاه‌داده موقتاً در حافظهٔ همین نمونه بالاست و با هر نمونهٔ تازه پاک می‌شود.`);
  }
  const driver = await prepare(createSqliteDriver(local.file));
  state.driver = driver;
  return driver;
}

/** Adds `users.telegram_id` (with a unique index) to a version-2 database. */
async function migrateTo3(driver: Driver) {
  // Engine-agnostic probe: if the column is missing, the SELECT itself fails.
  const has = await driver.all("SELECT telegram_id FROM users LIMIT 1", []).then(() => true).catch(() => false);
  if (!has) await driver.exec("ALTER TABLE users ADD COLUMN telegram_id TEXT");
  await driver.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_telegram_id ON users(telegram_id)");
}

/** Adds `users.bale_id` (with a unique index) to a version-3 database. */
async function migrateTo4(driver: Driver) {
  const has = await driver.all("SELECT bale_id FROM users LIMIT 1", []).then(() => true).catch(() => false);
  if (!has) await driver.exec("ALTER TABLE users ADD COLUMN bale_id TEXT");
  await driver.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_bale_id ON users(bale_id)");
}

/** Adds the encrypted env-override table to a version-6 database. */
async function migrateTo7(driver: Driver) {
  await driver.exec("CREATE TABLE IF NOT EXISTS env_overrides (key TEXT PRIMARY KEY, value_enc TEXT NOT NULL, updated_at TEXT NOT NULL)");
}

/** Adds the audit + chat log tables to a version-5 database. */
async function migrateTo6(driver: Driver) {
  await driver.exec(
    "CREATE TABLE IF NOT EXISTS admin_audit (" +
      "id TEXT PRIMARY KEY, created_at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '{}')",
  );
  await driver.exec("CREATE INDEX IF NOT EXISTS admin_audit_by_time ON admin_audit(created_at DESC)");
  await driver.exec(
    "CREATE TABLE IF NOT EXISTS chat_logs (" +
      "id TEXT PRIMARY KEY, created_at TEXT NOT NULL, outcome TEXT NOT NULL, model TEXT, fell_back INTEGER NOT NULL DEFAULT 0, " +
      "chars_in INTEGER NOT NULL DEFAULT 0, chars_out INTEGER NOT NULL DEFAULT 0, duration_ms INTEGER NOT NULL DEFAULT 0)",
  );
  await driver.exec("CREATE INDEX IF NOT EXISTS chat_logs_by_time ON chat_logs(created_at DESC)");
}

/** Adds the knowledge base table to a version-4 database. */
async function migrateTo5(driver: Driver) {
  await driver.exec(
    "CREATE TABLE IF NOT EXISTS knowledge_docs (" +
      "id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '[]', " +
      "status TEXT NOT NULL DEFAULT 'published', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  );
  await driver.exec("CREATE INDEX IF NOT EXISTS knowledge_by_status ON knowledge_docs(status, updated_at)");
}

/** Each step upgrades an old database by one version. */
const MIGRATIONS: Record<string, (driver: Driver) => Promise<void>> = { "2": migrateTo3, "3": migrateTo4, "4": migrateTo5, "5": migrateTo6, "6": migrateTo7 };

/** Schema, version check and the reference rows every install starts with. */
async function prepare(driver: Driver): Promise<Driver> {
  let existing = await tableVersion(driver);
  if (existing && existing !== SCHEMA_VERSION) {
    while (existing && existing !== SCHEMA_VERSION && MIGRATIONS[existing]) {
      await MIGRATIONS[existing]!(driver);
      existing = String(Number(existing) + 1);
    }
    if (existing !== SCHEMA_VERSION) {
      await driver.close();
      throw new Error(
        `پایگاه‌داده با نسخهٔ ${existing} ساخته شده و کد به ${SCHEMA_VERSION} رسیده است. ` +
          `از داده‌ها نسخهٔ پشتیبان بگیر و پایگاه‌دادهٔ تازه بساز.`,
      );
    }
  }
  await driver.exec(SCHEMA);
  await driver.run("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [
    "schema_version",
    SCHEMA_VERSION,
  ]);
  await seed(driver);
  return driver;
}

/** A brand-new database has no `meta` table yet; that is not an error. */
async function tableVersion(driver: Driver) {
  try {
    const rows = await driver.all<{ value: string }>("SELECT value FROM meta WHERE key = ?", ["schema_version"]);
    return rows[0]?.value ?? null;
  } catch {
    return null;
  }
}

async function seed(driver: Driver) {
  const rows: [string, string, number, unknown][] = [
    ...AREAS.map((area, index) => ["area", area.slug, index, area] as [string, string, number, unknown]),
    ...COURSES.map((course, index) => ["course", course.slug, index, course] as [string, string, number, unknown]),
    ...MARKET_RATES.map((rate, index) => ["market", rate.id, index, rate] as [string, string, number, unknown]),
    ...PLANS.map((plan, index) => ["plan", plan.id, index, plan] as [string, string, number, unknown]),
  ];
  await driver.transaction(async () => {
    for (const [kind, key, position, data] of rows) {
      await driver.run(
        "INSERT INTO catalog (kind, key, position, data) VALUES (?, ?, ?, ?) ON CONFLICT(kind, key) DO UPDATE SET position = excluded.position, data = excluded.data",
        [kind, key, position, JSON.stringify(data)],
      );
    }
  });
  for (const [key, value] of Object.entries(DEFAULT_ADMIN)) {
    await driver.run("INSERT INTO admin_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING", [key, JSON.stringify(value)]);
  }
}

/** Rows for a query. Inside a transaction the same connection is used. */
export async function all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const inside = scoped.getStore();
  return inside ? inside.all<T>(sql, params) : (await getDriver()).all<T>(sql, params);
}

export async function one<T>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await all<T>(sql, params);
  return rows[0] ?? null;
}

export async function run(sql: string, params: unknown[] = []): Promise<void> {
  const inside = scoped.getStore();
  if (inside) return inside.run(sql, params);
  await (await getDriver()).run(sql, params);
}

/** Nested calls join the transaction that is already open. */
export async function transaction<T>(fn: () => Promise<T>): Promise<T> {
  if (scoped.getStore()) return fn();
  return (await getDriver()).transaction(fn);
}

export type { Row };

export async function databaseInfo() {
  try {
    const driver = await getDriver();
    return {
      engine: driver.kind,
      fallback: state.fallback,
      path: driver.kind === "sqlite" && !state.memory ? databasePath() : null,
      memory: state.memory,
    };
  } catch (error) {
    return { engine: "unavailable" as const, fallback: null, path: null, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Tests only: put another database behind the same repository code. */
export async function configureDriver(factory: () => Promise<Driver>) {
  state.ready = factory().then((driver) => prepare(driver));
  state.driver = await state.ready;
  return state.driver;
}

export async function resetDb() {
  await state.driver?.close().catch(() => undefined);
  state.driver = null;
  state.ready = null;
  state.fallback = null;
  state.memory = false;
}
