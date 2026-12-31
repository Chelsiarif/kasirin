import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Op, PullResponse, Sale } from '@kasirin/shared';
import { createAuth } from '../src/application/auth.ts';
import { mirror } from '../src/application/mirror.ts';
import { pinHasher, tokenSigner } from '../src/infrastructure/security/crypto.ts';
import { openDatabase } from '../src/infrastructure/sqlite/db.ts';
import { createRepository } from '../src/infrastructure/sqlite/repository.ts';
import { buildServer } from '../src/presentation/server.ts';
import { resetOwnerPin } from '../src/resetPin.ts';

async function setup() {
  const db = openDatabase(':memory:');
  const repo = createRepository(db);
  const auth = createAuth(repo, pinHasher, tokenSigner('rahasia-uji'));
  auth.createUser('boss', 'owner', '111111');
  auth.createUser('kasir', 'cashier', '222222');
  const app = buildServer({ repo, auth });
  const login = async (name: string, pin: string) =>
    (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { name, pin } })).json().token as string;
  const owner = await login('boss', '111111');
  const cashier = await login('kasir', '222222');
  const push = async (token: string, ops: unknown[]) =>
    (await app.inject({ method: 'POST', url: '/api/sync/push', payload: { ops }, headers: { authorization: `Bearer ${token}` } })).json().results as { status: string; error?: string }[];
  const pullFrom = async (cursor: number) =>
    (await app.inject({ url: `/api/sync/pull?cursor=${cursor}`, headers: { authorization: `Bearer ${owner}` } })).json() as PullResponse;
  return { db, repo, app, auth, owner, cashier, push, pullFrom };
}

const productId = randomUUID();
const unitId = randomUUID();
const productOp = (price: number, updatedAt: number): Op => ({
  id: randomUUID(), type: 'product',
  data: { id: productId, name: 'Mi', sku: '', categoryId: '', cost: 2000, minStock: 5, updatedAt, deleted: false, units: [{ id: unitId, name: 'pcs', factor: 1, price, barcode: '123', tiers: [] }] },
});
const restock: Op = { id: randomUUID(), type: 'stock', data: { id: randomUUID(), productId, qty: 10, kind: 'restock', refId: '', note: '', createdAt: 1 } };
const sale: Sale = {
  id: randomUUID(), receiptNo: 'A-1', shiftId: '', userId: 'x', userName: 'palsu', customerId: '',
  items: [{ id: randomUUID(), productId, unitId, name: 'Mi', unitName: 'pcs', factor: 1, qty: 3, price: 3000, cost: 0 }],
  discount: 0, total: 9000, payments: [{ id: randomUUID(), method: 'tunai', amount: 9000 }], tendered: 10_000, change: 1000, createdAt: Date.now(),
};
const saleOp: Op = { id: randomUUID(), type: 'sale', data: sale };

test('kirim ulang tidak menggandakan transaksi maupun stok', async () => {
  const { repo, push, cashier } = await setup();
  const ops = [productOp(3000, 10), restock, saleOp];
  assert.deepEqual((await push(cashier, ops)).map((r) => r.status), ['applied', 'applied', 'applied']);
  assert.deepEqual((await push(cashier, ops)).map((r) => r.status), ['duplicate', 'duplicate', 'duplicate']);
  assert.equal(repo.list('sales').length, 1);
  assert.equal(repo.balances()[productId], 7);
  // identitas kasir & harga modal diisi server, bukan dipercaya dari klien
  assert.equal(repo.list('sales')[0].userName, 'kasir');
  assert.equal(repo.list('sales')[0].items[0].cost, 2000);
});

test('hak akses kasir ditegakkan server dan pembatalan pemilik mengembalikan stok', async () => {
  const { repo, push, owner, cashier } = await setup();
  await push(cashier, [productOp(3000, 10), restock, saleOp]);
  const voidOp = () => ({ id: randomUUID(), type: 'void', data: { saleId: sale.id, shiftId: '', userId: 'x', reason: 'salah', createdAt: 2 } });
  assert.equal((await push(cashier, [productOp(1, 99)]))[0].status, 'rejected');
  assert.equal((await push(cashier, [voidOp()]))[0].status, 'rejected');
  assert.equal((await push(owner, [voidOp()]))[0].status, 'applied');
  assert.equal((await push(owner, [voidOp()]))[0].status, 'applied');
  assert.equal(repo.balances()[productId], 10);
  assert.equal(repo.get('products', productId)!.units[0].price, 3000);
});

