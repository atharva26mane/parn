// Test-only adapter over Node's built-in node:sqlite. Not imported by the app.
import { DatabaseSync } from 'node:sqlite';

import { migrate } from './schema';
import type { Db } from './types';

type Bind = string | number | null;

/** A fresh in-memory database. Pass migrateNow false to set up an older schema first (for migration tests). */
export async function createTestDb(migrateNow = true): Promise<Db> {
  const native = new DatabaseSync(':memory:');
  let chain: Promise<unknown> = Promise.resolve();
  const db: Db = {
    exec: async (sql) => {
      native.exec(sql);
    },
    run: async (sql, params = []) => {
      native.prepare(sql).run(...(params as Bind[]));
    },
    all: async <T>(sql: string, params: unknown[] = []) =>
      native.prepare(sql).all(...(params as Bind[])) as unknown as T[],
    first: async <T>(sql: string, params: unknown[] = []) =>
      (native.prepare(sql).get(...(params as Bind[])) as unknown as T | undefined) ?? null,
    transaction: (fn) => {
      const next = chain.then(async () => {
        native.exec('BEGIN');
        try {
          const result = await fn(db);
          native.exec('COMMIT');
          return result;
        } catch (e) {
          native.exec('ROLLBACK');
          throw e;
        }
      });
      chain = next.catch(() => undefined);
      return next as ReturnType<typeof fn>;
    },
  };
  if (migrateNow) await migrate(db);
  return db;
}
