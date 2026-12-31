<script lang="ts" module>
  /** Fokus elemen saat dialog terbuka (dijalankan setelah showModal, jadi tidak direbut tombol Tutup). */
  export const focusOnOpen = (node: HTMLElement) => {
    queueMicrotask(() => {
      node.focus();
      if (node instanceof HTMLInputElement) node.select();
    });
  };
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let { title, onclose, children, sheet = false }: { title: string; onclose: () => void; children: Snippet; sheet?: boolean } = $props();

  // <dialog> bawaan sudah memberi fokus terperangkap, Esc, dan latar gelap.
  const open = (node: HTMLDialogElement) => {
    node.showModal();
    return () => node.close();
  };
</script>

<dialog {@attach open} class={{ sheet }} aria-label={title} oncancel={(e) => { e.preventDefault(); onclose(); }}>
  <header>
    <h2>{title}</h2>
    <button type="button" class="ghost icon" onclick={onclose} aria-label="Tutup"><Icon name="x" /></button>
  </header>
  <div class="content">{@render children()}</div>
</dialog>

<style>
  dialog { width: min(520px, calc(100vw - 16px)); max-height: calc(100dvh - 16px); padding: 0; border: 1px solid var(--line); border-radius: 14px; color: var(--text); }
  dialog { box-shadow: var(--lift); animation: rise 0.2s ease-out; }
  dialog::backdrop { background: rgb(15 23 42 / 0.55); }
  dialog.sheet { width: 100%; max-width: 100%; margin: auto 0 0; border-radius: 16px 16px 0 0; }
  header { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 8px 6px 16px; border-bottom: 1px solid var(--line); background: var(--surface); }
  .content { padding: 14px 16px 16px; }
</style>
