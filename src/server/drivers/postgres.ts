import { Pool, types, type PoolClient } from "pg";
import { scoped, type Driver, type Row } from "../driver";

// Money is BIGINT; the driver hands those over as strings unless told otherwise,
// and every amount in this app stays far below 2^53.
types.setTypeParser(20, (value) => Number(value));

/** `?` placeholders keep the repository SQL readable on both engines. */
export function toPlaceholders(sql: string) {
  let index = 0;
  return sql.replace(/\?/g, () => `$${(index += 1)}`);
}

const run = (client: PoolClient | Pool) => async (sql: string, params: unknown[] = []) => {
  const result = await client.query<Row>(toPlaceholders(sql), params as unknown[]);
  return result.rows;
};

export async function createPostgresDriver(url: string): Promise<Driver> {
  const ssl = /sslmode=(require|verify)/.test(url) || process.env.DATABASE_SSL === "on" ? { rejectUnauthorized: false } : undefined;
  const pool = new Pool({
    connectionString: url,
    ssl,
    max: Number(process.env.DATABASE_POOL ?? 5),
    connectionTimeoutMillis: Number(process.env.DATABASE_CONNECT_TIMEOUT ?? 5000),
  });
  // Fail at start-up with the real reason, not on the first page view.
  await pool.query("SELECT 1");

  const query = run(pool);
  const all = async <T>(sql: string, params: unknown[]) => (await query(sql, params)) as T[];

  return {
    kind: "postgres",
    all,
    async run(sql, params) {
      await query(sql, params);
    },
    async exec(sql) {
      await pool.query(sql);
    },
    async transaction<T>(fn: () => Promise<T>) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const inside = run(client);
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
      await pool.end();
    },
  };
}
