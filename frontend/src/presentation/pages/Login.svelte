<script lang="ts">
  import { onMount } from 'svelte';
  import type { Role } from '@kasirin/shared';
  import AuthLayout from '../components/AuthLayout.svelte';
  import Avatar from '../components/Avatar.svelte';
  import Icon from '../components/Icon.svelte';
  import PinPad from '../components/PinPad.svelte';
  import { savedNames, server, signIn } from '../state.svelte.ts';

  let chosen = $state('');
  let typed = $state('');
  let other = $state(false);
  let error = $state('');
  let saved = $state.raw<string[]>([]);
  const secure = window.isSecureContext;
  const roleName: Record<Role, string> = { owner: 'Pemilik', cashier: 'Kasir' };

  // Akun dari server (hanya di komputer kasir) digabung dengan yang pernah masuk di perangkat ini.
  const accounts = $derived.by(() => {
    const list: { name: string; role?: Role }[] = [...server.accounts];
    for (const name of saved) if (!list.some((a) => a.name.toLowerCase() === name.toLowerCase())) list.push({ name });
    return list;
  });
  const name = $derived(chosen || (accounts.length === 1 && !other ? accounts[0].name : ''));
  const isOwnerAccount = $derived(accounts.some((a) => a.name === name && a.role === 'owner'));

  onMount(async () => { saved = await savedNames(); });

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
  const pick = (value: string) => { chosen = value; error = ''; };
  const back = () => { chosen = ''; typed = ''; other = true; error = ''; };
</script>

<AuthLayout>
  <div class="stack center">
    {#if !secure}<p class="error">Halaman ini harus dibuka lewat HTTPS atau localhost.</p>{/if}
    {#if name}
      <Avatar {name} size={64} />
      <div><h1>{name}</h1><p class="muted small">Masukkan PIN 6 digit</p></div>
      {#if secure}<PinPad onfull={submit} />{/if}
      <p class="error small message" role="alert">{error}</p>
      <button type="button" class="ghost" onclick={back}><Icon name="users" size={18} /> Ganti akun</button>
      {#if isOwnerAccount}<p class="small muted">Lupa PIN? Di komputer kasir, buka menu Start → <strong>Reset PIN Pemilik Kasirin</strong>.</p>{/if}
    {:else}
      <div><h1>Selamat datang</h1><p class="muted small">Pilih akun untuk mulai berjualan</p></div>
      <div class="accounts">
        {#each accounts as a (a.name)}
          <button type="button" class="account" onclick={() => pick(a.name)}>
            <Avatar name={a.name} />
            <span class="grow"><strong>{a.name}</strong>{#if a.role}<span class="small muted">{roleName[a.role]}</span>{/if}</span>
          </button>
        {/each}
      </div>
      <form class="row other" onsubmit={(e) => { e.preventDefault(); pick(typed.trim()); }}>
        <input class="grow" aria-label="Nama pengguna" placeholder={accounts.length ? 'Akun lain: ketik nama' : 'Ketik nama pengguna'} bind:value={typed} autocomplete="username" autocapitalize="none" maxlength="40" required />
        <button class="primary">Lanjut</button>
      </form>
    {/if}
  </div>
</AuthLayout>

<style>
  .center { justify-items: center; text-align: center; gap: 14px; }
  .message { min-height: 1.4em; margin-block: -6px; }
  .accounts { display: grid; gap: 8px; width: 100%; max-height: 46dvh; overflow-y: auto; }
  .account { justify-content: flex-start; gap: 12px; min-height: 64px; text-align: left; }
  .account .grow { display: grid; overflow-wrap: anywhere; }
  .other { width: 100%; flex-wrap: nowrap; }
</style>
