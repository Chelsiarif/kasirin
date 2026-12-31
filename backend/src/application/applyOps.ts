import { parseOp, saleEffects, ValidationError, voidEffects } from '@kasirin/shared';
import type { Op, OpResult } from '@kasirin/shared';
import { DomainError } from '../domain/errors.ts';
import type { Repository, User } from '../domain/ports.ts';

const forbidden = (message: string) => new DomainError('forbidden', message, 403);

/** Data master: last-write-wins per dokumen. Kasir hanya boleh membuat baru (kecuali pelanggan). */
function saveMaster(repo: Repository, actor: User, op: Extract<Op, { type: 'product' | 'category' | 'customer' | 'settings' }>, now: number) {
  const collection = ({ product: 'products', category: 'categories', customer: 'customers', settings: 'settings' } as const)[op.type];
  const existing = repo.get(collection, op.data.id);
  if (actor.role !== 'owner') {
    if (op.type === 'settings') throw forbidden('Hanya pemilik yang boleh mengubah pengaturan toko');
    if (existing && op.type !== 'customer') throw forbidden('Kasir tidak boleh mengubah data yang sudah ada');
    if (op.data && 'deleted' in op.data && op.data.deleted) throw forbidden('Hanya pemilik yang boleh menghapus');
  }
  if (existing && existing.updatedAt >= op.data.updatedAt) return repo.touch(collection, op.data.id);
  repo.save(collection, { ...op.data, updatedAt: Math.min(op.data.updatedAt, now) });
}

function apply(repo: Repository, actor: User, op: Op, now: number) {
  switch (op.type) {
    case 'product':
    case 'category':
    case 'customer':
    case 'settings':
      return saveMaster(repo, actor, op, now);
    case 'sale': {
      if (repo.get('sales', op.data.id)) return repo.touch('sales', op.data.id);
      const items = op.data.items.map((i) => ({ ...i, cost: i.cost || (repo.get('products', i.productId)?.cost ?? 0) * i.factor }));
      const sale = { ...op.data, items, userId: actor.id, userName: actor.name };
      repo.save('sales', sale);
      const effects = saleEffects(sale);
      for (const m of effects.movements) repo.save('movements', m);
      for (const d of effects.debts) repo.save('debts', d);
      return;
    }
    case 'void': {
      if (actor.role !== 'owner') throw forbidden('Hanya pemilik yang boleh membatalkan transaksi');
      if (repo.get('voids', op.data.id)) return repo.touch('voids', op.data.id);
      const sale = repo.get('sales', op.data.saleId);
      if (!sale) throw new DomainError('not_found', 'Transaksi yang dibatalkan tidak ditemukan', 404);
      const v = { ...op.data, userId: actor.id };
      repo.save('voids', v);
      const effects = voidEffects(sale, v);
      for (const m of effects.movements) repo.save('movements', m);
      for (const d of effects.debts) repo.save('debts', d);
      return;
    }
    case 'stock':
      if (op.data.kind === 'adjust' && actor.role !== 'owner') throw forbidden('Hanya pemilik yang boleh opname stok');
      return repo.save('movements', op.data);
    case 'debtPayment':
      return repo.save('debts', op.data);
    case 'shift': {
      const existing = repo.get('shifts', op.data.id);
      if (!existing) return repo.save('shifts', { ...op.data, userId: actor.id, userName: actor.name });
      // hanya boleh menutup sekali
      if (!existing.closedAt && op.data.closedAt) return repo.save('shifts', { ...existing, closedAt: op.data.closedAt, countedCash: op.data.countedCash });
      return repo.touch('shifts', op.data.id);
    }
    case 'cash':
      return repo.save('cash', { ...op.data, userId: actor.id });
  }
}

const isConstraintError = (e: unknown) => ((e as { errcode?: number }).errcode ?? 0) % 256 === 19;

/** Tiap op diproses dalam transaksinya sendiri; op ditolak tidak menghentikan yang lain. */
export function applyOps(repo: Repository, actor: User, ops: unknown[], now = Date.now()): OpResult[] {
  return ops.map((raw): OpResult => {
    const rawId = String((raw as { id?: unknown } | null)?.id ?? '');
    try {
      const op = parseOp(raw);
      return repo.transaction((): OpResult => {
        if (repo.hasOp(op.id)) return { id: op.id, status: 'duplicate' };
        apply(repo, actor, op, now);
        repo.addOp(op.id, op.type, actor.id, now);
        return { id: op.id, status: 'applied' };
      });
    } catch (e) {
      // Error tak terduga (mis. disk penuh) dilempar: klien akan mencoba lagi, data tidak dibuang.
      if (e instanceof ValidationError || e instanceof DomainError || isConstraintError(e)) {
        return { id: rawId, status: 'rejected', error: (e as Error).message };
      }
      throw e;
    }
  });
}
