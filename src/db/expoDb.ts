import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';

import { migrate } from './schema';
import type { Db } from './types';

// New file name: the task 01 `parn.db` was unencrypted and held only a test table.
const DB_NAME = 'parn_secure.db';
const KEY_NAME = 'parn_db_key';

async function getOrCreateKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(KEY_NAME);
  if (existing) return existing;
  const bytes = Crypto.getRandomBytes(32);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY_NAME, hex);
  return hex;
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

/** Opens the encrypted database (SQLCipher). Throws if the key does not match; never recreates silently. */
export function getDb(): Promise<Db> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const key = await getOrCreateKey();
      const native = await SQLite.openDatabaseAsync(DB_NAME);
      // Key is hex we generated, so it is safe to inline. Must be the first statement.
      await native.execAsync(`PRAGMA key = "x'${key}'"`);
      const db = wrap(native);
      await db.first('SELECT count(*) AS c FROM sqlite_master'); // fails here if the key is wrong
      await migrate(db);
      return db;
    })().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}
