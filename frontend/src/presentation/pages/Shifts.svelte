<script lang="ts">
  import { shiftCash } from '@kasirin/shared';
  import type { CashMovement, DebtEntry, Sale, Shift, Void } from '@kasirin/shared';
  import Num from '../components/Num.svelte';
  import { rp, uuid, waktu } from '../format.ts';
  import { auth, data, refresh, save, store, toast, ui } from '../state.svelte.ts';

  let records = $state.raw<{ sales: Sale[]; voids: Void[]; debts: DebtEntry[]; cash: CashMovement[] }>({ sales: [], voids: [], debts: [], cash: [] });
  let shifts = $state.raw<Shift[]>([]);
  let openingCash = $state(0);
  let cashAmount = $state(0);
  let cashNote = $state('');
  let counted = $state(0);
  let confirmClose = $state(false);

  $effect(() => {
    void ui.version;
    void Promise.all([
      store.all<Sale>('sales'), store.all<Void>('voids'), store.all<DebtEntry>('debts'), store.all<CashMovement>('cash'), store.all<Shift>('shifts'),
    ]).then(([sales, voids, debts, cash, all]) => {
      records = { sales, voids, debts, cash };
      shifts = all.sort((a, b) => b.openedAt - a.openedAt);
    });
  });

  const current = $derived(data.shift);
  const summary = $derived(current ? shiftCash(current, records) : undefined);
  const moves = $derived(current ? records.cash.filter((c) => c.shiftId === current.id).sort((a, b) => b.createdAt - a.createdAt) : []);
  const closed = $derived(shifts.filter((s) => s.closedAt).slice(0, 20).map((s) => ({ shift: s, difference: s.countedCash - shiftCash(s, records).expected })));

  async function openShift(e: SubmitEvent) {
    e.preventDefault();
    const id = uuid();
    await save('shift', { id, userId: auth.session!.user.id, userName: auth.session!.user.name, openedAt: Date.now(), openingCash, closedAt: 0, countedCash: 0 });
    await store.setMeta('shiftId', id);
    await refresh();
    openingCash = 0;
    toast('Shift dibuka');
  }

  async function addCash(direction: 1 | -1) {
    if (!cashAmount || !cashNote.trim() || !current) { toast('Isi nominal dan keterangan', 'warn'); return; }
    await save('cash', { id: uuid(), shiftId: current.id, amount: direction * cashAmount, note: cashNote.trim(), userId: auth.session!.user.id, createdAt: Date.now() });
    cashAmount = 0;
    cashNote = '';
  }

  async function closeShift() {
    if (!current) return;
    await save('shift', { ...current, closedAt: Date.now(), countedCash: counted });
    await store.setMeta('shiftId', '');
    await refresh();
    counted = 0;
    confirmClose = false;
    toast('Shift ditutup');
  }
</script>

<div class="page">
  {#if !current}
    <form class="card stack" onsubmit={openShift}>
      <h2>Buka shift</h2>
      <label>Uang modal di laci <Num bind:value={openingCash} placeholder="0" /></label>
      <button class="primary">Buka shift</button>
    </form>
  {:else if summary}
    <section class="card">
      <h2>Shift berjalan</h2>
      <p class="small muted">Dibuka {waktu(current.openedAt)} oleh {current.userName}</p>
      <ul class="list">
        <li><span class="grow">Modal awal</span><span>{rp(current.openingCash)}</span></li>
        <li><span class="grow">Penjualan tunai</span><span>{rp(summary.sold)}</span></li>
        <li><span class="grow">Pembatalan</span><span>{rp(-summary.refunded)}</span></li>
        <li><span class="grow">Pembayaran bon (tunai)</span><span>{rp(summary.debtPaid)}</span></li>
        <li><span class="grow">Kas masuk/keluar</span><span>{rp(summary.inOut)}</span></li>
        <li><strong class="grow">Uang seharusnya di laci</strong><strong class="big money">{rp(summary.expected)}</strong></li>
      </ul>
    </section>

    <section class="card stack">
      <h2>Kas masuk / keluar</h2>
      <div class="fields">
        <label>Nominal <Num bind:value={cashAmount} placeholder="0" /></label>
        <label>Keterangan <input bind:value={cashNote} maxlength="200" placeholder="Beli es batu" /></label>
      </div>
      <div class="row">
        <button type="button" class="grow" onclick={() => addCash(1)}>Kas masuk</button>
        <button type="button" class="grow" onclick={() => addCash(-1)}>Kas keluar</button>
      </div>
      {#if moves.length}
        <ul class="list">
          {#each moves as m (m.id)}<li><span class="grow">{m.note} <span class="small muted">{waktu(m.createdAt)}</span></span><strong>{rp(m.amount)}</strong></li>{/each}
        </ul>
      {/if}
    </section>

    <section class="card stack">
      <h2>Tutup shift</h2>
      <label>Uang dihitung di laci <Num bind:value={counted} placeholder="0" /></label>
      <p>Selisih <strong class={{ error: counted - summary.expected < 0 }}>{rp(counted - summary.expected)}</strong></p>
      {#if confirmClose}
        <button type="button" class="primary" onclick={closeShift}>Ya, tutup shift sekarang</button>
      {:else}
        <button type="button" onclick={() => (confirmClose = true)}>Tutup shift</button>
      {/if}
    </section>
  {/if}

  <section class="card">
    <h2>Riwayat shift</h2>
    <ul class="list">
      {#each closed as row (row.shift.id)}
        <li>
          <span class="grow">{row.shift.userName} <span class="small muted">{waktu(row.shift.openedAt)} – {waktu(row.shift.closedAt)}</span></span>
          <span class={['badge', row.difference < 0 ? 'bad' : row.difference > 0 ? 'warn' : 'ok']}>Selisih {rp(row.difference)}</span>
        </li>
      {:else}<li class="muted">Belum ada shift yang ditutup.</li>{/each}
    </ul>
  </section>
</div>
