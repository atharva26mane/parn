import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';

import { migrate } from './schema';
import type { Db } from './types';
import { isKeyMismatchError, writeRecoveryDiagnostic } from './recovery';

// New file name: the task 01 `parn.db` was unencrypted and held only a test table.
const DB_NAME = 'parn_secure.db';
const KEY_NAME = 'parn_db_key';

async function getOrCreateKey(): Promise<{ key: string; wasMissing: boolean }> {
  const existing = await SecureStore.getItemAsync(KEY_NAME);
  if (existing) return { key: existing, wasMissing: false };
  const bytes = Crypto.getRandomBytes(32);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY_NAME, hex);
  return { key: hex, wasMissing: true };
}

function wrap(native: SQLite.SQLiteDatabase): Db {
  let chain: Promise<unknown> = Promise.resolve();
  const db: Db = {
    exec: (sql) => native.execAsync(sql),
    run: async (sql, params = []) => {
      await native.runAsync(sql, params as SQLite.SQLiteBindParams);
    },
    all: (sql, params = []) => native.getAllAsync(sql, params as SQLite.SQLiteBindParams),
    first: (sql, params = []) => native.getFirstAsync(sql, params as SQLite.SQLiteBindParams),
    transaction: (fn) => {
      const next = chain.then(async () => {
        let result!: Awaited<ReturnType<typeof fn>>;
        await native.withTransactionAsync(async () => {
          result = await fn(db);
        });
        return result;
      });
      chain = next.catch(() => undefined);
      return next as ReturnType<typeof fn>;
    },
  };
  return db;
}

let dbPromise: Promise<Db> | null = null;
let lastOpen = { recovered: false };

export class DatabaseRecoveryFailedError extends Error {
  constructor() {
    super('Database recovery failed');
    this.name = 'DatabaseRecoveryFailedError';
  }
}

async function openWithKey(key: string): Promise<Db> {
  const native = await SQLite.openDatabaseAsync(DB_NAME);
  try {
    // Key is hex we generated, so it is safe to inline. Must be the first statement.
    await native.execAsync(`PRAGMA key = "x'${key}'"`);
    const db = wrap(native);
    await db.first('SELECT count(*) AS c FROM sqlite_master'); // fails here if the key is wrong
    await migrate(db);
    return db;
  } catch (error) {
    await native.closeAsync().catch(() => undefined);
    throw error;
  }
}

/** Used by startup to decide whether Supabase must pull before any sync may push. */
export function lastDatabaseOpen(): { recovered: boolean } {
  return lastOpen;
}

/** Clears the cached failed open so the plain startup error screen can retry once the cause is fixed. */
export function retryDatabaseOpen(): void {
  dbPromise = null;
}

/** Opens the encrypted database (SQLCipher). Throws if the key does not match; never recreates silently. */
export function getDb(): Promise<Db> {
  if (!dbPromise) {
    dbPromise = (async () => {
      lastOpen = { recovered: false };
      const first = await getOrCreateKey();
      try {
        return await openWithKey(first.key);
      } catch (error) {
        // Only SQLCipher's NOTADB result is safe to recover from. A missing key on a new
        // installation simply opens an empty database; with an old file it produces this error.
        if (!isKeyMismatchError(error)) throw error;
      }

      // This invocation gets exactly one recovery attempt. deleteDatabaseAsync removes the main
      // file and -journal, -wal and -shm sidecars in Expo SQLite's native implementation.
      try {
        await SQLite.deleteDatabaseAsync(DB_NAME);
        await SecureStore.deleteItemAsync(KEY_NAME);
        const replacement = await getOrCreateKey();
        const db = await openWithKey(replacement.key);
        lastOpen = { recovered: true };
        await writeRecoveryDiagnostic({ at: Date.now(), result: 'waiting', reason: 'key_mismatch' });
        return db;
      } catch {
        await writeRecoveryDiagnostic({ at: Date.now(), result: 'failed', reason: 'key_mismatch' });
        throw new DatabaseRecoveryFailedError();
      }
    })().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}
