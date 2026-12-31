<script lang="ts">
  import { addLine, priceCart, setQty } from '../../domain/cart.ts';
  import type { PricedLine } from '../../domain/cart.ts';
  import { digits, rp } from '../format.ts';
  import { cart, data } from '../state.svelte.ts';
  import Icon from './Icon.svelte';
  import Num from './Num.svelte';

  let { heldCount, onpay, onhold, onheld }: { heldCount: number; onpay: () => void; onhold: () => void; onheld: () => void } = $props();

  const priced = $derived(priceCart(cart.lines, data.productMap));
  const total = $derived(priced.subtotal - Math.min(cart.discount, priced.subtotal));

  const change = (l: PricedLine, qty: number) => { cart.lines = setQty(cart.lines, l.productId, l.unitId, qty); };
  const changeUnit = (l: PricedLine, unitId: string) => {
    cart.lines = addLine(setQty(cart.lines, l.productId, l.unitId, 0), l.productId, unitId, l.qty);
  };
  const clear = () => { cart.lines = []; cart.discount = 0; };
</script>

<div class="cart">
  <div class="lines">
    {#if !priced.lines.length}
      <p class="empty"><Icon name="cart" size={40} /><br />Keranjang kosong.<br />Scan atau pilih barang.</p>
    {/if}
    <ul class="list">
      {#each priced.lines as l (l.productId + l.unitId)}
        {const units = $derived(data.productMap.get(l.productId)?.units ?? [])}
        <li class="line">
          <div class="name">
            <strong>{l.name}</strong>
            <div class="row small muted">
              {#if units.length > 1}
                <select aria-label="Satuan {l.name}" value={l.unitId} onchange={(e) => changeUnit(l, e.currentTarget.value)}>
                  {#each units as u (u.id)}<option value={u.id}>{u.name}</option>{/each}
                </select>
              {:else}{l.unitName}{/if}
              <span>@ {rp(l.price)}</span>
            </div>
          </div>
          <button type="button" class="ghost icon danger" aria-label="Hapus {l.name}" onclick={() => change(l, 0)}><Icon name="trash" /></button>
          <div class="stepper">
            <button type="button" class="icon" aria-label="Kurangi {l.name}" onclick={() => change(l, l.qty - 1)}><Icon name="minus" /></button>
            <input aria-label="Jumlah {l.name}" inputmode="numeric" value={l.qty} onchange={(e) => change(l, digits(e.currentTarget.value))} />
            <button type="button" class="icon" aria-label="Tambah {l.name}" onclick={() => change(l, l.qty + 1)}><Icon name="plus" /></button>
          </div>
          <strong class="money amount">{rp(l.qty * l.price)}</strong>
        </li>
      {/each}
    </ul>
  </div>

  <div class="foot stack">
    <label class="discount">Diskon (Rp) <Num bind:value={cart.discount} placeholder="0" /></label>
    <div class="row total">
      <span class="muted">Total</span>
      <span class="big money" data-testid="total">{rp(total)}</span>
    </div>
    <div class="actions">
      <button type="button" onclick={onhold} disabled={!priced.lines.length}>Tahan <kbd>F8</kbd></button>
      <button type="button" onclick={onheld} disabled={!heldCount}>Tertahan ({heldCount})</button>
      <button type="button" class="danger" onclick={clear} disabled={!priced.lines.length}>Kosongkan</button>
    </div>
    <button type="button" class="primary pay" onclick={onpay} disabled={!priced.lines.length}>Bayar <kbd>F4</kbd></button>
  </div>
</div>

<style>
  .cart { display: flex; flex-direction: column; height: 100%; min-height: 0; }
  .lines { flex: 1; min-height: 80px; overflow-y: auto; }
  .line { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 8px; animation: rise 0.18s ease-out; }
  .name { overflow-wrap: anywhere; }
  select { width: auto; min-height: 32px; padding: 2px 6px; }
  .stepper { display: flex; gap: 4px; }
  .stepper input { width: 64px; text-align: center; }
  .amount { align-self: center; justify-self: end; }
  .foot { padding-top: 10px; border-top: 1px solid var(--line); gap: 8px; }
  .discount { grid-template-columns: auto minmax(0, 160px); align-items: center; justify-content: space-between; }
  .total { justify-content: space-between; }
  .actions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .actions button { padding: 0 4px; font-size: 0.85rem; }
  .pay { min-height: 52px; font-size: 1.05rem; }
  kbd { font: 0.7rem system-ui; opacity: 0.6; }
  @media (max-width: 767px) { kbd { display: none; } }
</style>
