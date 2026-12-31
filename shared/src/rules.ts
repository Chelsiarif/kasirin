import type {
  CashMovement, DebtEntry, PayMethod, ProductUnit, Sale, Shift, StockMovement, Void,
} from './types.ts';

/** Harga per satuan setelah aturan grosir (tier dengan minQty tertinggi yang terpenuhi). */
export function unitPrice(unit: ProductUnit, qty: number): number {
  let price = unit.price;
  let best = 0;
  for (const t of unit.tiers) {
    if (qty >= t.minQty && t.minQty > best) { best = t.minQty; price = t.price; }
  }
  return price;
}

export const subtotalOf = (items: { qty: number; price: number }[]) => items.reduce((s, i) => s + i.qty * i.price, 0);

export const paidBy = (sale: Sale, method: PayMethod) =>
  sale.payments.reduce((s, p) => (p.method === method ? s + p.amount : s), 0);

/** Efek ledger sebuah penjualan. ID deterministik: client & server menghasilkan baris yang sama. */
export function saleEffects(sale: Sale): { movements: StockMovement[]; debts: DebtEntry[] } {
  return {
    movements: sale.items.map((i) => ({
      id: i.id, productId: i.productId, qty: -i.qty * i.factor, kind: 'sale' as const,
      refId: sale.id, note: sale.receiptNo, createdAt: sale.createdAt,
    })),
    debts: sale.payments.filter((p) => p.method === 'bon' && p.amount > 0).map((p) => ({
      id: p.id, customerId: sale.customerId, amount: p.amount, method: '' as const,
      shiftId: sale.shiftId, refId: sale.id, createdAt: sale.createdAt,
    })),
  };
}

/** Pembatalan tidak menghapus apa pun: hanya menambah baris pembalik. */
export function voidEffects(sale: Sale, v: Void): { movements: StockMovement[]; debts: DebtEntry[] } {
  const e = saleEffects(sale);
  return {
    movements: e.movements.map((m) => ({ ...m, id: `void-${m.id}`, qty: -m.qty, kind: 'void' as const, createdAt: v.createdAt })),
    debts: e.debts.map((d) => ({ ...d, id: `void-${d.id}`, amount: -d.amount, shiftId: v.shiftId, createdAt: v.createdAt })),
  };
}

export interface Summary {
  count: number; revenue: number; profit: number;
  byMethod: Record<PayMethod, number>;
  top: { productId: string; name: string; qty: number; revenue: number }[];
}

export function summarize(sales: Sale[], voidedSaleIds: Set<string>): Summary {
  const out: Summary = { count: 0, revenue: 0, profit: 0, byMethod: { tunai: 0, qris: 0, transfer: 0, bon: 0 }, top: [] };
  const top = new Map<string, Summary['top'][number]>();
  for (const sale of sales) {
    if (voidedSaleIds.has(sale.id)) continue;
    out.count++;
    out.revenue += sale.total;
    out.profit += sale.total - sale.items.reduce((s, i) => s + i.qty * i.cost, 0);
    for (const p of sale.payments) out.byMethod[p.method] += p.amount;
    for (const i of sale.items) {
      const row = top.get(i.productId) ?? { productId: i.productId, name: i.name, qty: 0, revenue: 0 };
      row.qty += i.qty * i.factor;
      row.revenue += i.qty * i.price;
      top.set(i.productId, row);
    }
  }
  out.top = [...top.values()].sort((a, b) => b.revenue - a.revenue);
  return out;
}

export function shiftCash(
  shift: Shift,
  data: { sales: Sale[]; voids: Void[]; debts: DebtEntry[]; cash: CashMovement[] },
) {
  const byId = new Map(data.sales.map((s) => [s.id, s]));
  let sold = 0, refunded = 0, debtPaid = 0, inOut = 0;
  for (const s of data.sales) if (s.shiftId === shift.id) sold += paidBy(s, 'tunai');
  for (const v of data.voids) {
    const s = byId.get(v.saleId);
    if (s && v.shiftId === shift.id) refunded += paidBy(s, 'tunai');
  }
  for (const d of data.debts) if (d.shiftId === shift.id && d.method === 'tunai' && d.amount < 0) debtPaid -= d.amount;
  for (const c of data.cash) if (c.shiftId === shift.id) inOut += c.amount;
  return { sold, refunded, debtPaid, inOut, expected: shift.openingCash + sold - refunded + debtPaid + inOut };
}
