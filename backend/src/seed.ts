// npm run seed            -> akun pemilik & kasir
// npm run seed -- --demo  -> ditambah contoh barang, stok, pelanggan
import { randomInt, randomUUID } from 'node:crypto';
import type { Op, ProductUnit } from '@kasirin/shared';
import { applyOps } from './application/applyOps.ts';
import { createAuth } from './application/auth.ts';
import { config } from './config.ts';
import { loadSecret, pinHasher, tokenSigner } from './infrastructure/security/crypto.ts';
import { openDatabase } from './infrastructure/sqlite/db.ts';
import { createRepository } from './infrastructure/sqlite/repository.ts';

const repo = createRepository(openDatabase(config.dbPath));
const auth = createAuth(repo, pinHasher, tokenSigner(loadSecret(config.sessionSecret, config.secretFile)));

for (const [name, role, envPin] of [['pemilik', 'owner', process.env.SEED_OWNER_PIN], ['kasir', 'cashier', process.env.SEED_CASHIER_PIN]] as const) {
  if (repo.userByName(name)) continue;
  const pin = envPin || String(randomInt(0, 1_000_000)).padStart(6, '0');
  auth.createUser(name, role, pin);
  console.log(envPin ? `Akun "${name}" dibuat (PIN dari .env)` : `Akun "${name}" dibuat, PIN: ${pin}  <- catat, hanya tampil sekali`);
}

if (process.argv.includes('--demo') && !repo.list('products').length) {
  const owner = repo.userByName('pemilik')!;
  const now = Date.now();
  const ean13 = (body: string) => body + ((10 - ([...body].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0) % 10)) % 10);
  const ops: Op[] = [];
  const op = <T extends Op['type']>(type: T, data: Extract<Op, { type: T }>['data']) => ops.push({ id: randomUUID(), type, data } as Op);
  const category = (name: string) => {
    const id = randomUUID();
    op('category', { id, name, updatedAt: now, deleted: false });
    return id;
  };
  const food = category('Makanan');
  const drink = category('Minuman');
  const basics = category('Sembako');

  op('settings', { id: 'store', name: 'Warung Kasirin', address: 'Jl. Contoh No. 1', footer: 'Terima kasih sudah berbelanja', updatedAt: now });

  let n = 0;
  const product = (name: string, categoryId: string, cost: number, price: number, stock: number, extra: Omit<ProductUnit, 'id'>[] = [], unit = 'pcs') => {
    const id = randomUUID();
    const barcode = ean13(`89900000${String(++n).padStart(4, '0')}`);
    op('product', {
      id, name, sku: `BRG${String(n).padStart(3, '0')}`, categoryId, cost, minStock: 10, updatedAt: now, deleted: false,
      units: [{ id: randomUUID(), name: unit, factor: 1, price, barcode, tiers: [] }, ...extra.map((u) => ({ ...u, id: randomUUID() }))],
    });
    op('stock', { id: randomUUID(), productId: id, qty: stock, kind: 'restock', refId: '', note: 'Stok awal', createdAt: now });
  };
  product('Mi Instan Goreng', food, 2700, 3500, 200, [{ name: 'dus', factor: 40, price: 128_000, barcode: ean13('899000009001'), tiers: [] }]);
  product('Biskuit Kelapa 300g', food, 8200, 10_000, 24);
  product('Keripik Singkong 80g', food, 4000, 5500, 8);
  product('Air Mineral 600ml', drink, 2200, 4000, 96, [{ name: 'dus', factor: 24, price: 68_000, barcode: ean13('899000009002'), tiers: [] }]);
  product('Teh Botol 350ml', drink, 3200, 4500, 48);
  product('Kopi Sachet', drink, 1200, 1500, 150, [{ name: 'renteng', factor: 10, price: 13_500, barcode: '', tiers: [] }]);
  product('Beras Premium 1kg', basics, 13_500, 15_500, 60, [], 'kg');
  product('Gula Pasir 1kg', basics, 15_500, 17_500, 30, [], 'kg');
  product('Minyak Goreng 1L', basics, 16_500, 19_000, 36);
  product('Telur Ayam', basics, 1800, 2200, 90, [{ name: 'kg (16 butir)', factor: 16, price: 31_000, barcode: '', tiers: [] }], 'butir');
  product('Sabun Mandi Batang', basics, 3000, 4000, 5);
  product('Korek Api Gas', basics, 1800, 3000, 40);

  for (const name of ['Bu Sari', 'Pak Budi']) op('customer', { id: randomUUID(), name, phone: '', updatedAt: now, deleted: false });

  const failed = applyOps(repo, owner, ops).filter((r) => r.status === 'rejected');
  if (failed.length) throw new Error(`Seed gagal: ${failed[0].error}`);
  console.log('Data contoh ditambahkan.');
}
