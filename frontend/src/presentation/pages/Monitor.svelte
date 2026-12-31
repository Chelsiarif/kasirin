<script lang="ts">
  import { cloudConfigured, connectCloud } from '../../data/firebase.ts';
  import type { Overview } from '../../data/firebase.ts';
  import { rp, waktu } from '../format.ts';

  let email = $state('');
  let password = $state('');
  let error = $state('');
  let busy = $state(false);
  let overview = $state.raw<Overview>();
  let cloud: Awaited<ReturnType<typeof connectCloud>> | undefined;

  async function load(signIn: boolean) {
    busy = true;
    error = '';
    try {
      cloud ??= await connectCloud();
      if (signIn) await cloud.signIn(email, password);
      overview = await cloud.overview();
      password = '';
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      error = code.includes('permission') ? 'Akun ini bukan anggota toko.'
        : code.startsWith('auth/') ? 'Email atau kata sandi salah, atau server tidak terjangkau.'
        : 'Tidak bisa mengambil data. Periksa koneksi internet.';
    } finally {
      busy = false;
    }
  }

  async function signOut() {
    await cloud?.signOut();
    overview = undefined;
  }
</script>

<div class="scroll">
  <div class="page">
    <div class="row">
      <h1 class="grow">Pantau toko</h1>
      <a href="#/kasir">Kembali</a>
    </div>

    {#if !cloudConfigured}
      <p class="card">Cloud belum dikonfigurasi. Isi variabel <code>VITE_FIREBASE_*</code> di <code>.env</code> lalu build ulang (lihat README).</p>
    {:else if !overview}
      <form class="card stack" onsubmit={(e) => { e.preventDefault(); void load(true); }}>
        <label>Email pemilik <input type="email" bind:value={email} required autocomplete="username" /></label>
        <label>Kata sandi <input type="password" bind:value={password} required autocomplete="current-password" /></label>
        {#if error}<p class="error" role="alert">{error}</p>{/if}
        <button class="primary" disabled={busy}>{busy ? 'Memuat...' : 'Masuk'}</button>
      </form>
    {:else}
      <div class="row">
        <button type="button" class="primary" onclick={() => load(false)} disabled={busy}>Muat ulang</button>
        <button type="button" onclick={signOut}>Keluar</button>
      </div>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <section class="card">
        <h2>Ringkasan harian</h2>
        <ul class="list">
          {#each overview.days as d (d.date)}
            <li><span class="grow">{d.date} <span class="small muted">{d.count} transaksi</span></span><span class="money">{rp(d.revenue)}</span><span class="badge ok">Laba {rp(d.profit)}</span></li>
          {:else}<li class="muted">Belum ada data.</li>{/each}
        </ul>
      </section>
      <section class="card">
        <h2>Transaksi terakhir</h2>
        <ul class="list">
          {#each overview.sales as s (s.id)}
            <li><span class="grow">{s.receiptNo} <span class="small muted">{waktu(s.createdAt)} · {s.userName}</span></span>{#if s.voided}<span class="badge bad">Batal</span>{/if}<span class="money">{rp(s.total)}</span></li>
          {:else}<li class="muted">Belum ada data.</li>{/each}
        </ul>
      </section>
      <section class="card">
        <h2>Stok menipis</h2>
        <ul class="list">
          {#each overview.lowStock as p (p.id)}
            <li><span class="grow">{p.name}</span><span class="badge warn">{p.stock} {p.unit}</span></li>
          {:else}<li class="muted">Semua stok aman.</li>{/each}
        </ul>
      </section>
    {/if}
  </div>
</div>

<style>
  .scroll { height: 100%; overflow-y: auto; }
</style>
