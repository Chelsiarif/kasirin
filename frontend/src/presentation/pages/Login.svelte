<script lang="ts">
  import { onMount } from 'svelte';
  import { savedNames, signIn } from '../state.svelte.ts';

  let name = $state('');
  let pin = $state('');
  let error = $state('');
  let busy = $state(false);
  let names = $state<string[]>([]);
  const secure = window.isSecureContext;

  onMount(async () => {
    names = await savedNames();
    if (names.length === 1) name = names[0];
  });

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = '';
    try {
      await signIn(name, pin);
    } catch (err) {
      error = (err as Error).message;
      pin = '';
    } finally {
      busy = false;
    }
  }
</script>

<main class="login">
  <form class="card stack" onsubmit={submit}>
    <div class="row">
      <img src="/icon.svg" width="44" height="44" alt="" />
      <div><h1>Kasirin</h1><p class="muted small">Masuk untuk mulai berjualan</p></div>
    </div>
    {#if !secure}<p class="error">Halaman ini harus dibuka lewat HTTPS atau localhost.</p>{/if}
    {#if names.length > 1}
      <div class="row">{#each names as n (n)}<button type="button" class={{ on: name === n }} onclick={() => (name = n)}>{n}</button>{/each}</div>
    {/if}
    <label>Nama pengguna <input bind:value={name} autocomplete="username" autocapitalize="none" required /></label>
    <label>PIN (6 digit) <input type="password" inputmode="numeric" maxlength="6" bind:value={pin} autocomplete="current-password" required /></label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button class="primary" disabled={busy || !secure}>{busy ? 'Memeriksa...' : 'Masuk'}</button>
    <a class="small muted" href="#/pantau">Pantau toko dari jauh (pemilik)</a>
  </form>
</main>

<style>
  .login { display: grid; place-items: center; min-height: 100%; padding: 16px; }
  form { width: min(360px, 100%); padding: 22px; }
</style>
