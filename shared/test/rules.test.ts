import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOp, shiftCash, summarize, unitPrice, voidEffects, saleEffects } from '../src/index.ts';
import type { Sale } from '../src/index.ts';

const sale: Sale = {
  id: 's1', receiptNo: 'A-1', shiftId: 'sh', userId: 'u', userName: 'U', customerId: 'c',
  items: [{ id: 'i1', productId: 'p', unitId: 'un', name: 'Mi', unitName: 'dus', factor: 40, qty: 2, price: 100_000, cost: 90_000 }],
  discount: 5_000, total: 195_000,
  payments: [{ id: 'pay1', method: 'tunai', amount: 150_000 }, { id: 'pay2', method: 'bon', amount: 45_000 }],
  tendered: 200_000, change: 50_000, createdAt: 1,
};

test('harga grosir memakai tier tertinggi yang terpenuhi', () => {
  const unit = { id: 'u', name: 'pcs', factor: 1, price: 1000, barcode: '', tiers: [{ minQty: 10, price: 900 }, { minQty: 5, price: 950 }] };
  assert.equal(unitPrice(unit, 4), 1000);
  assert.equal(unitPrice(unit, 5), 950);
  assert.equal(unitPrice(unit, 12), 900);
});

test('efek penjualan dan pembatalan saling meniadakan', () => {
  const sold = saleEffects(sale);
  const back = voidEffects(sale, { id: 'void-s1', saleId: 's1', shiftId: 'sh', userId: 'u', reason: 'x', createdAt: 2 });
  assert.equal(sold.movements[0].qty, -80);
  assert.equal(sold.movements[0].qty + back.movements[0].qty, 0);
  assert.equal(sold.debts[0].amount + back.debts[0].amount, 0);
});

test('laporan mengabaikan transaksi batal dan menghitung laba', () => {
  const s = summarize([sale], new Set());
  assert.equal(s.revenue, 195_000);
  assert.equal(s.profit, 15_000);
  assert.equal(s.byMethod.bon, 45_000);
  assert.equal(summarize([sale], new Set(['s1'])).count, 0);
});

test('uang shift = modal + tunai - batal + bayar bon + kas', () => {
  const shift = { id: 'sh', userId: 'u', userName: 'U', openedAt: 0, openingCash: 100_000, closedAt: 0, countedCash: 0 };
  const r = shiftCash(shift, {
    sales: [sale], voids: [],
    debts: [{ id: 'd', customerId: 'c', amount: -20_000, method: 'tunai', shiftId: 'sh', refId: '', createdAt: 1 }],
    cash: [{ id: 'k', shiftId: 'sh', amount: -10_000, note: 'es', userId: 'u', createdAt: 1 }],
  });
  assert.equal(r.expected, 260_000);
});

test('parseOp menolak total yang dimanipulasi dan membuang field asing', () => {
  assert.throws(() => parseOp({ id: 'op1', type: 'sale', data: { ...sale, total: 1 } }), /Total/);
  assert.throws(() => parseOp({ id: 'op1', type: 'hack', data: {} }), /tidak dikenal/);
  const ok = parseOp({ id: 'op1', type: 'sale', data: { ...sale, evil: true } });
  assert.ok(!('evil' in ok.data));
});
