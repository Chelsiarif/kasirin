// Cermin satu arah SQL -> cloud. Semua tulisan memakai "set" dengan ID tetap, jadi aman diulang.
import { summarize } from '@kasirin/shared';
import type { Sale } from '@kasirin/shared';
import type { CloudMirror, Repository } from '../domain/ports.ts';

export const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function reportDocs(repo: Repository, days: Set<string>, storeId: string, stockChanged: boolean) {
  const docs: { path: string; data: object }[] = [];
  if (days.size) {
    const voided = new Set(repo.list('voids').map((v) => v.saleId));
    const byDay = new Map<string, Sale[]>();
    // Hanya baca penjualan sejak hari terlama yang berubah (waktu lokal server).
    for (const sale of repo.list('sales', Date.parse(`${[...days].sort()[0]}T00:00:00`))) {
      const key = dayKey(sale.createdAt);
      if (days.has(key)) byDay.set(key, [...(byDay.get(key) ?? []), sale]);
    }
    for (const day of days) {
      const s = summarize(byDay.get(day) ?? [], voided);
      docs.push({ path: `stores/${storeId}/dailySummaries/${day}`, data: { date: day, count: s.count, revenue: s.revenue, profit: s.profit, byMethod: s.byMethod } });
    }
  }
  if (stockChanged) {
    const balances = repo.balances();
    const low = repo.list('products')
      .filter((p) => !p.deleted && (balances[p.id] ?? 0) <= p.minStock)
      .map((p) => ({ id: p.id, name: p.name, stock: balances[p.id] ?? 0, minStock: p.minStock, unit: p.units[0].name }));
    docs.push({ path: `stores/${storeId}/meta/lowStock`, data: { items: low.slice(0, 500) } });
  }
  return docs;
}

export async function mirror(repo: Repository, cloud: CloudMirror, storeId: string): Promise<number> {
  let total = 0;
  for (;;) {
    const cursor = Number(repo.getMeta('cloudCursor') ?? 0);
    const rows = repo.changesAfter(cursor, 200);
    if (!rows.length) return total;
    const docs: { path: string; data: object }[] = [];
    const days = new Set<string>();
    for (const row of new Map(rows.map((r) => [`${r.collection}/${r.id}`, r])).values()) {
      const data = repo.get(row.collection, row.id);
      if (!data) continue;
      docs.push({ path: `stores/${storeId}/${row.collection}/${row.id}`, data });
      if (row.collection === 'sales') days.add(dayKey((data as Sale).createdAt));
      if (row.collection === 'voids') {
        const sale = repo.get('sales', (data as { saleId: string }).saleId);
        if (sale) days.add(dayKey(sale.createdAt));
      }
    }
    const stockChanged = rows.some((r) => r.collection === 'movements' || r.collection === 'products');
    await cloud.write([...docs, ...reportDocs(repo, days, storeId, stockChanged)]);
    // Kursor maju hanya setelah cloud menerima: kalau gagal, diulang utuh.
    repo.setMeta('cloudCursor', String(rows[rows.length - 1].seq));
    total += rows.length;
  }
}
