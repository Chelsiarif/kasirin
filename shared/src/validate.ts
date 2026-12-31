// Validasi batas kepercayaan: setiap op dibangun ulang hanya dari field yang dikenal.
import { paidBy, subtotalOf } from './rules.ts';
import type { Category, Customer, Op, PayMethod, Product, Sale, StoreSettings } from './types.ts';
import { PAY_METHODS } from './types.ts';

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

const fail = (message: string): never => { throw new ValidationError(message); };

type Obj = Record<string, unknown>;
const obj = (v: unknown, name = 'data'): Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : fail(`${name} tidak valid`);

function str(v: unknown, name: string, max = 200, min = 0): string {
  if (typeof v !== 'string') return fail(`${name} harus teks`);
  const s = v.trim();
  return s.length >= min && s.length <= max ? s : fail(`${name} harus ${min}-${max} karakter`);
}
function int(v: unknown, name: string, min = 0, max = 1e14): number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max ? v : fail(`${name} tidak valid`);
}
function id(v: unknown, name = 'id'): string {
  return typeof v === 'string' && /^[A-Za-z0-9-]{1,80}$/.test(v) ? v : fail(`${name} tidak valid`);
}
const optId = (v: unknown, name: string) => (v === '' ? '' : id(v, name));
const bool = (v: unknown, name: string) => (typeof v === 'boolean' ? v : fail(`${name} tidak valid`));
const arr = (v: unknown, name: string, max: number, min = 0): Obj[] =>
  Array.isArray(v) && v.length >= min && v.length <= max ? v.map((x) => obj(x, name)) : fail(`${name} tidak valid`);
const MONEY = 1e12;
const money = (v: unknown, name: string) => int(v, name, 0, MONEY);
const method = (v: unknown): PayMethod => (PAY_METHODS.includes(v as PayMethod) ? (v as PayMethod) : fail('Metode bayar tidak valid'));

export function parseProduct(v: unknown): Product {
  const d = obj(v);
  const units = arr(d.units, 'Satuan', 20, 1).map((u) => ({
    id: id(u.id),
    name: str(u.name, 'Nama satuan', 30, 1),
    factor: int(u.factor, 'Isi satuan', 1, 1e6),
    price: money(u.price, 'Harga'),
    barcode: str(u.barcode, 'Barcode', 64),
    tiers: arr(u.tiers, 'Grosir', 10).map((t) => ({
      minQty: int(t.minQty, 'Minimal grosir', 2, 1e6),
      price: money(t.price, 'Harga grosir'),
    })),
  }));
  if (units[0].factor !== 1) fail('Satuan pertama harus satuan dasar (isi 1)');
  return {
    id: id(d.id), name: str(d.name, 'Nama barang', 120, 1), sku: str(d.sku, 'SKU', 64),
    categoryId: optId(d.categoryId, 'Kategori'), cost: money(d.cost, 'Harga modal'),
    minStock: int(d.minStock, 'Stok minimum', 0, 1e9), units,
    updatedAt: int(d.updatedAt, 'updatedAt'), deleted: bool(d.deleted, 'deleted'),
  };
}

const parseCategory = (v: unknown): Category => {
  const d = obj(v);
  return { id: id(d.id), name: str(d.name, 'Nama kategori', 60, 1), updatedAt: int(d.updatedAt, 'updatedAt'), deleted: bool(d.deleted, 'deleted') };
};
const parseCustomer = (v: unknown): Customer => {
  const d = obj(v);
  return { id: id(d.id), name: str(d.name, 'Nama pelanggan', 80, 1), phone: str(d.phone, 'Telepon', 30), updatedAt: int(d.updatedAt, 'updatedAt'), deleted: bool(d.deleted, 'deleted') };
};
const parseSettings = (v: unknown): StoreSettings => {
  const d = obj(v);
  return { id: 'store', name: str(d.name, 'Nama toko', 60, 1), address: str(d.address, 'Alamat', 200), footer: str(d.footer, 'Catatan struk', 200), updatedAt: int(d.updatedAt, 'updatedAt') };
};

