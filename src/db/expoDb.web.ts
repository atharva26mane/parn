// Web build only, used just to take screenshots of the screens (scripts/screens). Parn itself is Android only.
// An in-memory database (sql.js, pure JS), so the same queries and migrations run in the browser.
import { migrate } from './schema';
import type { Db } from './types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const initSqlJs = require('sql.js/dist/sql-asm.js') as (o?: unknown) => Promise<{ Database: new () => SqlJsDb }>;

type SqlJsStmt = { bind(p: unknown[]): void; step(): boolean; getAsObject(): Record<string, unknown>; free(): void };
type SqlJsDb = { exec(sql: string): unknown; run(sql: string, p?: unknown[]): void; prepare(sql: string): SqlJsStmt };

function wrap(native: SqlJsDb): Db {
  let chain: Promise<unknown> = Promise.resolve();
  const rows = <T>(sql: string, params: unknown[] = []): T[] => {
    const st = native.prepare(sql);
    try {
      st.bind(params.map((p) => (p === undefined ? null : typeof p === 'boolean' ? Number(p) : p)));
      const out: T[] = [];
      while (st.step()) out.push(st.getAsObject() as T);
      return out;
    } finally {
      st.free();
    }
  };
  const db: Db = {
    exec: async (sql) => {
      native.exec(sql);
    },
    run: async (sql, params = []) => {
      rows(sql, params);
    },
    all: async (sql, params = []) => rows(sql, params),
    first: async <T>(sql: string, params: unknown[] = []) => rows<T>(sql, params)[0] ?? null,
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
  return db;
}

let dbPromise: Promise<Db> | null = null;

export class DatabaseRecoveryFailedError extends Error {}

export function lastDatabaseOpen(): { recovered: boolean } {
  return { recovered: false };
}

export function retryDatabaseOpen(): void {
  dbPromise = null;
}

export function getDb(): Promise<Db> {
  dbPromise ??= initSqlJs().then(async (SQL) => {
    const db = wrap(new SQL.Database());
    await migrate(db);
    return db;
  });
  return dbPromise;
}
