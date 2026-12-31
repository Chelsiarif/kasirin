<script lang="ts">
  import type { PublicUser, Role } from '@kasirin/shared';
  import Avatar from '../components/Avatar.svelte';
  import Icon from '../components/Icon.svelte';
  import Modal from '../components/Modal.svelte';
  import { api, auth, toast } from '../state.svelte.ts';

  let users = $state.raw<PublicUser[]>([]);
  let loading = $state(true);
  let adding = $state<{ name: string; pin: string; role: Role }>();
  let reset = $state<PublicUser>();
  let resetPin = $state('');
  let show = $state(false);

  const token = () => auth.session!.token;

  async function load() {
    users = await api.users(token()).catch(() => []);
    loading = false;
  }
  void load();

  /** Pengelolaan akun hanya online: PIN tidak pernah disimpan di antrean. */
  async function run(action: () => Promise<unknown>, done: string) {
    try {
      await action();
      toast(done);
      await load();
    } catch (error) {
      toast(error instanceof TypeError ? 'Butuh koneksi ke server' : (error as Error).message, 'warn');
    }
  }

  const openAdd = () => { adding = { name: '', pin: '', role: 'cashier' }; show = false; };
  const openReset = (u: PublicUser) => { reset = u; resetPin = ''; show = false; };
  function add(e: SubmitEvent) {
    e.preventDefault();
    const body = { ...adding! };
    void run(async () => { await api.createUser(token(), body); adding = undefined; }, `Akun ${body.name} dibuat`);
  }
  function changePin(e: SubmitEvent) {
    e.preventDefault();
    void run(async () => { await api.updateUser(token(), reset!.id, { pin: resetPin }); reset = undefined; }, 'PIN diganti');
  }
</script>

<div class="page">
  <div class="row">
    <p class="grow muted">Buat akun untuk setiap karyawan agar transaksi tercatat atas namanya.</p>
    <button type="button" class="primary" onclick={openAdd}><Icon name="userPlus" /> Tambah karyawan</button>
  </div>

  <ul class="people">
    {#each users as u (u.id)}
      <li class={['card', 'person', { off: !u.active }]}>
        <Avatar name={u.name} size={48} />
        <div class="grow">
          <strong>{u.name}</strong>
          <div class="row">
            <span class="badge">{u.role === 'owner' ? 'Pemilik' : 'Kasir'}</span>
            <span class={['badge', u.active ? 'ok' : 'bad']}>{u.active ? 'Aktif' : 'Nonaktif'}</span>
          </div>
        </div>
        <div class="row actions">
          <button type="button" class="grow" onclick={() => openReset(u)}>Ganti PIN</button>
          {#if u.id !== auth.session?.user.id}
            <button type="button" class={['grow', { danger: u.active }]} onclick={() => run(() => api.updateUser(token(), u.id, { active: !u.active }), 'Akun diperbarui')}>{u.active ? 'Nonaktifkan' : 'Aktifkan'}</button>
          {/if}
        </div>
      </li>
    {/each}
  </ul>
  {#if loading}<p class="empty">Memuat...</p>
  {:else if !users.length}<p class="empty">Daftar karyawan butuh koneksi ke server.</p>
  {:else if !users.some((u) => u.role === 'cashier')}<p class="empty">Belum ada akun kasir. Tekan "Tambah karyawan".</p>{/if}
</div>

{#if adding}
  <Modal title="Tambah karyawan" onclose={() => (adding = undefined)}>
    <form class="stack" onsubmit={add}>
      <label>Nama <input bind:value={adding.name} required maxlength="40" autocomplete="off" /></label>
      <label>PIN (6 angka) <input type={show ? 'text' : 'password'} inputmode="numeric" maxlength="6" pattern={'[0-9]{6}'} bind:value={adding.pin} required autocomplete="new-password" /></label>
      <label class="check"><input type="checkbox" bind:checked={show} /> Tampilkan PIN</label>
      <label>Peran <select bind:value={adding.role}><option value="cashier">Kasir</option><option value="owner">Pemilik</option></select></label>
      <button class="primary">Buat akun</button>
    </form>
  </Modal>
{:else if reset}
  <Modal title="Ganti PIN {reset.name}" onclose={() => (reset = undefined)}>
    <form class="stack" onsubmit={changePin}>
      <label>PIN baru (6 angka) <input type={show ? 'text' : 'password'} inputmode="numeric" maxlength="6" pattern={'[0-9]{6}'} bind:value={resetPin} required autocomplete="new-password" /></label>
      <label class="check"><input type="checkbox" bind:checked={show} /> Tampilkan PIN</label>
      <button class="primary">Simpan PIN</button>
    </form>
  </Modal>
{/if}

<style>
  .people { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; }
  .person { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
  .person.off { opacity: 0.65; }
  .person strong { overflow-wrap: anywhere; }
  .actions { width: 100%; }
</style>
