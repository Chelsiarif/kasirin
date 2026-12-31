<script lang="ts">
  import { parseSale, PAY_METHODS } from '@kasirin/shared';
  import type { PayMethod, Sale } from '@kasirin/shared';
  import { cashSuggestions, priceCart, settle } from '../../domain/cart.ts';
  import { rp, uuid } from '../format.ts';
  import { auth, cart, data, save, store } from '../state.svelte.ts';
  import Icon from './Icon.svelte';
  import Modal, { focusOnOpen } from './Modal.svelte';
  import Num from './Num.svelte';

  let { onclose, ondone }: { onclose: () => void; ondone: (sale: Sale) => void } = $props();

  // Dipotret saat dibuka: sinkronisasi di latar tidak mengubah total yang sedang dibayar.
  const priced = priceCart(cart.lines, data.productMap);
  const discount = Math.min(cart.discount, priced.subtotal);
  const total = priced.subtotal - discount;

  let method = $state<PayMethod>('tunai');
  let cash = $state(total);
  let customerId = $state('');
  let newCustomer = $state('');
  let error = $state('');
  let busy = $state(false);
  const labels: Record<PayMethod, string> = { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer', bon: 'Bon' };
  const icons = { tunai: 'cash', qris: 'qr', transfer: 'bank', bon: 'book' } as const;
  const needsCustomer = $derived(method === 'bon' || (method === 'tunai' && cash < total));

  async function addCustomer() {
    const name = newCustomer.trim();
    if (!name) return;
    const id = uuid();
    await save('customer', { id, name, phone: '', updatedAt: Date.now(), deleted: false });
    customerId = id;
    newCustomer = '';
  }

  async function pay(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    const tender = settle(total, { method, cash, customerId }, uuid);
    if (typeof tender === 'string') { error = tender; return; }
    busy = true;
    try {
      const sale = parseSale({
        id: uuid(), receiptNo: await store.nextReceiptNo(), shiftId: data.shift?.id ?? '', userId: auth.session!.user.id,
        userName: auth.session!.user.name, customerId, items: priced.lines.map((l) => ({ id: uuid(), ...l })),
        discount, total, ...tender, createdAt: Date.now(),
      });
      await save('sale', sale);
      cart.lines = [];
      cart.discount = 0;
      ondone(sale);
    } catch (err) {
      error = (err as Error).message;
      busy = false;
    }
  }
</script>

<Modal title="Pembayaran" {onclose}>
  <form class="stack" onsubmit={pay}>
    <div class="row between"><span class="muted">Total</span><span class="big money">{rp(total)}</span></div>
    <div class="methods" role="group" aria-label="Metode bayar">
      {#each PAY_METHODS as m (m)}
        <button type="button" class={{ on: method === m }} aria-pressed={method === m} onclick={() => { method = m; error = ''; }}><Icon name={icons[m]} size={22} />{labels[m]}</button>
      {/each}
    </div>

    {#if method === 'tunai'}
      <label>Uang diterima <Num bind:value={cash} {@attach focusOnOpen} /></label>
      <div class="row">
        {#each cashSuggestions(total) as s (s)}<button type="button" class={{ on: cash === s }} onclick={() => (cash = s)}>{s === total ? 'Uang pas' : rp(s)}</button>{/each}
      </div>
      <div class="row between">
        <span class="muted">{cash >= total ? 'Kembalian' : 'Kurang'}</span>
        <strong class={['big', 'money', { error: cash < total }]}>{rp(Math.abs(cash - total))}</strong>
      </div>
    {:else if method !== 'bon'}
      <p class="muted small">Pastikan pembayaran {labels[method]} sudah masuk sebelum menekan Selesaikan.</p>
    {/if}

    {#if needsCustomer}
      <label>Pelanggan {method === 'tunai' ? '(sisa dicatat sebagai bon)' : ''}
        <select bind:value={customerId}>
          <option value="">Pilih pelanggan</option>
          {#each data.customers as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
        </select>
      </label>
      <div class="row">
        <input class="grow" placeholder="Pelanggan baru" bind:value={newCustomer} onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void addCustomer(); } }} />
        <button type="button" onclick={addCustomer} disabled={!newCustomer.trim()}>Tambah</button>
      </div>
    {/if}

    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button class="primary" disabled={busy}>Selesaikan</button>
  </form>
</Modal>

<style>
  .between { justify-content: space-between; }
  .methods { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .methods button { flex-direction: column; gap: 4px; min-height: 64px; padding: 6px 4px; }
</style>
