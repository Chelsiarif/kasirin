<script lang="ts">
  import type { Customer, DebtEntry, PayMethod } from '@kasirin/shared';
  import Avatar from '../components/Avatar.svelte';
  import Icon from '../components/Icon.svelte';
  import Modal from '../components/Modal.svelte';
  import Num from '../components/Num.svelte';
  import { rp, uuid, waktu } from '../format.ts';
  import { data, save, store, toast, ui } from '../state.svelte.ts';

  let debts = $state.raw<DebtEntry[]>([]);
  let query = $state('');
  let editing = $state<{ id: string; name: string; phone: string; updatedAt: number }>();
  let openId = $state('');
  let amount = $state(0);
  let method = $state<PayMethod>('tunai');

  $effect(() => {
    void ui.version;
    void store.all<DebtEntry>('debts').then((all) => { debts = all; });
  });

  const balance = $derived.by(() => {
    const out: Record<string, number> = {};
    for (const d of debts) out[d.customerId] = (out[d.customerId] ?? 0) + d.amount;
    return out;
  });
  const list = $derived(
    data.customers
      .filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(query.trim().toLowerCase()))
      .toSorted((a, b) => (balance[b.id] ?? 0) - (balance[a.id] ?? 0)),
  );
  const totalDebt = $derived(data.customers.reduce((s, c) => s + Math.max(balance[c.id] ?? 0, 0), 0));
  const selected = $derived(data.customers.find((c) => c.id === openId));
  const history = $derived(debts.filter((d) => d.customerId === openId).sort((a, b) => b.createdAt - a.createdAt).slice(0, 40));

  const open = (c: Customer) => { openId = c.id; amount = Math.max(balance[c.id] ?? 0, 0); method = 'tunai'; };

  async function submitCustomer(e: SubmitEvent) {
    e.preventDefault();
    if (!editing) return;
    await save('customer', { id: editing.id, name: editing.name.trim(), phone: editing.phone.trim(), updatedAt: Math.max(Date.now(), editing.updatedAt + 1), deleted: false });
    editing = undefined;
  }

  async function payDebt(e: SubmitEvent) {
    e.preventDefault();
    if (amount <= 0 || amount > (balance[openId] ?? 0)) { toast('Nominal harus antara 1 dan sisa bon', 'warn'); return; }
    await save('debtPayment', { id: uuid(), customerId: openId, amount: -amount, method, shiftId: data.shift?.id ?? '', refId: '', createdAt: Date.now() });
    toast(`Pembayaran ${rp(amount)} dicatat`);
    amount = 0;
  }
</script>

<div class="page">
  <div class="row">
    <input class="grow" type="search" placeholder="Cari pelanggan" bind:value={query} />
    <button type="button" class="primary" onclick={() => (editing = { id: uuid(), name: '', phone: '', updatedAt: 0 })}><Icon name="plus" /> Pelanggan</button>
  </div>
  <p class="muted">Total bon berjalan <strong>{rp(totalDebt)}</strong></p>
  <div class="card">
    <ul class="list">
      {#each list as c (c.id)}
        <li>
          <Avatar name={c.name} />
          <div class="grow">
            <strong>{c.name}</strong>
            <div class="small muted">{c.phone || 'Tanpa nomor'}</div>
          </div>
          <span class={['badge', (balance[c.id] ?? 0) > 0 ? 'warn' : 'ok']}>{(balance[c.id] ?? 0) > 0 ? `Bon ${rp(balance[c.id])}` : (balance[c.id] ?? 0) < 0 ? `Lebih bayar ${rp(-balance[c.id])}` : 'Lunas'}</span>
          <button type="button" onclick={() => open(c)}>Buka</button>
        </li>
      {:else}<li class="muted">Belum ada pelanggan.</li>{/each}
    </ul>
  </div>
</div>

{#if editing}
  <Modal title="Data pelanggan" onclose={() => (editing = undefined)}>
    <form class="stack" onsubmit={submitCustomer}>
      <label>Nama <input bind:value={editing.name} required maxlength="80" /></label>
      <label>Telepon <input type="tel" bind:value={editing.phone} maxlength="30" /></label>
      <button class="primary">Simpan</button>
    </form>
  </Modal>
{:else if selected}
  <Modal title={selected.name} onclose={() => (openId = '')}>
    <div class="stack">
      <p>Sisa bon <strong class="big money">{rp(balance[selected.id] ?? 0)}</strong></p>
      {#if (balance[selected.id] ?? 0) > 0}
        <form class="stack" onsubmit={payDebt}>
          <div class="fields">
            <label>Bayar <Num bind:value={amount} required /></label>
            <label>Metode
              <select bind:value={method}><option value="tunai">Tunai</option><option value="qris">QRIS</option><option value="transfer">Transfer</option></select>
            </label>
          </div>
          <button class="primary">Catat pembayaran</button>
        </form>
      {/if}
      <button type="button" onclick={() => (editing = { ...selected })}>Ubah data pelanggan</button>
      <ul class="list">
        {#each history as d (d.id)}
          <li>
            <span class="grow">{d.amount > 0 ? 'Bon' : d.refId ? 'Batal' : `Bayar (${d.method})`} <span class="small muted">{waktu(d.createdAt)}</span></span>
            <strong class="money">{d.amount > 0 ? '+' : ''}{rp(d.amount)}</strong>
          </li>
        {:else}<li class="muted">Belum ada riwayat.</li>{/each}
      </ul>
    </div>
  </Modal>
{/if}