test('ledger tidak bisa diubah', async () => {
  const { db, push, owner } = await setup();
  await push(owner, [restock]);
  assert.throws(() => db.exec('UPDATE stock_movements SET qty = 999'), /append-only/);
  assert.throws(() => db.exec('DELETE FROM stock_movements'), /append-only/);
});

test('pull awal membawa saldo, lalu hanya perubahan; data master last-write-wins', async () => {
  const { repo, push, pullFrom, owner } = await setup();
  await push(owner, [productOp(3000, 100), restock]);
  const first = await pullFrom(0);
  assert.equal(first.balances![productId], 10);
  assert.equal(first.products.length, 1);
  await push(owner, [saleOp]);
  const next = await pullFrom(first.cursor);
  assert.equal(next.balances, undefined);
  assert.equal(next.movements[0].qty, -3);
  // tulisan lebih lama diabaikan, tetapi perangkat tetap dikirimi versi server
  await push(owner, [productOp(1, 50)]);
  const after = await pullFrom(next.cursor);
  assert.equal(after.products[0].units[0].price, 3000);
  assert.equal(repo.get('products', productId)!.units[0].price, 3000);
});

test('login: PIN salah ditolak lalu dikunci, tanpa token ditolak', async () => {
  const { app } = await setup();
  const attempt = async (pin: string) => (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { name: 'boss', pin } })).statusCode;
  for (let i = 0; i < 5; i++) assert.equal(await attempt('000000'), 401);
  assert.equal(await attempt('111111'), 429);
  assert.equal((await app.inject({ url: '/api/sync/pull' })).statusCode, 401);
  assert.equal((await app.inject({ url: '/api/sync/pull', headers: { authorization: 'Bearer a.b' } })).statusCode, 401);
});

test('cermin cloud: ID tetap, gagal diulang, tidak pernah memuat hash PIN', async () => {
  const { repo, push, owner } = await setup();
  await push(owner, [productOp(3000, 10), restock, saleOp]);
  const store = new Map<string, object>();
  await assert.rejects(mirror(repo, { write: async () => { throw new Error('offline'); } }, 't'));
  const cloud = { write: async (docs: { path: string; data: object }[]) => { for (const d of docs) store.set(d.path, d.data); } };
  await mirror(repo, cloud, 't');
  assert.ok(store.has(`stores/t/sales/${sale.id}`));
  assert.equal([...store.keys()].filter((k) => k.includes('/sales/')).length, 1);
  assert.ok(![...store.values()].some((v) => 'pinHash' in v));
  assert.equal(await mirror(repo, cloud, 't'), 0);
});

test('akun pemilik pertama: hanya dari komputer kasir dan hanya sekali', async () => {
  const repo = createRepository(openDatabase(':memory:'));
  const app = buildServer({ repo, auth: createAuth(repo, pinHasher, tokenSigner('uji')) });
  const create = (name: string, remoteAddress = '127.0.0.1') =>
    app.inject({ method: 'POST', url: '/api/setup', payload: { name, pin: '123456' }, remoteAddress });
  const state = async (remoteAddress = '127.0.0.1') => (await app.inject({ url: '/api/setup', remoteAddress })).json();
  assert.equal((await state()).needsSetup, true);
  assert.equal((await create('penyusup', '192.168.1.9')).statusCode, 403);
  const first = await create('Bu Sari');
  assert.equal(first.json().user.role, 'owner');
  assert.equal((await create('lain')).statusCode, 409);
  const added = await app.inject({ method: 'POST', url: '/api/users', payload: { name: 'Budi', pin: '222222', role: 'cashier' }, headers: { authorization: `Bearer ${first.json().token}` } });
  assert.equal(added.statusCode, 200);
  assert.deepEqual((await state()).accounts, [{ name: 'Bu Sari', role: 'owner' }]);
  assert.deepEqual((await state('192.168.1.9')).accounts, []);
});

test('reset PIN pemilik: PIN lama mati, isian salah tidak mengubah apa pun', async () => {
  const { repo, auth } = await setup();
  const run = (...answers: string[]) => resetOwnerPin(repo, auth, async () => answers.shift() ?? '', () => {});
  assert.equal(await run('333333', '444444'), false);
  assert.equal(await run('12', '12'), false);
  assert.equal(await run(), false);
  assert.equal(auth.login('boss', '111111').user.role, 'owner');
  assert.equal(await run('333333', '333333'), true);
  assert.throws(() => auth.login('boss', '111111'), /salah/);
  assert.equal(auth.login('boss', '333333').user.role, 'owner');
  assert.equal(auth.login('kasir', '222222').user.role, 'cashier');
});
