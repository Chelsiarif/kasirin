import type { Role } from '@kasirin/shared';
import { ApiError } from './api.ts';
import type { Api } from './api.ts';
import type { LocalStore, OutboxEntry } from './repo.ts';

const BATCH = 50;

export interface SyncContext { token: string; role: Role; tokenFor: (userId: string) => Promise<string | undefined> }

/** Kirim antrean (urut, idempoten) lalu tarik perubahan. Melempar bila gagal; antrean tetap utuh. */
export async function sync(store: LocalStore, api: Api, ctx: SyncContext): Promise<void> {
  for (;;) {
    const waiting = (await store.outbox()).filter((e) => !e.error);
    if (!waiting.length) break;
    // Satu batch hanya berisi op dari satu pengguna agar dikirim dengan sesi pembuatnya.
    const batch: OutboxEntry[] = [];
    for (const e of waiting) {
      if (e.userId !== waiting[0].userId || batch.length === BATCH) break;
      batch.push(e);
    }
    const token = (await ctx.tokenFor(batch[0].userId)) ?? ctx.token;
    const ops = batch.map((e) => e.op);
    const results = await api.push(token, ops).catch((error: unknown) => {
      // Sesi pembuat sudah tidak berlaku: pemilik boleh mengirimkannya.
      if (error instanceof ApiError && error.status === 401 && token !== ctx.token && ctx.role === 'owner') return api.push(ctx.token, ops);
      throw error;
    });
    const byId = new Map(results.map((r) => [r.id, r]));
    if (!batch.some((e) => byId.has(e.op.id))) throw new Error('Respons sinkronisasi tidak lengkap');
    await store.settle(batch.map((entry) => ({ entry, result: byId.get(entry.op.id) })));
  }
  for (let more = true; more; ) {
    const res = await api.pull(ctx.token, await store.cursor());
    await store.applyPull(res);
    more = res.hasMore;
  }
}
