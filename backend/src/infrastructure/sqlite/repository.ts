import type { DatabaseSync, SQLInputValue, StatementSync } from 'node:sqlite';
import type { Collection, Payment, PriceTier, Product, ProductUnit, Sale, SaleItem } from '@kasirin/shared';
import type { Doc, Repository, User } from '../../domain/ports.ts';

type Row = Record<string, unknown>;

interface Table { table: string; cols: string[]; appendOnly?: boolean; since?: string }
const TABLES: Record<Collection, Table> = {
  products: { table: 'products', cols: ['id', 'name', 'sku', 'categoryId', 'cost', 'minStock', 'updatedAt', 'deleted'] },
  categories: { table: 'categories', cols: ['id', 'name', 'updatedAt', 'deleted'] },
  customers: { table: 'customers', cols: ['id', 'name', 'phone', 'updatedAt', 'deleted'] },
  settings: { table: 'settings', cols: ['id', 'name', 'address', 'footer', 'updatedAt'] },
  sales: { table: 'sales', cols: ['id', 'receiptNo', 'shiftId', 'userId', 'userName', 'customerId', 'discount', 'total', 'tendered', 'change', 'createdAt'], appendOnly: true, since: 'created_at' },
  voids: { table: 'voids', cols: ['id', 'saleId', 'shiftId', 'userId', 'reason', 'createdAt'], appendOnly: true, since: 'created_at' },
  movements: { table: 'stock_movements', cols: ['id', 'productId', 'qty', 'kind', 'refId', 'note', 'createdAt'], appendOnly: true, since: 'created_at' },
  debts: { table: 'debt_entries', cols: ['id', 'customerId', 'amount', 'method', 'shiftId', 'refId', 'createdAt'], appendOnly: true, since: 'created_at' },
  shifts: { table: 'shifts', cols: ['id', 'userId', 'userName', 'openedAt', 'openingCash', 'closedAt', 'countedCash'], since: 'opened_at' },
  cash: { table: 'cash_movements', cols: ['id', 'shiftId', 'amount', 'note', 'userId', 'createdAt'], appendOnly: true, since: 'created_at' },
};

const snake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const camel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const BOOLEANS = new Set(['deleted', 'active']);

const fromRow = <T>(row: Row): T =>
  Object.fromEntries(Object.entries(row).map(([k, v]) => [camel(k), BOOLEANS.has(k) ? Boolean(v) : v])) as T;
const value = (v: unknown) => (typeof v === 'boolean' ? Number(v) : v) as SQLInputValue;

