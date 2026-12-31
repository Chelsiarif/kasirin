<script lang="ts">
  import { onMount } from 'svelte';
  import type { Product, ProductUnit, Sale } from '@kasirin/shared';
  import { addLine, priceCart, setQty } from '../../domain/cart.ts';
  import { findByCode, searchProducts } from '../../domain/scan.ts';
  import type { HeldCart } from '../../data/repo.ts';
  import { beep } from '../../data/scanner/feedback.ts';
  import Camera from '../components/Camera.svelte';
  import Avatar from '../components/Avatar.svelte';
  import CartPanel from '../components/CartPanel.svelte';
  import Icon from '../components/Icon.svelte';
  import Modal from '../components/Modal.svelte';
  import PayModal from '../components/PayModal.svelte';
  import ProductForm from '../components/ProductForm.svelte';
  import Receipt from '../components/Receipt.svelte';
  import { angka, rp, uuid, waktu } from '../format.ts';
  import { listenPos } from '../keyboard.ts';
  import { cart, data, pendingScan, store, toast, ui } from '../state.svelte.ts';

  let query = $state('');
  let category = $state('');
  let limit = $state(60);
  let held = $state<HeldCart[]>([]);
  let modal = $state<'cart' | 'pay' | 'held' | 'camera' | null>(null);
  /** barcode belum terdaftar yang sedang didaftarkan */
  let unknown = $state<string>();
  let receipt = $state<Sale>();

  const results = $derived(searchProducts(data.products, query).filter((p) => !category || p.categoryId === category));
  const priced = $derived(priceCart(cart.lines, data.productMap));
  const total = $derived(priced.subtotal - Math.min(cart.discount, priced.subtotal));
  const count = $derived(priced.lines.reduce((s, l) => s + l.qty, 0));
  const inCart = $derived.by(() => {
    const out: Record<string, number> = {};
    for (const l of cart.lines) out[l.productId] = (out[l.productId] ?? 0) + l.qty;
    return out;
  });

  $effect(() => {
    void ui.version;
    void store.all<HeldCart>('held').then((all) => { held = all.sort((a, b) => a.createdAt - b.createdAt); });
  });

  function add(product: Product, unit: ProductUnit = product.units[0]) {
    cart.lines = addLine(cart.lines, product.id, unit.id);
  }

  /** Satu pintu untuk scanner HID dan kamera. Mengembalikan umpan balik singkat. */
  function scan(code: string): string {
    receipt = undefined;
    const matches = findByCode(data.products, code);
    if (matches.length === 1) {
      const { product, unit } = matches[0];
      add(product, unit);
      beep();
      toast(`+ ${product.name} (${unit.name})`);
      return `+ ${product.name} (${unit.name})`;
    }
    beep(false);
    if (matches.length > 1) {
      query = code;
      modal = null;
      toast('Barcode ganda, pilih barangnya', 'warn');
      return 'Barcode ganda';
    }
    modal = null;
    unknown = code;
    return 'Barcode belum terdaftar';
  }

  $effect(() => listenPos({
    onScan: (code) => void scan(code),
    onSearch: () => document.getElementById('pos-search')?.focus(),
    onPay: () => openPay(),
    onHold: () => void hold(),
    onStep: (delta) => {
      const l = cart.lines.at(-1);
      if (l) cart.lines = setQty(cart.lines, l.productId, l.unitId, l.qty + delta);
    },
  }));

  function onSearchKey(e: KeyboardEvent) {
    if (e.key !== 'Enter' || !query.trim()) return;
    const exact = findByCode(data.products, query);
    if (exact.length === 1) add(exact[0].product, exact[0].unit);
    else if (results.length === 1) add(results[0]);
    else return;
    query = '';
  }

  async function hold() {
    if (!priced.lines.length) return;
    const now = Date.now();
    await store.hold({ id: uuid(), label: `${waktu(now)} · ${count} barang · ${rp(total)}`, lines: $state.snapshot(cart.lines), createdAt: now });
    cart.lines = [];
    cart.discount = 0;
    held = await store.all<HeldCart>('held');
    modal = null;
    toast('Keranjang ditahan');
  }

  async function resume(h: HeldCart) {
    if (cart.lines.length) await hold();
    cart.lines = h.lines;
    await store.unhold(h.id);
    held = await store.all<HeldCart>('held');
    modal = null;
  }

  async function dropHeld(id: string) {
    await store.unhold(id);
    held = await store.all<HeldCart>('held');
  }

  const openPay = () => { if (priced.lines.length) modal = 'pay'; };

  onMount(() => {
    if (pendingScan.code) scan(pendingScan.code);
    pendingScan.code = '';
  });
</script>

