<script lang="ts">
  import type { PublicUser, Role } from '@kasirin/shared';
  import type { OutboxEntry } from '../../data/repo.ts';
  import { soundOn } from '../../data/scanner/feedback.ts';
  import { waktu } from '../format.ts';
  import { printerWidth } from '../print.ts';
  import { api, auth, data, isOwner, refresh, save, store, syncNow, toast, ui } from '../state.svelte.ts';

  let shop = $state({ name: '', address: '', footer: '' });
  let users = $state.raw<PublicUser[]>([]);
  let newUser = $state({ name: '', pin: '', role: 'cashier' as Role });
  let resetId = $state('');
  let resetPin = $state('');
  let failed = $state.raw<OutboxEntry[]>([]);
  let paper = $state(printerWidth());
  let sound = $state(soundOn());
  let shopLoaded = 0;

  const owner = isOwner();
  const token = () => auth.session!.token;

  $effect(() => {
    const s = data.settings;
    // hanya isi ulang bila versi di server berubah, agar ketikan tidak tertimpa sinkronisasi
    if (s && s.updatedAt !== shopLoaded) { shopLoaded = s.updatedAt; shop = { name: s.name, address: s.address, footer: s.footer }; }
  });
  $effect(() => {
    void ui.version;
    void store.outbox().then((all) => { failed = all.filter((e) => e.error); });
  });

  async function loadUsers() {
    if (owner) users = await api.users(token()).catch(() => []);
  }
  void loadUsers();

  async function saveShop(e: SubmitEvent) {
    e.preventDefault();
    await save('settings', { id: 'store', ...shop, updatedAt: Math.max(Date.now(), (data.settings?.updatedAt ?? 0) + 1) });
    toast('Data toko tersimpan');
  }

  /** Pengelolaan akun hanya online: PIN tidak pernah disimpan di antrean. */
  async function userAction(action: () => Promise<unknown>, done: string) {
    try {
      await action();
      toast(done);
      await loadUsers();
    } catch (error) {
      toast(error instanceof TypeError ? 'Butuh koneksi ke server' : (error as Error).message, 'warn');
    }
  }

  const addUser = (e: SubmitEvent) => {
    e.preventDefault();
    void userAction(async () => {
      await api.createUser(token(), { ...newUser });
      newUser = { name: '', pin: '', role: 'cashier' };
    }, 'Akun dibuat');
  };

  async function retry(seq: number) { await store.retry(seq); await refresh(); await syncNow(true); }
  async function discard(seq: number) { await store.discard(seq); await refresh(); await syncNow(true); }
  async function redownload() { await store.resetCursor(); await syncNow(true); }
</script>

<div class="page">
  {#if owner}
    <form class="card stack" onsubmit={saveShop}>
      <h2>Toko (tampil di struk)</h2>
      <label>Nama toko <input bind:value={shop.name} required maxlength="60" /></label>
      <label>Alamat <input bind:value={shop.address} maxlength="200" /></label>
      <label>Catatan bawah struk <input bind:value={shop.footer} maxlength="200" /></label>
      <button class="primary">Simpan</button>
    </form>

    <section class="card stack">
      <h2>Pengguna</h2>
      <ul class="list">
        {#each users as u (u.id)}
          <li>
            <span class="grow">{u.name} <span class="small muted">{u.role === 'owner' ? 'Pemilik' : 'Kasir'}</span></span>
            {#if !u.active}<span class="badge bad">Nonaktif</span>{/if}
            <button type="button" onclick={() => { resetId = resetId === u.id ? '' : u.id; resetPin = ''; }}>Ganti PIN</button>
            {#if u.id !== auth.session?.user.id}
              <button type="button" onclick={() => userAction(() => api.updateUser(token(), u.id, { active: !u.active }), 'Akun diperbarui')}>{u.active ? 'Nonaktifkan' : 'Aktifkan'}</button>
            {/if}
            {#if resetId === u.id}
              <form class="row reset" onsubmit={(e) => { e.preventDefault(); void userAction(async () => { await api.updateUser(token(), u.id, { pin: resetPin }); resetId = ''; }, 'PIN diganti'); }}>
                <input class="grow" type="password" inputmode="numeric" maxlength="6" pattern={'[0-9]{6}'} placeholder="PIN baru 6 digit" bind:value={resetPin} required autocomplete="new-password" />
                <button class="primary">Simpan PIN</button>
              </form>
            {/if}
          </li>
        {:else}<li class="muted">Daftar pengguna butuh koneksi ke server.</li>{/each}
      </ul>
      <form class="stack" onsubmit={addUser}>
        <div class="fields">
          <label>Nama <input bind:value={newUser.name} required maxlength="40" autocomplete="off" /></label>
          <label>PIN <input type="password" inputmode="numeric" maxlength="6" pattern={'[0-9]{6}'} bind:value={newUser.pin} required autocomplete="new-password" /></label>
          <label>Peran <select bind:value={newUser.role}><option value="cashier">Kasir</option><option value="owner">Pemilik</option></select></label>
        </div>
        <button>Tambah pengguna</button>
      </form>
    </section>
  {/if}

  <section class="card stack">
    <h2>Perangkat ini</h2>
    <label>Lebar kertas struk
      <select bind:value={paper} onchange={() => localStorage.setItem('printer', paper)}><option value="58">58 mm</option><option value="80">80 mm</option></select>
    </label>
    <label class="check"><input type="checkbox" bind:checked={sound} onchange={() => localStorage.setItem('sound', sound ? '1' : '0')} /> Bunyi beep saat scan</label>
  </section>

  <section class="card stack">
    <h2>Sinkronisasi</h2>
    <p class="small">{ui.online ? 'Online' : 'Offline'} · {ui.pending} antre · terakhir {ui.lastSync ? waktu(ui.lastSync) : 'belum pernah'}</p>
    <div class="row">
      <button type="button" class="primary" onclick={() => syncNow(true)} disabled={ui.syncing}>Sinkronkan Sekarang</button>
      <button type="button" onclick={redownload} disabled={ui.syncing}>Unduh ulang data</button>
    </div>
    {#if failed.length}
      <h2 class="error">Ditolak server</h2>
      <ul class="list">
        {#each failed as f (f.seq)}
          <li>
            <span class="grow">{f.op.type}: {f.error}</span>
            <button type="button" onclick={() => retry(f.seq)}>Coba lagi</button>
            <button type="button" class="danger" onclick={() => discard(f.seq)}>Buang</button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <a class="small muted" href="#/pantau">Pantau toko dari jauh (cloud)</a>
</div>

<style>
  .check { display: flex; align-items: center; gap: 8px; }
  .reset { width: 100%; }
</style>
