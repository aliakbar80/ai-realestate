import { AsyncLocalStorage } from "node:async_hooks";

export type Row = Record<string, unknown>;

/** Queries issued inside a transaction are sent on that transaction's connection. */
export interface Scoped {
  all<T>(sql: string, params: unknown[]): Promise<T[]>;
  run(sql: string, params: unknown[]): Promise<void>;
}

export interface Driver extends Scoped {
  /** `sqlite` locally and in tests, `postgres` when DATABASE_URL is set. */
  readonly kind: "sqlite" | "postgres";
  /** Multi-statement SQL for the schema. */
  exec(sql: string): Promise<void>;
  transaction<T>(fn: () => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export const scoped = new AsyncLocalStorage<Scoped>();
