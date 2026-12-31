<script lang="ts">
  import Icon from './Icon.svelte';

  /** onfull dipanggil otomatis saat 6 digit terisi; bila gagal (false) isian dikosongkan. */
  let { onfull }: { onfull: (pin: string) => Promise<boolean> } = $props();

  let pin = $state('');
  let busy = $state(false);
  let wrong = $state(false);

  async function push(digit: string) {
    if (busy || pin.length >= 6) return;
    wrong = false;
    pin += digit;
    if (pin.length < 6) return;
    busy = true;
    if (!(await onfull(pin))) { pin = ''; wrong = true; }
    busy = false;
  }
  const erase = () => { if (!busy) pin = pin.slice(0, -1); };

  function onkeydown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return;
    if (/^\d$/.test(e.key)) void push(e.key);
    else if (e.key === 'Backspace') erase();
  }
</script>

<svelte:window {onkeydown} />

<div class="pin">
  <div class={['dots', { wrong }]} role="status" aria-label="{pin.length} dari 6 digit PIN terisi">
    {#each [0, 1, 2, 3, 4, 5] as i (i)}<span class={{ filled: i < pin.length }}></span>{/each}
  </div>
  <div class="keys" role="group" aria-label="Keypad PIN">
    {#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as d (d)}
      <button type="button" onclick={() => push(d)} disabled={busy}>{d}</button>
    {/each}
    <span></span>
    <button type="button" onclick={() => push('0')} disabled={busy}>0</button>
    <button type="button" class="ghost" onclick={erase} disabled={busy || !pin} aria-label="Hapus satu digit"><Icon name="backspace" size={24} /></button>
  </div>
</div>

<style>
  .pin { display: grid; justify-items: center; gap: 18px; }
  .dots { display: flex; gap: 14px; padding: 6px; }
  .dots span { width: 14px; height: 14px; border: 2px solid #94a3b8; border-radius: 50%; transition: background 0.12s, transform 0.12s; }
  .dots span.filled { background: var(--navy); border-color: var(--navy); transform: scale(1.15); }
  .dots.wrong { animation: shake 0.3s; }
  .dots.wrong span { border-color: var(--red); }
  .keys { display: grid; grid-template-columns: repeat(3, 72px); gap: 12px; }
  .keys button { height: 60px; padding: 0; font-size: 1.4rem; font-weight: 600; border-radius: 16px; }
  @keyframes shake { 25% { transform: translateX(-8px); } 75% { transform: translateX(8px); } }
</style>
