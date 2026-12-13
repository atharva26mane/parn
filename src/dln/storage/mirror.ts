// Second safety copy in IndexedDB (daily_log_mirror / kv), same as the old app.
// Only the data key is ever restored; settings are mirrored but not restored (old behaviour).
import { MIRROR_DB, MIRROR_STORE } from './keys';

function idbOpen(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(MIRROR_DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(MIRROR_STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (e) {
      reject(e);
    }
  });
}

/** Put (or delete when value is empty) a raw string. Fire and forget, like the old mirrorSet. */
export function mirrorSet(key: string, value: string | null | undefined): void {
  if (typeof indexedDB === 'undefined') return;
  idbOpen()
    .then((db) => {
      const tx = db.transaction(MIRROR_STORE, 'readwrite');
      if (value) tx.objectStore(MIRROR_STORE).put(value, key);
      else tx.objectStore(MIRROR_STORE).delete(key);
      tx.oncomplete = () => db.close();
    })
    .catch(() => {});
}

export function mirrorGet(key: string): Promise<string | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return idbOpen()
    .then(
      (db) =>
        new Promise<string | null>((resolve) => {
          const r = db.transaction(MIRROR_STORE, 'readonly').objectStore(MIRROR_STORE).get(key);
          r.onsuccess = () => {
            db.close();
            resolve((r.result as string) || null);
          };
          r.onerror = () => {
            db.close();
            resolve(null);
          };
        }),
    )
    .catch(() => null);
}
