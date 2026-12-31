import { COLLECTIONS } from '@kasirin/shared';
import type { Collection, PullResponse } from '@kasirin/shared';
import type { Repository } from '../domain/ports.ts';

const DAY = 86_400_000;
// shortcut: unduhan awal hanya membawa 90 hari riwayat; tambah endpoint laporan server bila perlu lebih panjang.
const HISTORY_DAYS = 90;
const PAGE = 500;

const empty = () => Object.fromEntries(COLLECTIONS.map((c) => [c, [] as unknown[]])) as unknown as PullResponse;

export function pull(repo: Repository, cursor: number, now = Date.now()): PullResponse {
  const out = empty();
  const bag = out as unknown as Record<Collection, unknown[]>;
  if (cursor <= 0) {
    const since = now - HISTORY_DAYS * DAY;
    for (const c of COLLECTIONS) bag[c] = repo.list(c, c === 'debts' ? 0 : since);
    out.balances = repo.balances();
    out.cursor = repo.lastSeq();
    out.hasMore = false;
    return out;
  }
  const rows = repo.changesAfter(cursor, PAGE);
  const seen = new Set<string>();
  for (const row of rows) {
    const key = `${row.collection}/${row.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const doc = repo.get(row.collection, row.id);
    if (doc) bag[row.collection].push(doc);
  }
  out.cursor = rows.at(-1)?.seq ?? cursor;
  out.hasMore = rows.length === PAGE;
  return out;
}
