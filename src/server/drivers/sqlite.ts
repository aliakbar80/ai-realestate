import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { scoped, type Driver, type Row } from "../driver";

type Value = string | number | null;
const values = (params: unknown[]) => params.map((param) => (param === undefined ? null : param)) as Value[];

/** The local database: a file next to the project, no service to run. */
export function createSqliteDriver(file: string): Driver {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const database = new DatabaseSync(file);
  database.exec("PRAGMA foreign_keys = ON");
  if (file !== ":memory:") database.exec("PRAGMA journal_mode = WAL");

  // One connection, so transactions are queued instead of overlapping.
  let tail: Promise<unknown> = Promise.resolve();

  const all = async <T>(sql: string, params: unknown[]) =>
    database.prepare(sql).all(...values(params)).map((row) => ({ ...(row as Row) }) as T);

  const run = async (sql: string, params: unknown[]) => {
    database.prepare(sql).run(...values(params));
  };

  return {
    kind: "sqlite",
    all,
    run,
    async exec(sql) {
      database.exec(sql);
    },
    transaction<T>(fn: () => Promise<T>) {
      const work = tail.then(async () => {
        database.exec("BEGIN");
        try {
          const result = await scoped.run({ all, run }, fn);
          database.exec("COMMIT");
          return result;
        } catch (error) {
          database.exec("ROLLBACK");
          throw error;
        }
      });
      tail = work.then(
        () => undefined,
        () => undefined,
      );
      return work;
    },
    async close() {
      database.close();
    },
  };
}
