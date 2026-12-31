<script lang="ts">
  import type { Sale, Void } from '@kasirin/shared';
  import { angka, rp, waktu } from '../format.ts';
  import { printerWidth, printNode } from '../print.ts';
  import { data, isOwner, auth, save, store, toast, ui } from '../state.svelte.ts';
  import Icon from './Icon.svelte';
  import Modal, { focusOnOpen } from './Modal.svelte';

  let { sale, onclose, fresh = false }: { sale: Sale; onclose: () => void; fresh?: boolean } = $props();

  let paper = $state<HTMLElement>();
  let voided = $state<Void>();
  let voiding = $state(false);
  let reason = $state('');

  const customer = $derived(data.customers.find((c) => c.id === sale.customerId)?.name);
  const storeName = $derived(data.settings?.name ?? 'Kasirin');
  const methodName = { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer', bon: 'Bon' };

  $effect(() => {
    void ui.version;
    void store.all<Void>('voids').then((all) => { voided = all.find((v) => v.saleId === sale.id); });
  });

  function text() {
    return [
      storeName, `Struk ${sale.receiptNo}`, waktu(sale.createdAt), '',
      ...sale.items.map((i) => `${i.name} (${i.unitName}) ${i.qty} x ${angka(i.price)} = ${angka(i.qty * i.price)}`),
      '', ...(sale.discount ? [`Diskon ${rp(sale.discount)}`] : []), `TOTAL ${rp(sale.total)}`,
      ...sale.payments.map((p) => `${methodName[p.method]} ${rp(p.amount)}`),
      ...(sale.change ? [`Kembali ${rp(sale.change)}`] : []), '', data.settings?.footer ?? '',
    ].join('\n').trim();
  }

  async function share() {
    if (navigator.share) await navigator.share({ text: text() }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text())}`, '_blank', 'noopener');
  }

  async function voidSale(e: SubmitEvent) {
    e.preventDefault();
    await save('void', { id: `void-${sale.id}`, saleId: sale.id, shiftId: data.shift?.id ?? '', userId: auth.session!.user.id, reason: reason.trim(), createdAt: Date.now() });
    voiding = false;
    toast(`Transaksi ${sale.receiptNo} dibatalkan`, 'warn');
  }
</script>

<Modal title="Struk" {onclose}>
  <div class="stack" data-scan-through>
    {#if fresh && !voided}
      <div class="success" role="status">
        <span class="tick"><Icon name="check" size={32} /></span>
        <strong>Pembayaran berhasil</strong>
        {#if sale.change}<span class="big money">Kembalian {rp(sale.change)}</span>{/if}
      </div>
    {/if}
    {#if voided}<p class="badge bad">DIBATALKAN: {voided.reason}</p>{/if}
    <div class="receipt" bind:this={paper}>
      <div class="center">
        <strong>{storeName}</strong>
        {#if data.settings?.address}<div>{data.settings.address}</div>{/if}
      </div>
      <hr />
      <div class="line"><span>{sale.receiptNo}</span></div>
      <div class="line"><span>{waktu(sale.createdAt)}</span><span>{sale.userName}</span></div>
      {#if customer}<div>Pelanggan: {customer}</div>{/if}
      {#if voided}<div class="center"><strong>** DIBATALKAN **</strong></div>{/if}
      <hr />
      {#each sale.items as i (i.id)}
        <div>{i.name}</div>
        <div class="line"><span>{i.qty} {i.unitName} x {angka(i.price)}</span><span>{angka(i.qty * i.price)}</span></div>
      {/each}
      <hr />
      {#if sale.discount}<div class="line"><span>Diskon</span><span>-{angka(sale.discount)}</span></div>{/if}
      <div class="line"><strong>TOTAL</strong><strong>{rp(sale.total)}</strong></div>
      {#each sale.payments as p (p.id)}<div class="line"><span>{methodName[p.method]}</span><span>{angka(p.method === 'tunai' ? sale.tendered : p.amount)}</span></div>{/each}
      {#if sale.change}<div class="line"><span>Kembali</span><span>{angka(sale.change)}</span></div>{/if}
      <hr />
      <div class="center">{data.settings?.footer ?? 'Terima kasih'}</div>
    </div>

    <div class="row">
      <button type="button" class="grow" onclick={() => paper && printNode(paper, printerWidth())}><Icon name="printer" /> Cetak</button>
      <button type="button" class="grow" onclick={share}><Icon name="share" /> Bagikan</button>
      <button type="button" class="grow primary" onclick={onclose} {@attach focusOnOpen}>Selesai</button>
    </div>

    {#if isOwner() && !voided}
      {#if voiding}
        <form class="row" onsubmit={voidSale}>
          <input class="grow" placeholder="Alasan pembatalan" bind:value={reason} required maxlength="200" />
          <button class="danger">Ya, batalkan</button>
        </form>
      {:else}
        <button type="button" class="ghost danger" onclick={() => (voiding = true)}>Batalkan transaksi</button>
      {/if}
    {/if}
  </div>
</Modal>

<style>
  .success { display: grid; justify-items: center; gap: 6px; }
  .tick { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; background: var(--green); color: #fff; animation: pop 0.3s ease-out; }
  @keyframes pop { from { transform: scale(0.4); opacity: 0; } }
</style>
