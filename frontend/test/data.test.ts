// Uji alur offline -> online memakai IndexedDB tiruan dan server backend sungguhan.
import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Product, Sale } from '@kasirin/shared';
import { createAuth } from '../../backend/src/application/auth.ts';
import { pinHasher, tokenSigner } from '../../backend/src/infrastructure/security/crypto.ts';
import { openDatabase } from '../../backend/src/infrastructure/sqlite/db.ts';
import { createRepository } from '../../backend/src/infrastructure/sqlite/repository.ts';
import { buildServer } from '../../backend/src/presentation/server.ts';
import { createApi } from '../src/data/api.ts';
import { login, tokenFor } from '../src/data/auth.ts';
import { openLocal } from '../src/data/db.ts';
import { createStore } from '../src/data/repo.ts';
import { sync } from '../src/data/sync.ts';
import { addLine, priceCart, settle } from '../src/domain/cart.ts';
import { createWedge, findByCode, searchProducts } from '../src/domain/scan.ts';
import { internalEan13, toCsv } from '../src/domain/report.ts';

async function startServer() {
  const repo = createRepository(openDatabase(':memory:'));
  const auth = createAuth(repo, pinHasher, tokenSigner('uji'));
  auth.createUser('boss', 'owner', '111111');
  const app = buildServer({ repo, auth });
  const url = await app.listen({ host: '127.0.0.1', port: 0 });
  return { repo, app, api: createApi(url) };
}

const product: Product = {
  id: randomUUID(), name: 'Mi Goreng', sku: 'MI1', categoryId: '', cost: 2000, minStock: 1, updatedAt: 1, deleted: false,
  units: [{ id: randomUUID(), name: 'pcs', factor: 1, price: 3000, barcode: '8991234', tiers: [] }],
};

function makeSale(userId: string, qty: number): Sale {
  const total = qty * 3000;
  return {
    id: randomUUID(), receiptNo: 'T-1', shiftId: '', userId, userName: 'boss', customerId: '',
    items: [{ id: randomUUID(), productId: product.id, unitId: product.units[0].id, name: product.name, unitName: 'pcs', factor: 1, qty, price: 3000, cost: 2000 }],
    discount: 0, total, payments: [{ id: randomUUID(), method: 'tunai', amount: total }], tendered: total, change: 0, createdAt: Date.now(),
  };
}

test('offline: transaksi masuk outbox; online: terkirim sekali walau respons hilang', async (t) => {
  const server = await startServer();
  t.after(() => server.app.close());
  const db = await openLocal(randomUUID());
  const store = createStore(db);
  const session = await login(db, server.api, 'boss', '111111');
  const ctx = { token: session.token, role: session.user.role, tokenFor: (id: string) => tokenFor(db, id) };
  const offline = createApi('http://127.0.0.1:1');

  // masuk lagi tanpa server memakai verifier lokal
  assert.equal((await login(db, offline, 'boss', '111111')).offline, true);
  await assert.rejects(login(db, offline, 'boss', '999999'), /PIN salah/);

  await store.commit('product', product, session.user.id);
  await store.commit('stock', { id: randomUUID(), productId: product.id, qty: 10, kind: 'restock', refId: '', note: '', createdAt: 1 }, session.user.id);
  await store.commit('sale', makeSale(session.user.id, 3), session.user.id);
  assert.equal((await store.balances())[product.id], 7);
  await assert.rejects(sync(store, offline, ctx));
  assert.equal((await store.outbox()).length, 3);

  // server menerima, tetapi respons hilang di jalan -> antrean tetap, lalu dikirim ulang
  const lossy = { ...server.api, push: async (token: string, ops: Parameters<typeof server.api.push>[1]) => { await server.api.push(token, ops); throw new TypeError('putus'); } };
  await assert.rejects(sync(store, lossy, ctx));
  assert.equal((await store.outbox()).length, 3);
  await sync(store, server.api, ctx);
  assert.equal((await store.outbox()).length, 0);
  assert.equal(server.repo.list('sales').length, 1);
  assert.equal(server.repo.balances()[product.id], 7);
  assert.equal((await store.balances())[product.id], 7);

  // tarik bertahap tidak menghitung mutasi yang sama dua kali
  await store.commit('sale', makeSale(session.user.id, 2), session.user.id);
  await sync(store, server.api, ctx);
  await sync(store, server.api, ctx);
  assert.equal((await store.balances())[product.id], 5);

  // perangkat baru mendapat saldo yang sama dari snapshot
  const other = createStore(await openLocal(randomUUID()));
  await sync(other, server.api, ctx);
  assert.equal((await other.balances())[product.id], 5);
  assert.equal((await other.all('sales')).length, 2);
});

test('op ditolak disimpan dengan alasan; dibuang lalu data lokal pulih', async (t) => {
  const server = await startServer();
  t.after(() => server.app.close());
  const db = await openLocal(randomUUID());
  const store = createStore(db);
  const session = await login(db, server.api, 'boss', '111111');
  const ctx = { token: session.token, role: session.user.role, tokenFor: async () => undefined };
  await store.commit('product', product, session.user.id);
  await sync(store, server.api, ctx);
  await store.commit('sale', { ...makeSale(session.user.id, 1), total: 999 }, session.user.id);
  await sync(store, server.api, ctx);
  const [failed] = await store.outbox();
  assert.match(failed.error!, /Total/);
  await store.discard(failed.seq);
  await sync(store, server.api, ctx);
  assert.equal((await store.all('sales')).length, 0);
  assert.equal((await store.balances())[product.id], undefined);
});

test('scanner HID dibedakan dari ketikan manusia', () => {
  const wedge = createWedge();
  const type = (text: string, gap: number, start: number) => {
    let time = start;
    for (const ch of text) wedge(ch, (time += gap));
    return wedge('Enter', time + gap);
  };
  assert.equal(type('8991234', 8, 0), '8991234');
  assert.equal(type('8991234', 200, 10_000), null);
  assert.equal(type('12', 8, 20_000), null);
});

test('keranjang: grosir, barcode, pencarian, dan sisa bayar jadi bon', () => {
  const wholesale: Product = { ...product, units: [{ ...product.units[0], tiers: [{ minQty: 10, price: 2800 }] }] };
  const map = new Map([[wholesale.id, wholesale]]);
  let cart = addLine([], wholesale.id, wholesale.units[0].id, 9);
  assert.equal(priceCart(cart, map).subtotal, 27_000);
  cart = addLine(cart, wholesale.id, wholesale.units[0].id);
  assert.equal(priceCart(cart, map).subtotal, 28_000);
  assert.equal(findByCode([wholesale], '8991234').length, 1);
  assert.equal(findByCode([wholesale], 'mi1')[0].unit.name, 'pcs');
  assert.equal(searchProducts([wholesale], 'goreng mi').length, 1);
  let n = 0;
  const id = () => `p${++n}`;
  assert.equal(typeof settle(10_000, { method: 'tunai', cash: 5_000, customerId: '' }, id), 'string');
  const split = settle(10_000, { method: 'tunai', cash: 5_000, customerId: 'c' }, id);
  assert.ok(typeof split !== 'string');
  assert.deepEqual(split.payments.map((p) => [p.method, p.amount]), [['tunai', 5_000], ['bon', 5_000]]);
});

test('CSV aman dari injeksi rumus dan EAN internal punya digit cek benar', () => {
  assert.equal(toCsv([['=HYPERLINK(1)', -5, 'a"b']]), `"'=HYPERLINK(1)","-5","a""b"`);
  const code = internalEan13(() => 0);
  assert.equal(code, '2000000000008');
});
