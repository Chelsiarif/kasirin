<script lang="ts">
  import AuthLayout from '../components/AuthLayout.svelte';
  import { server, setupOwner } from '../state.svelte.ts';

  let name = $state('');
  let shop = $state('');
  let pin = $state('');
  let repeat = $state('');
  let show = $state(false);
  let error = $state('');
  let busy = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (pin !== repeat) { error = 'PIN dan ulangan PIN tidak sama'; return; }
    busy = true;
    error = '';
    try {
      await setupOwner(name.trim(), pin, shop.trim());
      location.hash = '#/kasir';
    } catch (err) {
      error = (err as Error).message;
      busy = false;
    }
  }
</script>

<AuthLayout>
  {#if !server.local}
    <div class="stack">
      <h1>Toko belum disiapkan</h1>
      <p class="muted">Buat akun pemilik dulu dari komputer kasir, lalu muat ulang halaman ini.</p>
    </div>
  {:else}
    <form class="stack" onsubmit={submit}>
      <div><h1>Buat akun pemilik</h1><p class="muted small">Hanya sekali. Akun kasir dibuat nanti lewat menu Karyawan.</p></div>
      <label>Nama Anda <input bind:value={name} required maxlength="40" autocomplete="username" placeholder="Misalnya: Bu Sari" /></label>
      <label>Nama toko <input bind:value={shop} maxlength="60" placeholder="Misalnya: Warung Berkah" /></label>
      <label>PIN (6 angka) <input type={show ? 'text' : 'password'} inputmode="numeric" maxlength="6" pattern={'[0-9]{6}'} bind:value={pin} required autocomplete="new-password" /></label>
      <label>Ulangi PIN <input type={show ? 'text' : 'password'} inputmode="numeric" maxlength="6" pattern={'[0-9]{6}'} bind:value={repeat} required autocomplete="new-password" /></label>
      <label class="check"><input type="checkbox" bind:checked={show} /> Tampilkan PIN</label>
      <p class="small muted">Catat PIN ini. PIN pemilik tidak bisa dilihat lagi setelah disimpan.</p>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <button class="primary" disabled={busy}>{busy ? 'Menyiapkan...' : 'Buat akun dan mulai'}</button>
    </form>
  {/if}
</AuthLayout>
