import { newDb } from "pg-mem";
import { scoped, type Driver, type Row } from "../driver";
import { toPlaceholders } from "./postgres";

/**
 * The same PostgreSQL driver, in memory (tests only): `pg-mem` speaks enough
 * PostgreSQL to catch a broken query without a server.
 */
export async function createPgMemDriver(): Promise<Driver> {
  const mem = newDb({ autoCreateForeignKeyIndices: true });
  const { Pool } = mem.adapters.createPg();
  const pool = new Pool();

  const query = async (sql: string, params: unknown[] = []) =>
    (await pool.query(toPlaceholders(sql), params)).rows as Row[];

  return {
    kind: "postgres",
    all: async <T>(sql: string, params: unknown[]) => (await query(sql, params)) as T[],
    async run(sql, params) {
      await query(sql, params);
    },
    async exec(sql) {
      for (const statement of sql.split(";")) {
        if (statement.trim()) await pool.query(statement);
      }
    },
    async transaction<T>(fn: () => Promise<T>) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const inside = async (sql: string, params: unknown[] = []) =>
          (await client.query(toPlaceholders(sql), params)).rows as Row[];
        const result = await scoped.run(
          {
            all: async <U>(sql: string, params: unknown[]) => (await inside(sql, params)) as U[],
            run: async (sql, params) => {
              await inside(sql, params);
            },
          },
          fn,
        );
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end?.();
    },
  };
}