export function createRepository(db: DatabaseSync): Repository {
  const cache = new Map<string, StatementSync>();
  const q = (sql: string) => {
    let s = cache.get(sql);
    if (!s) cache.set(sql, (s = db.prepare(sql)));
    return s;
  };

  function insert(table: string, cols: string[], doc: object, upsert = false) {
    const names = cols.map((c) => `"${snake(c)}"`);
    let sql = `INSERT INTO ${table} (${names.join(',')}) VALUES (${cols.map(() => '?').join(',')})`;
    if (upsert) sql += ` ON CONFLICT(id) DO UPDATE SET ${names.slice(1).map((n) => `${n}=excluded.${n}`).join(',')}`;
    q(sql).run(...cols.map((c) => value((doc as Row)[c])));
  }

  function hydrate(collection: Collection, row: Row) {
    const doc = fromRow<Row>(row);
    if (collection === 'products') {
      const units = q('SELECT id,name,factor,price,barcode FROM product_units WHERE product_id=? ORDER BY position').all(doc.id as string) as Row[];
      doc.units = units.map((u): ProductUnit => ({
        ...fromRow<ProductUnit>(u),
        tiers: (q('SELECT min_qty,price FROM price_tiers WHERE unit_id=? ORDER BY min_qty').all(u.id as string) as Row[]).map((t) => fromRow<PriceTier>(t)),
      }));
    }
    if (collection === 'sales') {
      doc.items = (q('SELECT id,product_id,unit_id,name,unit_name,factor,qty,price,cost FROM sale_items WHERE sale_id=? ORDER BY rowid').all(doc.id as string) as Row[]).map((r) => fromRow<SaleItem>(r));
      doc.payments = (q('SELECT id,method,amount FROM payments WHERE sale_id=? ORDER BY rowid').all(doc.id as string) as Row[]).map((r) => fromRow<Payment>(r));
    }
    return doc;
  }

  const logChange = (collection: Collection, id: string) => void q('INSERT INTO changes (collection, entity_id) VALUES (?,?)').run(collection, id);
  const user = (row: unknown) => (row ? fromRow<User>(row as Row) : undefined);
  let depth = 0;

  return {
    transaction(fn) {
      if (depth) return fn();
      db.exec('BEGIN IMMEDIATE');
      depth++;
      try {
        const out = fn();
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      } finally {
        depth--;
      }
    },
    hasOp: (id) => Boolean(q('SELECT 1 FROM sync_ops WHERE idempotency_key=?').get(id)),
    addOp: (id, type, userId, at) => void q('INSERT INTO sync_ops VALUES (?,?,?,?)').run(id, type, userId, at),

    get<K extends Collection>(collection: K, id: string) {
      const row = q(`SELECT * FROM ${TABLES[collection].table} WHERE id=?`).get(id) as Row | undefined;
      return row && (hydrate(collection, row) as unknown as Doc<K>);
    },
    save<K extends Collection>(collection: K, doc: Doc<K>) {
      const t = TABLES[collection];
      insert(t.table, t.cols, doc, !t.appendOnly);
      if (collection === 'products') {
        const p = doc as Product;
        q('DELETE FROM product_units WHERE product_id=?').run(p.id);
        p.units.forEach((u, position) => {
          insert('product_units', ['id', 'productId', 'position', 'name', 'factor', 'price', 'barcode'], { ...u, productId: p.id, position });
          for (const tier of u.tiers) insert('price_tiers', ['unitId', 'minQty', 'price'], { ...tier, unitId: u.id });
        });
      }
      if (collection === 'sales') {
        const s = doc as Sale;
        for (const item of s.items) insert('sale_items', ['id', 'saleId', 'productId', 'unitId', 'name', 'unitName', 'factor', 'qty', 'price', 'cost'], { ...item, saleId: s.id });
        for (const p of s.payments) insert('payments', ['id', 'saleId', 'method', 'amount'], { ...p, saleId: s.id });
      }
      logChange(collection, doc.id);
    },
    touch: logChange,
    list<K extends Collection>(collection: K, sinceCreatedAt = 0) {
      const t = TABLES[collection];
      const rows = (t.since && sinceCreatedAt
        ? q(`SELECT * FROM ${t.table} WHERE ${t.since} >= ?`).all(sinceCreatedAt)
        : q(`SELECT * FROM ${t.table}`).all()) as Row[];
      return rows.map((r) => hydrate(collection, r) as unknown as Doc<K>);
    },
    balances: () =>
      Object.fromEntries((q('SELECT product_id, SUM(qty) AS total FROM stock_movements GROUP BY product_id').all() as { product_id: string; total: number }[]).map((r) => [r.product_id, r.total])),
    changesAfter: (seq, limit) =>
      (q('SELECT seq, collection, entity_id AS id FROM changes WHERE seq > ? ORDER BY seq LIMIT ?').all(seq, limit) as Row[]).map((r) => ({ seq: r.seq as number, collection: r.collection as Collection, id: r.id as string })),
    lastSeq: () => (q('SELECT COALESCE(MAX(seq),0) AS seq FROM changes').get() as { seq: number }).seq,

    userById: (id) => user(q('SELECT * FROM users WHERE id=?').get(id)),
    userByName: (name) => user(q('SELECT * FROM users WHERE name=?').get(name)),
    users: () => (q('SELECT * FROM users ORDER BY name').all() as Row[]).map((r) => fromRow<User>(r)),
    saveUser: (u) => insert('users', ['id', 'name', 'role', 'pinHash', 'active', 'updatedAt'], u, true),

    getMeta: (key) => (q('SELECT value FROM meta WHERE key=?').get(key) as { value: string } | undefined)?.value,
    setMeta: (key, v) => void q('INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, v),
  };
}
