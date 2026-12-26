import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { AREAS } from "@/mocks/areas";
import { COURSES } from "@/mocks/courses";
import { MARKET_RATES } from "@/mocks/market";
import { PLANS } from "@/mocks/plans";
import { DEFAULT_ADMIN } from "./defaults";
import { SCHEMA, SCHEMA_VERSION } from "./schema";

/**
 * SQLite inside the Next.js server: the app ships its own backend and needs no
 * separate service. `DATABASE_PATH` points somewhere else in deployment, and
 * `:memory:` is what the tests use.
 */
export function databasePath() {
  return process.env.DATABASE_PATH ?? join(process.cwd(), ".data", "melkara.db");
}

/**
 * One connection per process, kept on `globalThis`: Next bundles server code
 * per route, and a module-level variable would hand out several connections.
 */
interface DbState {
  handle: DatabaseSync | null;
  depth: number;
}

const globalState = globalThis as unknown as { __melkaraDb?: DbState };
const state = (globalState.__melkaraDb ??= { handle: null, depth: 0 });

export function openDatabase(file: string) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON");
  if (file !== ":memory:") db.exec("PRAGMA journal_mode = WAL");
  const existing = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'meta'").get();
  if (existing) {
    const row = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value: string } | undefined;
    if (row && row.value !== SCHEMA_VERSION) {
      db.close();
      throw new Error(
        `پایگاه‌داده با نسخهٔ ${row.value} ساخته شده و کد به ${SCHEMA_VERSION} رسیده است. ` +
          `از فایل فعلی نسخهٔ پشتیبان بگیر و DATABASE_PATH را به فایل تازه بده (یا فایل را پاک کن).`,
      );
    }
  }
  db.exec(SCHEMA);
  db.prepare("INSERT INTO meta (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(SCHEMA_VERSION);
  seedCatalog(db);
  seedAdmin(db);
  return db;
}

export function getDb() {
  state.handle ??= openDatabase(databasePath());
  return state.handle;
}

/** Tests only: drop the cached connection so the next call opens a fresh database. */
export function resetDb() {
  state.handle?.close();
  state.handle = null;
  state.depth = 0;
}

/**
 * Runs `fn` in a transaction; a throw rolls everything back. Calls may nest
 * (a user is created by writing conversations, which each save themselves),
 * so the outermost call owns the commit.
 */
export function transaction<T>(db: DatabaseSync, fn: () => T): T {
  if (state.depth > 0) return fn();
  state.depth += 1;
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  } finally {
    state.depth -= 1;
  }
}

type Row = Record<string, unknown>;

/** `node:sqlite` returns null-prototype rows; turn them into plain objects. */
export const plain = <T>(row: Row | undefined | null) => (row ? ({ ...row } as T) : null);

export const all = <T>(statement: StatementSync, ...params: (string | number | null)[]) =>
  statement.all(...params).map((row) => plain<T>(row as Row) as T);

export const one = <T>(statement: StatementSync, ...params: (string | number | null)[]) =>
  plain<T>(statement.get(...params) as Row | undefined);

function seedCatalog(db: DatabaseSync) {
  const upsert = db.prepare("INSERT INTO catalog (kind, key, position, data) VALUES (?, ?, ?, ?) ON CONFLICT(kind, key) DO UPDATE SET position = excluded.position, data = excluded.data");
  const rows: [string, string, number, unknown][] = [
    ...AREAS.map((area, index) => ["area", area.slug, index, area] as [string, string, number, unknown]),
    ...COURSES.map((course, index) => ["course", course.slug, index, course] as [string, string, number, unknown]),
    ...MARKET_RATES.map((rate, index) => ["market", rate.id, index, rate] as [string, string, number, unknown]),
    ...PLANS.map((plan, index) => ["plan", plan.id, index, plan] as [string, string, number, unknown]),
  ];
  transaction(db, () => {
    for (const [kind, key, position, data] of rows) upsert.run(kind, key, position, JSON.stringify(data));
  });
}

function seedAdmin(db: DatabaseSync) {
  const insert = db.prepare("INSERT INTO admin_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING");
  for (const [key, value] of Object.entries(DEFAULT_ADMIN)) insert.run(key, JSON.stringify(value));
}
