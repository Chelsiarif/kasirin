<script lang="ts">
  import type { Snippet } from 'svelte';
  import { reloadForUpdate, update } from '../state.svelte.ts';
  import Icon from './Icon.svelte';

  let { children }: { children: Snippet } = $props();
</script>

<main class="auth">
  <section class="brand">
    <div class="logo"><img src="/icon.svg" width="44" height="44" alt="" /><strong>Kasirin</strong></div>
    <div class="pitch">
      <p class="headline">Kasir toko yang cepat dan tetap jalan tanpa internet.</p>
      <ul>
        <li><Icon name="scan" size={18} /> Scan barcode kamera dan USB</li>
        <li><Icon name="chart" size={18} /> Stok, bon, dan laporan laba</li>
        <li><Icon name="shield" size={18} /> Akun terpisah untuk pemilik dan kasir</li>
      </ul>
    </div>
  </section>
  <section class="panel">
    {#if update.ready}<p class="banner">Versi baru tersedia. <button type="button" onclick={reloadForUpdate}>Muat ulang</button></p>{/if}
    <div class="box">{@render children()}</div>
  </section>
</main>

<style>
  .auth { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); min-height: 100%; }
  .brand { display: flex; flex-direction: column; justify-content: space-between; gap: 24px; padding: 40px; background: var(--navy); color: #fff; }
  .logo { display: flex; align-items: center; gap: 12px; font-size: 1.2rem; }
  .logo img { border: 1px solid #334155; border-radius: 12px; }
  .pitch { margin-block: auto; max-width: 400px; }
  .headline { font-size: 1.8rem; font-weight: 700; line-height: 1.25; }
  ul { display: grid; gap: 12px; margin: 24px 0 0; padding: 0; list-style: none; color: #cbd5e1; }
  li { display: flex; align-items: center; gap: 10px; }
  .panel { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 24px 16px; }
  .box { width: min(380px, 100%); animation: rise 0.25s ease-out; }
  .banner { padding: 6px 12px; color: var(--amber); font-size: 0.85rem; }
  @media (max-width: 767px) {
    .auth { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr; }
    .brand { padding: 14px 16px; }
    .pitch { display: none; }
    .panel { justify-content: flex-start; }
  }
</style>