<div class="pos">
  <section class="catalog stack" aria-label="Katalog">
    <div class="row search">
      <input id="pos-search" class="grow" type="search" placeholder="Nama, SKU, barcode (F2)" bind:value={query} onkeydown={onSearchKey} autocomplete="off" />
      <button type="button" class="scan-desk" onclick={() => (modal = 'camera')}><Icon name="camera" /> Kamera</button>
    </div>
    {#if data.categories.length}
      <div class="chips">
        <button type="button" class={{ on: !category }} onclick={() => (category = '')}>Semua</button>
        {#each data.categories as c (c.id)}<button type="button" class={{ on: category === c.id }} onclick={() => (category = c.id)}>{c.name}</button>{/each}
      </div>
    {/if}

    <div class="grid">
      {#each results.slice(0, limit) as p (p.id)}
        {const stock = $derived(data.balances[p.id] ?? 0)}
        <button type="button" class={['item', { chosen: inCart[p.id] }]} onclick={() => add(p)}>
          <span class="top">
            <Avatar name={p.name} size={36} />
            {#if inCart[p.id]}{#key inCart[p.id]}<span class="qty" title="Di keranjang">{inCart[p.id]}</span>{/key}{/if}
          </span>
          <span class="title">{p.name}</span>
          <strong class="money">{rp(p.units[0].price)}</strong>
          <span class={['badge', stock <= 0 ? 'bad' : stock <= p.minStock && 'warn']}>Stok {angka(stock)} {p.units[0].name}</span>
        </button>
      {/each}
    </div>
    {#if !ui.ready}<div class="grid">{#each [1, 2, 3, 4, 5, 6] as i (i)}<div class="item skeleton"></div>{/each}</div>
    {:else if !results.length}<p class="empty">{data.products.length ? 'Barang tidak ditemukan.' : 'Belum ada barang.'}</p>{/if}
    {#if results.length > limit}<button type="button" onclick={() => (limit += 60)}>Tampilkan lebih banyak ({results.length - limit})</button>{/if}
  </section>

  <aside class="side" aria-label="Keranjang">
    <CartPanel heldCount={held.length} onpay={openPay} onhold={hold} onheld={() => (modal = 'held')} />
  </aside>

  <div class="mobilebar">
    <button type="button" class="scan" onclick={() => (modal = 'camera')} aria-label="Scan barcode dengan kamera"><Icon name="scan" size={26} /> Scan</button>
    <button type="button" class="primary grow open-cart" onclick={() => (modal = 'cart')}>
      <span>Keranjang ({count})</span><strong class="money">{rp(total)}</strong>
    </button>
  </div>
</div>

{#if modal === 'cart'}
  <Modal title="Keranjang" sheet onclose={() => (modal = null)}>
    <div class="sheet-cart"><CartPanel heldCount={held.length} onpay={openPay} onhold={hold} onheld={() => (modal = 'held')} /></div>
  </Modal>
{:else if modal === 'camera'}
  <Camera onscan={scan} onclose={() => (modal = null)} />
{:else if modal === 'pay'}
  <PayModal onclose={() => (modal = null)} ondone={(sale) => { modal = null; receipt = sale; }} />
{:else if modal === 'held'}
  <Modal title="Keranjang tertahan" onclose={() => (modal = null)}>
    <ul class="list">
      {#each held as h (h.id)}
        <li>
          <span class="grow">{h.label}</span>
          <button type="button" class="primary" onclick={() => resume(h)}>Lanjutkan</button>
          <button type="button" class="danger" onclick={() => dropHeld(h.id)}>Hapus</button>
        </li>
      {:else}<li class="muted">Tidak ada keranjang tertahan.</li>{/each}
    </ul>
  </Modal>
{/if}
{#if unknown !== undefined}
  <ProductForm barcode={unknown} onclose={() => (unknown = undefined)} onsaved={(p) => add(p)} />
{/if}
{#if receipt}<Receipt sale={receipt} fresh onclose={() => (receipt = undefined)} />{/if}

<style>
  .pos { display: grid; grid-template-columns: minmax(0, 1fr) 320px; grid-template-rows: minmax(0, 1fr); height: 100%; min-height: 0; }
  .catalog { grid-auto-rows: max-content; min-height: 0; overflow-y: auto; padding: 12px; }
  .side { min-height: 0; padding: 0 12px 12px; border-left: 1px solid var(--line); background: var(--surface); }
  .chips { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: thin; }
  .chips button { flex: none; border-radius: 999px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 10px; }
  .item { flex-direction: column; align-items: flex-start; justify-content: space-between; gap: 6px; min-height: 150px; padding: 12px; text-align: left; box-shadow: var(--shadow); content-visibility: auto; contain-intrinsic-size: auto 150px; }
  .item:hover:not(:disabled) { box-shadow: var(--lift); }
  .item.chosen { border-color: var(--navy); box-shadow: inset 0 0 0 1px var(--navy); }
  .top { display: flex; align-items: center; justify-content: space-between; width: 100%; }
  .qty { display: inline-grid; place-items: center; min-width: 28px; height: 28px; padding: 0 8px; border-radius: 999px; background: var(--navy); color: #fff; font-weight: 700; font-size: 0.85rem; animation: pop 0.2s ease-out; }
  @keyframes pop { from { transform: scale(1.4); } }
  .title { font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
  .skeleton { border-radius: var(--radius); background: var(--line); }
  .mobilebar { display: none; }
  .sheet-cart { height: min(68dvh, 620px); }
  @media (min-width: 1100px) { .pos { grid-template-columns: minmax(0, 1fr) 400px; } }
  @media (max-width: 767px) {
    .pos { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; }
    .side { display: none; }
    .mobilebar { display: flex; gap: 8px; padding: 8px 10px; border-top: 1px solid var(--line); background: var(--surface); }
    .open-cart { justify-content: space-between; min-height: 52px; }
    .scan { min-width: 104px; min-height: 52px; font-weight: 600; }
    .scan-desk { display: none; }
  }
</style>
