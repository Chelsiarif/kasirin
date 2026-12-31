// Setiap perubahan lokal = efek pada data + satu baris sync_outbox, dalam satu transaksi IndexedDB.
import { COLLECTIONS, saleEffects, voidEffects } from '@kasirin/shared';
import type { Collection, Op, OpData, OpResult, OpType, PullResponse, Sale, StockMovement } from '@kasirin/shared';
import type { IDBPTransaction } from 'idb';
import type { LocalDb } from './db.ts';

export interface OutboxEntry { seq: number; op: Op; userId: string; error?: string }
type Tx = IDBPTransaction<unknown, string[], 'readwrite'>;

const ALL = [...COLLECTIONS, 'balances', 'outbox', 'meta'];
const MASTER: Partial<Record<OpType, Collection>> = {
  product: 'products', category: 'categories', customer: 'customers', settings: 'settings', shift: 'shifts',
};
const newId = () => crypto.randomUUID();

/** Saldo stok hanya berubah lewat penambahan baris ledger; ID yang sama diabaikan. */
async function addMovement(tx: Tx, m: StockMovement) {
  const movements = tx.objectStore('movements');
  if (await movements.get(m.id)) return;
  await movements.put(m);
  const balances = tx.objectStore('balances');
  await balances.put(((await balances.get(m.productId)) ?? 0) + m.qty, m.productId);
}

async function applyLocal(tx: Tx, op: Op) {
  switch (op.type) {
    case 'sale': {
      await tx.objectStore('sales').put(op.data);
      const e = saleEffects(op.data);
      for (const m of e.movements) await addMovement(tx, m);
      for (const d of e.debts) await tx.objectStore('debts').put(d);
      return;
    }
    case 'void': {
      await tx.objectStore('voids').put(op.data);
      const sale = (await tx.objectStore('sales').get(op.data.saleId)) as Sale | undefined;
      if (!sale) return;
      const e = voidEffects(sale, op.data);
      for (const m of e.movements) await addMovement(tx, m);
      for (const d of e.debts) await tx.objectStore('debts').put(d);
      return;
    }
    case 'stock':
      return addMovement(tx, op.data);
    case 'debtPayment':
      return void (await tx.objectStore('debts').put(op.data));
    case 'cash':
      return void (await tx.objectStore('cash').put(op.data));
    default:
      return void (await tx.objectStore(MASTER[op.type]!).put(op.data));
  }
}

export function createStore(db: LocalDb) {
  const write = () => db.transaction(ALL, 'readwrite') as unknown as Tx;
  const outbox = () => db.getAll('outbox') as Promise<OutboxEntry[]>;

  return {
    async commit<K extends OpType>(type: K, data: OpData<K>, userId: string): Promise<void> {
      const op = { id: newId(), type, data } as Op;
      const tx = write();
      await applyLocal(tx, op);
      await tx.objectStore('outbox').add({ op, userId });
      await tx.done;
    },
    outbox,
    /** Hasil dari server: diterima/duplikat dihapus dari antrean, ditolak disimpan beserta alasannya. */
    async settle(items: { entry: OutboxEntry; result: OpResult | undefined }[]) {
      const tx = db.transaction('outbox', 'readwrite');
      for (const { entry, result } of items) {
        if (!result) continue;
        if (result.status === 'rejected') await tx.store.put({ ...entry, error: result.error ?? 'Ditolak server' });
        else await tx.store.delete(entry.seq);
      }
      await tx.done;
    },
    async retry(seq: number) {
      const entry = (await db.get('outbox', seq)) as OutboxEntry | undefined;
      if (entry) await db.put('outbox', { seq: entry.seq, op: entry.op, userId: entry.userId });
    },
    /** Buang op yang ditolak lalu unduh ulang agar efek lokalnya ikut hilang. */
    async discard(seq: number) {
      const tx = write();
      await tx.objectStore('outbox').delete(seq);
      await tx.objectStore('meta').put(0, 'cursor');
      await tx.done;
    },
    cursor: async () => ((await db.get('meta', 'cursor')) as number | undefined) ?? 0,
    resetCursor: () => db.put('meta', 0, 'cursor'),

    async applyPull(res: PullResponse) {
      const tx = write();
      const pending = (await tx.objectStore('outbox').getAll()) as OutboxEntry[];
      if (res.balances) {
        // Unduhan awal: ganti semua data dengan snapshot server, lalu terapkan lagi antrean lokal.
        for (const c of [...COLLECTIONS, 'balances']) await tx.objectStore(c).clear();
        for (const c of COLLECTIONS) for (const doc of res[c]) await tx.objectStore(c).put(doc);
        for (const [productId, qty] of Object.entries(res.balances)) await tx.objectStore('balances').put(qty, productId);
        for (const e of pending) await applyLocal(tx, e.op);
      } else {
        // Data yang masih menunggu dikirim tidak ditimpa versi server.
        const waiting = new Set(pending.filter((e) => !e.error).map((e) => `${MASTER[e.op.type]}/${e.op.data.id}`));
        for (const c of COLLECTIONS) {
          for (const doc of res[c]) {
            if (c === 'movements') await addMovement(tx, doc as StockMovement);
            else if (!waiting.has(`${c}/${doc.id}`)) await tx.objectStore(c).put(doc);
          }
        }
      }
      await tx.objectStore('meta').put(res.cursor, 'cursor');
      await tx.done;
    },

    all: <T>(store: Collection | 'held') => db.getAll(store) as Promise<T[]>,
    async balances(): Promise<Record<string, number>> {
      const tx = db.transaction('balances');
      const [keys, values] = await Promise.all([tx.store.getAllKeys(), tx.store.getAll()]);
      return Object.fromEntries(keys.map((k, i) => [String(k), values[i] as number]));
    },
    hold: (held: HeldCart) => db.put('held', held),
    unhold: (id: string) => db.delete('held', id),

    meta: <T>(key: string) => db.get('meta', key) as Promise<T | undefined>,
    setMeta: (key: string, value: unknown) => db.put('meta', value, key),

    /** Nomor struk unik antar perangkat: KODE-YYYYMMDD-urutan. */
    async nextReceiptNo(now = new Date()): Promise<string> {
      const tx = db.transaction('meta', 'readwrite');
      let device = (await tx.store.get('device')) as string | undefined;
      if (!device) await tx.store.put((device = newId().slice(0, 4).toUpperCase()), 'device');
      const day = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
      const n = (((await tx.store.get(`receipt:${day}`)) as number | undefined) ?? 0) + 1;
      await tx.store.put(n, `receipt:${day}`);
      await tx.done;
      return `${device}-${day}-${String(n).padStart(4, '0')}`;
    },
  };
}

export interface HeldCart { id: string; label: string; lines: { productId: string; unitId: string; qty: number }[]; createdAt: number }
export type LocalStore = ReturnType<typeof createStore>;
