<script lang="ts">
  import type { Product } from '@kasirin/shared';
  import { searchProducts } from '../../domain/scan.ts';
  import Avatar from '../components/Avatar.svelte';
  import Icon from '../components/Icon.svelte';
  import LabelModal from '../components/LabelModal.svelte';
  import ProductForm from '../components/ProductForm.svelte';
  import StockModal from '../components/StockModal.svelte';
  import { angka, rp } from '../format.ts';
  import { data, isOwner } from '../state.svelte.ts';

  let query = $state('');
  let lowOnly = $state(false);
  let limit = $state(80);
  let modal = $state<{ type: 'new' } | { type: 'edit' | 'stock' | 'label'; id: string }>();

  const stockOf = (p: Product) => data.balances[p.id] ?? 0;
  const isLow = (p: Product) => stockOf(p) <= p.minStock;
  const low = $derived(data.products.filter((p) => !p.deleted && isLow(p)));
  const list = $derived(searchProducts(data.products, query).filter((p) => !lowOnly || isLow(p)));
  const categoryName = $derived(new Map(data.categories.map((c) => [c.id, c.name])));
  const duplicates = $derived.by(() => {
    const seen: Record<string, number> = {};
    for (const p of data.products) if (!p.deleted) for (const u of p.units) if (u.barcode) seen[u.barcode] = (seen[u.barcode] ?? 0) + 1;
    return seen;
  });
  const selected = $derived(modal && modal.type !== 'new' ? data.productMap.get(modal.id) : undefined);
  const close = () => { modal = undefined; };
</script>

<div class="page">
  <div class="row">
    <input class="grow" type="search" placeholder="Cari barang" bind:value={query} />
    <button type="button" class={{ on: lowOnly }} aria-pressed={lowOnly} onclick={() => (lowOnly = !lowOnly)}>Menipis ({low.length})</button>
    <button type="button" class="primary" onclick={() => (modal = { type: 'new' })}><Icon name="plus" /> Barang</button>
  </div>

  <div class="card">
    <ul class="list">
      {#each list.slice(0, limit) as p (p.id)}
        <li>
          <Avatar name={p.name} />
          <div class="info">
            <strong>{p.name}</strong>
            <div class="row small muted">
              <span>{rp(p.units[0].price)} / {p.units[0].name}</span>
              {#if categoryName.get(p.categoryId)}<span>· {categoryName.get(p.categoryId)}</span>{/if}
              <span class={['badge', stockOf(p) <= 0 ? 'bad' : isLow(p) && 'warn']}>Stok {angka(stockOf(p))}</span>
              {#if p.units.some((u) => duplicates[u.barcode] > 1)}<span class="badge bad">Barcode ganda</span>{/if}
            </div>
          </div>
          <div class="row">
            <button type="button" onclick={() => (modal = { type: 'stock', id: p.id })}>Stok</button>
            <button type="button" onclick={() => (modal = { type: 'label', id: p.id })}>Label</button>
            {#if isOwner()}<button type="button" onclick={() => (modal = { type: 'edit', id: p.id })}>Ubah</button>{/if}
          </div>
        </li>
      {:else}
        <li class="muted">Tidak ada barang.</li>
      {/each}
    </ul>
    {#if list.length > limit}<button type="button" onclick={() => (limit += 80)}>Tampilkan lebih banyak ({list.length - limit})</button>{/if}
  </div>
</div>

{#if modal?.type === 'new'}
  <ProductForm onclose={close} />
{:else if selected && modal?.type === 'edit'}
  <ProductForm product={selected} onclose={close} />
{:else if selected && modal?.type === 'stock'}
  <StockModal product={selected} onclose={close} />
{:else if selected && modal?.type === 'label'}
  <LabelModal product={selected} onclose={close} />
{/if}

<style>
  .info { flex: 1; min-width: min(190px, 100%); overflow-wrap: anywhere; }
</style>
