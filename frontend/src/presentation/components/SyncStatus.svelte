<script lang="ts">
  import { syncNow, ui } from '../state.svelte.ts';
  import Icon from './Icon.svelte';

  const label = $derived(ui.syncing ? 'Menyinkronkan...' : ui.online ? 'Online' : 'Offline');
</script>

<div class="row status">
  <span class="badge {ui.online ? 'ok' : 'warn'}" role="status">{label}</span>
  {#if ui.pending}<span class="badge warn" title="Antrean sync_outbox">{ui.pending} antre</span>{/if}
  {#if ui.failed}<a class="badge bad" href="#/setelan">{ui.failed} gagal</a>{/if}
  <button type="button" onclick={() => syncNow(true)} disabled={ui.syncing} aria-label="Sinkronkan Sekarang" title="Sinkronkan Sekarang">
    <Icon name="sync" size={18} /><span class="text">Sinkronkan Sekarang</span>
  </button>
</div>

<style>
  .status { gap: 6px; flex-wrap: nowrap; }
  a { text-decoration: none; }
  @media (max-width: 899px) {
    .text { display: none; }
    button { width: 44px; padding: 0; }
  }
</style>
