<script lang="ts">
  import { onMount } from 'svelte';
  import type { Component } from 'svelte';
  import Avatar from './components/Avatar.svelte';
  import Icon from './components/Icon.svelte';
  import type { IconName } from './components/Icon.svelte';
  import SyncStatus from './components/SyncStatus.svelte';
  import Toasts from './components/Toasts.svelte';
  import Customers from './pages/Customers.svelte';
  import { listenPos } from './keyboard.ts';
  import Login from './pages/Login.svelte';
  import Monitor from './pages/Monitor.svelte';
  import Pos from './pages/Pos.svelte';
  import Products from './pages/Products.svelte';
  import Reports from './pages/Reports.svelte';
  import Settings from './pages/Settings.svelte';
  import Setup from './pages/Setup.svelte';
  import Shifts from './pages/Shifts.svelte';
  import Staff from './pages/Staff.svelte';
  import { auth, data, init, isOwner, pendingScan, persistCart, reloadForUpdate, server, signOut, ui, update } from './state.svelte.ts';

  const pages: { id: string; label: string; icon: IconName; view: Component; owner?: boolean }[] = [
    { id: 'kasir', label: 'Kasir', icon: 'cart', view: Pos },
    { id: 'barang', label: 'Barang', icon: 'box', view: Products },
    { id: 'bon', label: 'Bon', icon: 'book', view: Customers },
    { id: 'shift', label: 'Shift', icon: 'clock', view: Shifts },
    { id: 'laporan', label: 'Laporan', icon: 'chart', view: Reports },
    { id: 'karyawan', label: 'Karyawan', icon: 'users', view: Staff, owner: true },
    { id: 'setelan', label: 'Setelan', icon: 'gear', view: Settings },
  ];

  const routeOf = () => location.hash.slice(2) || 'kasir';
  let route = $state(routeOf());
  let collapsed = $state(localStorage.getItem('nav') === '1');
  const menu = $derived(pages.filter((p) => !p.owner || isOwner()));
  const page = $derived(menu.find((p) => p.id === route) ?? menu[0]);

  const toggle = () => {
    collapsed = !collapsed;
    localStorage.setItem('nav', collapsed ? '1' : '0');
  };

  $effect(persistCart);
  // Scan dari halaman mana pun: pindah ke Kasir dan masukkan barangnya.
  $effect(() => {
    if (!auth.session || page.id === 'kasir' || route === 'pantau') return;
    const none = () => {};
    const onScan = (code: string) => { pendingScan.code = code; location.hash = '#/kasir'; };
    return listenPos({ onScan, onSearch: none, onPay: none, onHold: none, onStep: none }, true);
  });
  onMount(() => { void init(); });
</script>

<svelte:window onhashchange={() => (route = routeOf())} />

{#if route === 'pantau'}
  <Monitor />
{:else if !ui.ready}
  <p class="empty">Memuat Kasirin...</p>
{:else if server.needsSetup}
  <Setup />
{:else if !auth.session}
  <Login />
{:else}
  {const user = $derived(auth.session.user)}
  <div class={['shell', { collapsed }]}>
    <nav aria-label="Menu utama">
      <button type="button" class="ghost toggle" onclick={toggle} aria-label="Ciutkan menu" aria-expanded={!collapsed}><Icon name="menu" /><span>Kasirin</span></button>
      {#each menu as p (p.id)}
        <a href="#/{p.id}" class={{ active: p.id === page.id }} aria-current={p.id === page.id ? 'page' : undefined} title={p.label}>
          <Icon name={p.icon} size={22} /><span>{p.label}</span>
        </a>
      {/each}
      <div class="me">
        <Avatar name={user.name} size={36} />
        <span class="who"><strong>{user.name}</strong><small>{user.role === 'owner' ? 'Pemilik' : 'Kasir'}</small></span>
      </div>
    </nav>
    <div class="main">
      <header>
        <div class="grow title">
          <h1>{page.label}</h1>
          <span class="small muted">{data.settings?.name ?? 'Kasirin'} · {user.name}</span>
        </div>
        <a class={['badge', 'shift', data.shift ? 'ok' : 'warn']} href="#/shift">{data.shift ? 'Shift buka' : 'Shift tutup'}</a>
        <SyncStatus />
        <button type="button" class="icon" onclick={signOut} aria-label="Keluar" title="Keluar"><Icon name="logout" size={18} /></button>
      </header>
      {#if ui.authExpired}<p class="banner">Sesi sinkronisasi berakhir. Keluar lalu masuk lagi saat online.</p>{/if}
      {#if update.ready}<p class="banner">Versi baru tersedia. <button type="button" onclick={reloadForUpdate}>Muat ulang</button></p>{/if}
      <main>
        {#key page.id}<div class="view"><page.view /></div>{/key}
      </main>
    </div>
  </div>
{/if}
<Toasts />

<style>
  .shell { display: grid; grid-template-columns: 200px minmax(0, 1fr); height: 100dvh; }
  .shell.collapsed { grid-template-columns: 68px minmax(0, 1fr); }
  nav { display: flex; flex-direction: column; gap: 4px; min-height: 0; padding: 10px; overflow-y: auto; background: var(--navy); }
  nav a, .toggle { display: flex; align-items: center; gap: 12px; flex: none; min-height: 46px; padding: 0 13px; border-radius: var(--radius); color: #cbd5e1; text-decoration: none; transition: background 0.15s, color 0.15s; }
  nav a.active { background: var(--slate); color: #fff; font-weight: 600; box-shadow: inset 3px 0 0 #fff; }
  nav a:hover, .toggle:hover:not(:disabled) { background: var(--slate); color: #fff; }
  .toggle { justify-content: flex-start; margin-bottom: 8px; font-weight: 700; }
  .me { display: flex; align-items: center; gap: 10px; margin-top: auto; padding: 10px 6px 2px; border-top: 1px solid #334155; color: #fff; }
  .who { display: grid; min-width: 0; line-height: 1.25; }
  .who > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .who small { color: #94a3b8; }
  .collapsed nav span:not(:global(.avatar)) { display: none; }
  .main { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
  header { display: flex; align-items: center; gap: 8px; padding: 8px 14px; border-bottom: 1px solid var(--line); background: var(--surface); }
  .title { display: grid; line-height: 1.25; }
  .title > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .shift { text-decoration: none; }
  main { flex: 1; min-height: 0; overflow-y: auto; }
  .view { height: 100%; animation: rise 0.2s ease-out; }
  .banner { padding: 6px 12px; border-bottom: 1px solid #efd3b3; background: #fdf8f1; color: var(--amber); font-size: 0.85rem; }
  .banner button { min-height: 32px; }

  @media (max-width: 1099px) and (min-width: 768px) {
    .shell { grid-template-columns: 68px minmax(0, 1fr); }
    nav span:not(:global(.avatar)), .toggle { display: none; }
  }
  @media (max-width: 767px) {
    .shell, .shell.collapsed { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; }
    nav { order: 2; flex-direction: row; gap: 2px; padding: 4px 2px calc(4px + env(safe-area-inset-bottom)); overflow: visible; }
    nav a, .collapsed nav a { flex: 1; flex-direction: column; justify-content: center; gap: 2px; min-width: 0; min-height: 52px; padding: 0; font-size: 0.65rem; }
    nav a.active { box-shadow: inset 0 3px 0 #fff; }
    nav span:not(:global(.avatar)), .collapsed nav span:not(:global(.avatar)) { display: block; }
    .toggle, .me, .shift { display: none; }
    header { gap: 4px; padding: 6px 8px; }
  }
</style>
