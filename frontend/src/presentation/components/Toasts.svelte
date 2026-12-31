<script lang="ts">
  import { ui } from '../state.svelte.ts';
</script>

<div class="toasts" aria-live="polite">
  {#each ui.toasts as t (t.id)}<div class="toast {t.kind}">{t.text}</div>{/each}
</div>

<style>
  .toasts { position: fixed; top: 8px; left: 50%; z-index: 50; display: grid; gap: 6px; justify-items: center; width: max-content; max-width: calc(100vw - 24px); transform: translateX(-50%); pointer-events: none; }
  .toast { padding: 8px 14px; border-radius: 999px; background: var(--navy); color: #fff; font-size: 0.85rem; box-shadow: var(--lift); animation: rise 0.2s ease-out; }
  .toast.warn { background: var(--amber); }
  .toast.bad { background: var(--red); }
</style>