export function parseSale(v: unknown): Sale {
  const d = obj(v);
  const items = arr(d.items, 'Barang', 200, 1).map((i) => ({
    id: id(i.id), productId: id(i.productId), unitId: id(i.unitId),
    name: str(i.name, 'Nama', 120, 1), unitName: str(i.unitName, 'Satuan', 30, 1),
    factor: int(i.factor, 'Isi', 1, 1e6), qty: int(i.qty, 'Jumlah', 1, 1e6),
    price: money(i.price, 'Harga'), cost: money(i.cost, 'Modal'),
  }));
  const payments = arr(d.payments, 'Pembayaran', 4, 1).map((p) => ({
    id: id(p.id), method: method(p.method), amount: money(p.amount, 'Nominal bayar'),
  }));
  const sale: Sale = {
    id: id(d.id), receiptNo: str(d.receiptNo, 'No struk', 40, 1), shiftId: optId(d.shiftId, 'Shift'),
    userId: id(d.userId), userName: str(d.userName, 'Kasir', 60), customerId: optId(d.customerId, 'Pelanggan'),
    items, discount: money(d.discount, 'Diskon'), total: money(d.total, 'Total'), payments,
    tendered: money(d.tendered, 'Uang diterima'), change: money(d.change, 'Kembalian'),
    createdAt: int(d.createdAt, 'createdAt'),
  };
  const subtotal = subtotalOf(items);
  if (sale.discount > subtotal || subtotal - sale.discount !== sale.total) fail('Total tidak sesuai dengan barang');
  if (payments.reduce((s, p) => s + p.amount, 0) !== sale.total) fail('Jumlah pembayaran tidak sama dengan total');
  const cash = paidBy(sale, 'tunai');
  if (sale.tendered < cash || sale.change !== sale.tendered - cash) fail('Uang diterima / kembalian tidak sesuai');
  if (paidBy(sale, 'bon') > 0 && !sale.customerId) fail('Bon harus memakai nama pelanggan');
  return sale;
}

export function parseOp(raw: unknown): Op {
  const o = obj(raw, 'Operasi');
  const opId = id(o.id, 'Idempotency key');
  const d = obj(o.data);
  switch (o.type) {
    case 'product': return { id: opId, type: 'product', data: parseProduct(d) };
    case 'category': return { id: opId, type: 'category', data: parseCategory(d) };
    case 'customer': return { id: opId, type: 'customer', data: parseCustomer(d) };
    case 'settings': return { id: opId, type: 'settings', data: parseSettings(d) };
    case 'sale': return { id: opId, type: 'sale', data: parseSale(d) };
    case 'void': {
      const saleId = id(d.saleId);
      return { id: opId, type: 'void', data: { id: `void-${saleId}`, saleId, shiftId: optId(d.shiftId, 'Shift'), userId: id(d.userId), reason: str(d.reason, 'Alasan', 200, 1), createdAt: int(d.createdAt, 'createdAt') } };
    }
    case 'stock': {
      const kind = d.kind === 'restock' || d.kind === 'adjust' ? d.kind : fail('Jenis stok tidak valid');
      const qty = int(d.qty, 'Jumlah stok', kind === 'restock' ? 1 : -1e9, 1e9);
      if (qty === 0) fail('Jumlah stok tidak boleh nol');
      return { id: opId, type: 'stock', data: { id: id(d.id), productId: id(d.productId), qty, kind, refId: '', note: str(d.note, 'Catatan', 200), createdAt: int(d.createdAt, 'createdAt') } };
    }
    case 'debtPayment': {
      const m = method(d.method);
      if (m === 'bon') fail('Bayar bon tidak boleh memakai bon');
      return { id: opId, type: 'debtPayment', data: { id: id(d.id), customerId: id(d.customerId), amount: int(d.amount, 'Nominal', -MONEY, -1), method: m, shiftId: optId(d.shiftId, 'Shift'), refId: '', createdAt: int(d.createdAt, 'createdAt') } };
    }
    case 'shift':
      return { id: opId, type: 'shift', data: { id: id(d.id), userId: id(d.userId), userName: str(d.userName, 'Kasir', 60), openedAt: int(d.openedAt, 'openedAt'), openingCash: money(d.openingCash, 'Modal awal'), closedAt: int(d.closedAt, 'closedAt'), countedCash: money(d.countedCash, 'Uang dihitung') } };
    case 'cash': {
      const amount = int(d.amount, 'Nominal', -MONEY, MONEY);
      if (amount === 0) fail('Nominal tidak boleh nol');
      return { id: opId, type: 'cash', data: { id: id(d.id), shiftId: id(d.shiftId), amount, note: str(d.note, 'Keterangan', 200, 1), userId: id(d.userId), createdAt: int(d.createdAt, 'createdAt') } };
    }
    default:
      return fail('Jenis operasi tidak dikenal');
  }
}
