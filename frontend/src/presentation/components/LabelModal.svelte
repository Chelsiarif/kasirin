<script lang="ts">
  import type { Product } from '@kasirin/shared';
  import { internalEan13 } from '../../domain/report.ts';
  import { digits, rp } from '../format.ts';
  import { printNode } from '../print.ts';
  import { isOwner, save, toast } from '../state.svelte.ts';
  import Modal from './Modal.svelte';

  let { product, onclose }: { product: Product; onclose: () => void } = $props();

  let index = $state(0);
  let copies = $state(12);
  let sheet = $state<HTMLElement>();
  const unit = $derived(product.units[index]);

  async function createCode() {
    const value = $state.snapshot(product) as Product;
    value.units[index].barcode = internalEan13();
    await save('product', { ...value, updatedAt: Math.max(Date.now(), product.updatedAt + 1) });
    toast('Barcode internal dibuat');
  }

  /** jsbarcode dimuat hanya saat label benar-benar dipakai. */
  const draw = (code: string) => (node: SVGSVGElement) => {
    void import('jsbarcode').then(({ default: JsBarcode }) => {
      JsBarcode(node, code, { format: 'CODE128', height: 40, width: 1.6, fontSize: 12, margin: 4 });
      node.setAttribute('viewBox', `0 0 ${parseInt(node.getAttribute('width')!)} ${parseInt(node.getAttribute('height')!)}`);
    });
  };
</script>

<Modal title="Label: {product.name}" {onclose}>
  <div class="stack">
    <div class="fields">
      {#if product.units.length > 1}
        <label>Satuan <select bind:value={index}>{#each product.units as u, i (u.id)}<option value={i}>{u.name}</option>{/each}</select></label>
      {/if}
      <label>Jumlah label <input inputmode="numeric" value={copies} onchange={(e) => (copies = Math.min(Math.max(digits(e.currentTarget.value), 1), 100))} /></label>
    </div>

    {#if unit.barcode}
      <div class="preview">
        <div class="label">
          <div>{product.name}</div>
          {#key unit.barcode}<svg {@attach draw(unit.barcode)}></svg>{/key}
          <strong>{rp(unit.price)} / {unit.name}</strong>
        </div>
      </div>
      <div class="labels" bind:this={sheet} hidden></div>
      <button type="button" class="primary" onclick={() => {
        const one = document.querySelector('.preview .label')!;
        sheet!.replaceChildren(...Array.from({ length: copies }, () => one.cloneNode(true)));
        const node = sheet!.cloneNode(true) as HTMLElement;
        node.hidden = false;
        printNode(node, 'label');
      }}>Cetak {copies} label</button>
    {:else if isOwner()}
      <p class="muted">Satuan ini belum punya barcode.</p>
      <button type="button" class="primary" onclick={createCode}>Buat barcode internal</button>
    {:else}
      <p class="muted">Satuan ini belum punya barcode. Minta pemilik membuatnya.</p>
    {/if}
  </div>
</Modal>

<style>
  .preview { display: grid; justify-content: center; padding: 10px; border: 1px dashed var(--line); border-radius: var(--radius); text-align: center; font-size: 0.85rem; }
  .preview svg { max-width: 240px; width: 100%; height: auto; }
</style>
