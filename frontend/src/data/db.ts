import { openDB } from 'idb';
import type { IDBPDatabase } from 'idb';
import { COLLECTIONS } from '@kasirin/shared';

export type LocalDb = IDBPDatabase;

/** Penyimpanan lokal perangkat: sumber operasional saat offline. */
export function openLocal(name = 'kasirin'): Promise<LocalDb> {
  return openDB(name, 1, {
    upgrade(db) {
      for (const store of [...COLLECTIONS, 'held']) db.createObjectStore(store, { keyPath: 'id' });
      db.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
      for (const store of ['balances', 'meta', 'auth']) db.createObjectStore(store);
    },
  });
}
