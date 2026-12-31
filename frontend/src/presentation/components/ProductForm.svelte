<script lang="ts">
  import { parseProduct } from '@kasirin/shared';
  import type { Product, ProductUnit } from '@kasirin/shared';
  import { findByCode } from '../../domain/scan.ts';
  import { uuid } from '../format.ts';
  import { data, isOwner, save, toast } from '../state.svelte.ts';
  import Icon from './Icon.svelte';
  import Modal, { focusOnOpen } from './Modal.svelte';
  import Num from './Num.svelte';

  let { product, barcode = '', onclose, onsaved }: {
    product?: Product; barcode?: string; onclose: () => void; onsaved?: (p: Product) => void;
  } = $props();

  const unit = (name: string, factor: number, code = ''): ProductUnit => ({ id: uuid(), name, factor, price: 0, barcode: code, tiers: [] });
  // Form menyalin barang satu kali saat dibuka.
  // svelte-ignore state_referenced_locally
  let draft = $state<Product>(product
    ? structuredClone(product)
    : { id: uuid(), name: '', sku: '', categoryId: '', cost: 0, minStock: 0, units: [unit('pcs', 1, barcode)], updatedAt: 0, deleted: false });
  let initialStock = $state(0);
  let newCategory = $state('');
  let error = $state('');
  let busy = $state(false);
  let confirmDelete = $state(false);

  // Enter dari scanner di field barcode tidak boleh langsung menyimpan form.
  const holdEnter = (e: KeyboardEvent) => { if (e.key === 'Enter') e.preventDefault(); };

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    busy = true;
    error = '';
    try {
      const value = $state.snapshot(draft) as Product;
      const categoryName = newCategory.trim();
      if (categoryName) value.categoryId = uuid();
      // Selalu lebih baru dari versi yang sedang diedit, walau jam perangkat meleset.
      value.updatedAt = Math.max(Date.now(), (product?.updatedAt ?? 0) + 1);
      const checked = parseProduct(value);

      const others = data.products.filter((p) => p.id !== checked.id);
      const codes = checked.units.map((u) => u.barcode).filter(Boolean);
      for (const code of codes) {
        const taken = findByCode(others, code)[0];
        if (taken) throw new Error(`Barcode ${code} sudah dipakai "${taken.product.name}"`);
      }
      if (new Set(codes).size !== codes.length) throw new Error('Barcode antar satuan tidak boleh sama');

      if (categoryName) await save('category', { id: checked.categoryId, name: categoryName, updatedAt: Date.now(), deleted: false });
      await save('product', checked);
      if (!product && initialStock > 0) {
        await save('stock', { id: uuid(), productId: checked.id, qty: initialStock, kind: 'restock', refId: '', note: 'Stok awal', createdAt: Date.now() });
      }
      toast(`"${checked.name}" tersimpan`);
      onsaved?.(checked);
      onclose();
    } catch (err) {
      error = (err as Error).message;
      busy = false;
    }
  }

  async function remove() {
    await save('product', { ...$state.snapshot(draft) as Product, deleted: true, updatedAt: Math.max(Date.now(), product!.updatedAt + 1) });
    toast('Barang dihapus', 'warn');
    onclose();
  }
</script>

<Modal title={product ? 'Ubah barang' : 'Barang baru'} {onclose}>
  <form class="stack" onsubmit={submit}>
    <label>Nama barang <input bind:value={draft.name} required maxlength="120" {@attach focusOnOpen} /></label>
    <div class="fields">
      <label>Harga jual <Num bind:value={draft.units[0].price} required /></label>
      <label>Satuan <input bind:value={draft.units[0].name} required maxlength="30" /></label>
    </div>
    <label>Barcode <input bind:value={draft.units[0].barcode} maxlength="64" onkeydown={holdEnter} placeholder="Scan atau ketik" /></label>
    {#if !product}<label>Stok awal ({draft.units[0].name}) <Num bind:value={initialStock} placeholder="0" /></label>{/if}

    <details open={Boolean(product)}>
      <summary>Kategori, modal, grosir, satuan lain</summary>
      <div class="stack">
        <div class="fields">
          <label>Kategori
            <select bind:value={draft.categoryId} disabled={Boolean(newCategory.trim())}>
              <option value="">Tanpa kategori</option>
              {#each data.categories as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
            </select>
          </label>
          <label>Atau kategori baru <input bind:value={newCategory} maxlength="60" /></label>
          <label>SKU <input bind:value={draft.sku} maxlength="64" /></label>
          {#if isOwner()}<label>Harga modal per {draft.units[0].name} <Num bind:value={draft.cost} placeholder="0" /></label>{/if}
          <label>Stok minimum <Num bind:value={draft.minStock} placeholder="0" /></label>
        </div>

        {#each draft.units as u, i (u.id)}
          <fieldset>
            <legend>{i ? 'Satuan tambahan' : `Grosir per ${u.name}`}</legend>
            {#if i}
              <div class="fields">
                <label>Nama <input bind:value={u.name} required maxlength="30" placeholder="dus" /></label>
                <label>Isi ({draft.units[0].name}) <Num bind:value={u.factor} required /></label>
                <label>Harga <Num bind:value={u.price} required /></label>
                <label>Barcode <input bind:value={u.barcode} maxlength="64" onkeydown={holdEnter} /></label>
              </div>
            {/if}
            {#each u.tiers as t, j (j)}
              <div class="row tier">
                <label class="grow">Mulai jumlah <Num bind:value={t.minQty} required /></label>
                <label class="grow">Harga satuan <Num bind:value={t.price} required /></label>
                <button type="button" class="ghost icon danger" aria-label="Hapus grosir" onclick={() => u.tiers.splice(j, 1)}><Icon name="trash" /></button>
              </div>
            {/each}
            <div class="row">
              <button type="button" onclick={() => u.tiers.push({ minQty: 10, price: u.price })}>Tambah harga grosir</button>
              {#if i}<button type="button" class="danger" onclick={() => draft.units.splice(i, 1)}>Hapus satuan</button>{/if}
            </div>
          </fieldset>
        {/each}
        <button type="button" onclick={() => draft.units.push(unit('', 12))}>Tambah satuan (dus, renteng, ...)</button>
      </div>
    </details>

    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button class="primary" disabled={busy}>Simpan</button>

    {#if product && isOwner()}
      {#if confirmDelete}
        <button type="button" class="danger" onclick={remove}>Ya, hapus "{product.name}"</button>
      {:else}
        <button type="button" class="ghost danger" onclick={() => (confirmDelete = true)}>Hapus barang</button>
      {/if}
    {/if}
  </form>
</Modal>

<style>
  summary { min-height: 36px; cursor: pointer; color: var(--muted); }
  details > .stack { margin-top: 8px; }
  fieldset { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; margin: 0; padding: 10px; border: 1px solid var(--line); border-radius: var(--radius); }
  legend { padding: 0 4px; font-size: 0.85rem; color: var(--muted); }
  .tier { flex-wrap: nowrap; align-items: end; }
</style>
