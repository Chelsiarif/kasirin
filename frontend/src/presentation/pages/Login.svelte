<script lang="ts">
  import { onMount } from 'svelte';
  import type { Role } from '@kasirin/shared';
  import AuthLayout from '../components/AuthLayout.svelte';
  import Avatar from '../components/Avatar.svelte';
  import Icon from '../components/Icon.svelte';
  import Modal from '../components/Modal.svelte';
  import PinPad from '../components/PinPad.svelte';
  import { addAccount, savedOwners, server, signIn, toast } from '../state.svelte.ts';

  let name = $state('');
  let typed = $state('');
  let error = $state('');
  let saved = $state.raw<string[]>([]);
  let adding = $state<{ owner: string; ownerPin: string; name: string; pin: string; role: Role }>();
  let addError = $state('');
  let busy = $state(false);
  let show = $state(false);
  const secure = window.isSecureContext;

  // Hanya pemilik yang ditampilkan; kasir masuk dengan mengetik namanya.
  const owners = $derived.by(() => {
    const list = server.accounts.map((a) => a.name);
    for (const n of saved) if (!list.some((o) => o.toLowerCase() === n.toLowerCase())) list.push(n);
    return list;
  });
  const isOwnerAccount = $derived(owners.some((o) => o.toLowerCase() === name.toLowerCase()));

  onMount(async () => { saved = await savedOwners(); });

  async function submit(pin: string) {
    error = '';
    try {
      await signIn(name, pin);
      return true;
    } catch (err) {
      error = (err as Error).message;
      return false;
    }
  }
  const pick = (value: string) => { name = value; error = ''; };
  const back = () => { name = ''; typed = ''; error = ''; };

  const openAdd = () => { adding = { owner: owners[0] ?? '', ownerPin: '', name: '', pin: '', role: 'cashier' }; addError = ''; show = false; };
  async function add(e: SubmitEvent) {
    e.preventDefault();
    const { owner, ownerPin, ...account } = adding!;
    busy = true;
    addError = '';
    try {
      await addAccount(owner.trim(), ownerPin, account);
      adding = undefined;
      toast(`Akun ${account.name} dibuat`);
      pick(account.name.trim());
    } catch (err) {
      addError = err instanceof TypeError ? 'Butuh koneksi ke server' : (err as Error).message;
    } finally {
      busy = false;
    }
  }
</script>

<AuthLayout>
  <div class="stack center">
    {#if !secure}<p class="error">Halaman ini harus dibuka lewat HTTPS atau localhost.</p>{/if}
    {#if name}
      <Avatar {name} size={64} />
      <div><h1>{name}</h1><p class="muted small">Masukkan PIN 6 digit</p></div>
      {#if secure && !adding}<PinPad onfull={submit} />{/if}
      <p class="error small message" role="alert">{error}</p>
      <button type="button" class="ghost" onclick={back}><Icon name="users" size={18} /> Ganti akun</button>
      {#if isOwnerAccount}<p class="small muted">Lupa PIN? Di komputer kasir, buka menu Start → <strong>Reset PIN Pemilik Kasirin</strong>.</p>{/if}
    {:else}
      <div><h1>Selamat datang</h1><p class="muted small">Pilih pemilik, atau ketik nama akun Anda</p></div>
      <div class="accounts">
        {#each owners as o (o)}
          <button type="button" class="account" onclick={() => pick(o)}>
            <Avatar name={o} />
            <span class="grow"><strong>{o}</strong><span class="small muted">Pemilik</span></span>
          </button>
        {/each}
      </div>
      <form class="row other" onsubmit={(e) => { e.preventDefault(); pick(typed.trim()); }}>
        <input class="grow" aria-label="Nama pengguna" placeholder="Akun lain: ketik nama" bind:value={typed} autocomplete="username" autocapitalize="none" maxlength="40" required />
        <button class="primary">Lanjut</button>
      </form>
      <button type="button" class="other" onclick={openAdd}><Icon name="userPlus" size={18} /> Tambah akun</button>
    {/if}
  </div>
</AuthLayout>

{#if adding}
  <Modal title="Tambah akun" onclose={() => (adding = undefined)}>
    <form class="stack" onsubmit={add}>
      <p class="small muted">Perlu persetujuan pemilik.</p>
      <label>Nama pemilik <input bind:value={adding.owner} required maxlength="40" autocapitalize="none" /></label>
      <label>PIN pemilik <input type="password" inputmode="numeric" maxlength="6" pattern={'[0-9]{6}'} bind:value={adding.ownerPin} required autocomplete="off" /></label>
      <label>Nama akun baru <input bind:value={adding.name} required maxlength="40" autocomplete="off" /></label>
      <label>PIN akun baru (6 angka) <input type={show ? 'text' : 'password'} inputmode="numeric" maxlength="6" pattern={'[0-9]{6}'} bind:value={adding.pin} required autocomplete="new-password" /></label>
      <label class="check"><input type="checkbox" bind:checked={show} /> Tampilkan PIN akun baru</label>
      <label>Peran <select bind:value={adding.role}><option value="cashier">Kasir</option><option value="owner">Pemilik</option></select></label>
      {#if addError}<p class="error" role="alert">{addError}</p>{/if}
      <button class="primary" disabled={busy}>{busy ? 'Menyimpan...' : 'Buat akun'}</button>
    </form>
  </Modal>
{/if}

<style>
  .center { justify-items: center; text-align: center; gap: 14px; }
  .message { min-height: 1.4em; margin-block: -6px; }
  .accounts { display: grid; gap: 8px; width: 100%; max-height: 40dvh; overflow-y: auto; }
  .account { justify-content: flex-start; gap: 12px; min-height: 64px; text-align: left; }
  .account .grow { display: grid; overflow-wrap: anywhere; }
  .other { width: 100%; flex-wrap: nowrap; }
</style>
