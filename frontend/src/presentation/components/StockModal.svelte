<script lang="ts">
  import type { Product, StockMovement } from '@kasirin/shared';
  import { angka, digits, uuid, waktu } from '../format.ts';
  import { data, isOwner, save, store, toast, ui } from '../state.svelte.ts';
  import Modal, { focusOnOpen } from './Modal.svelte';

  let { product, onclose }: { product: Product; onclose: () => void } = $props();

  let mode = $state<'restock' | 'adjust'>('restock');
  let unitId = $state('');
  let amount = $state('');
  let note = $state('');
  let history = $state<StockMovement[]>([]);

  const base = $derived(product.units[0].name);
  const unit = $derived(product.units.find((u) => u.id === unitId) ?? product.units[0]);
  const stock = $derived(data.balances[product.id] ?? 0);
  const kinds = { sale: 'Terjual', void: 'Batal', restock: 'Masuk', adjust: 'Opname' };

  $effect(() => {
    void ui.version;
    void store.all<StockMovement>('movements').then((all) => {
      history = all.filter((m) => m.productId === product.id).sort((a, b) => b.createdAt - a.createdAt).slice(0, 30);
    });
  });

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (amount.trim() === '') return;
    // Stok tidak pernah ditimpa: opname dicatat sebagai selisih.
    const qty = mode === 'restock' ? digits(amount) * unit.factor : digits(amount) - stock;
    if (qty === 0) { toast('Tidak ada perubahan stok', 'warn'); return; }
    await save('stock', { id: uuid(), productId: product.id, qty, kind: mode, refId: '', note: note.trim(), createdAt: Date.now() });
    toast(`Stok ${product.name}: ${qty > 0 ? '+' : ''}${angka(qty)} ${base}`);
    amount = '';
    note = '';
  }
</script>

<Modal title="Stok: {product.name}" {onclose}>
  <div class="stack">
    <p>Stok saat ini <strong class="big">{angka(stock)}</strong> {base}</p>
    {#if isOwner()}
      <div class="row">
        <button type="button" class={['grow', { on: mode === 'restock' }]} onclick={() => (mode = 'restock')}>Stok masuk</button>
        <button type="button" class={['grow', { on: mode === 'adjust' }]} onclick={() => (mode = 'adjust')}>Opname</button>
      </div>
    {/if}
    <form class="stack" onsubmit={submit}>
      <div class="fields">
        <label>{mode === 'restock' ? 'Jumlah masuk' : `Hasil hitung (${base})`}
          <input inputmode="numeric" bind:value={amount} required {@attach focusOnOpen} />
        </label>
        {#if mode === 'restock' && product.units.length > 1}
          <label>Satuan
            <select bind:value={unitId}>{#each product.units as u, i (u.id)}<option value={i ? u.id : ''}>{u.name}</option>{/each}</select>
          </label>
        {/if}
        <label>Catatan <input bind:value={note} maxlength="200" /></label>
      </div>
      <button class="primary">Simpan</button>
    </form>

    <h2>Riwayat</h2>
    <ul class="list">
      {#each history as m (m.id)}
        <li>
          <span class="grow">{kinds[m.kind]} <span class="muted small">{waktu(m.createdAt)}{m.note ? ` · ${m.note}` : ''}</span></span>
          <strong>{m.qty > 0 ? '+' : ''}{angka(m.qty)}</strong>
        </li>
      {:else}<li class="muted">Belum ada mutasi.</li>{/each}
    </ul>
  </div>
</Modal>
