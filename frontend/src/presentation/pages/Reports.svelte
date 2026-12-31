<script lang="ts">
  import { summarize } from '@kasirin/shared';
  import type { DebtEntry, Sale, Void } from '@kasirin/shared';
  import { dayLabel, startOfDay, toCsv } from '../../domain/report.ts';
  import Icon from '../components/Icon.svelte';
  import Receipt from '../components/Receipt.svelte';
  import { angka, rp, waktu } from '../format.ts';
  import { data, isOwner, store, ui } from '../state.svelte.ts';

  const today = dayLabel(Date.now());
  let from = $state(today);
  let to = $state(today);
  let sales = $state.raw<Sale[]>([]);
  let voided = $state.raw(new Set<string>());
  let debtTotal = $state(0);
  let receipt = $state.raw<Sale>();
  let limit = $state(50);

  $effect(() => {
    void ui.version;
    void Promise.all([store.all<Sale>('sales'), store.all<Void>('voids'), store.all<DebtEntry>('debts')]).then(([s, v, d]) => {
      sales = s.sort((a, b) => b.createdAt - a.createdAt);
      voided = new Set(v.map((x) => x.saleId));
      const perCustomer: Record<string, number> = {};
      for (const x of d) perCustomer[x.customerId] = (perCustomer[x.customerId] ?? 0) + x.amount;
      debtTotal = Object.values(perCustomer).reduce((sum, n) => sum + Math.max(n, 0), 0);
    });
  });

  const preset = (days: number) => {
    from = dayLabel(startOfDay(Date.now(), days - 1));
    to = today;
  };
  const inRange = $derived(sales.filter((s) => { const d = dayLabel(s.createdAt); return d >= from && d <= to; }));
  const summary = $derived(summarize(inRange, voided));
  const daily = $derived.by(() => {
    const totals: Record<string, number> = {};
    for (const s of inRange) if (!voided.has(s.id)) totals[dayLabel(s.createdAt)] = (totals[dayLabel(s.createdAt)] ?? 0) + s.total;
    return Object.entries(totals).sort(([a], [b]) => a.localeCompare(b));
  });
  const peak = $derived(Math.max(1, ...daily.map(([, v]) => v)));
  const low = $derived(data.products.filter((p) => !p.deleted && (data.balances[p.id] ?? 0) <= p.minStock));
  const methods = { tunai: 'Tunai', qris: 'QRIS', transfer: 'Transfer', bon: 'Bon' };

  function exportCsv() {
    const rows: (string | number)[][] = [['No struk', 'Waktu', 'Kasir', 'Barang', 'Satuan', 'Jumlah', 'Harga', 'Subtotal', 'Diskon struk', 'Total struk', 'Status']];
    for (const s of [...inRange].reverse()) {
      for (const i of s.items) {
        rows.push([s.receiptNo, waktu(s.createdAt), s.userName, i.name, i.unitName, i.qty, i.price, i.qty * i.price, s.discount, s.total, voided.has(s.id) ? 'Batal' : 'Sah']);
      }
    }
    const url = URL.createObjectURL(new Blob(['﻿', toCsv(rows)], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `kasirin-${from}-${to}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

<div class="page">
  <div class="row">
    {#each [[1, 'Hari ini'], [7, '7 hari'], [30, '30 hari']] as const as [days, label] (days)}
      <button type="button" class={{ on: to === today && from === dayLabel(startOfDay(Date.now(), days - 1)) }} onclick={() => preset(days)}>{label}</button>
    {/each}
  </div>
  <div class="fields">
    <label>Dari <input type="date" bind:value={from} max={to} /></label>
    <label>Sampai <input type="date" bind:value={to} min={from} max={today} /></label>
  </div>

  {#if isOwner()}
    <div class="fields">
      {#each [['wallet', 'Penjualan', rp(summary.revenue), ''], ['trend', 'Laba kotor', rp(summary.profit), 'profit'], ['receipt', 'Transaksi', angka(summary.count), ''], ['cash', 'Rata-rata', rp(summary.count ? Math.round(summary.revenue / summary.count) : 0), '']] as const as [icon, label, value, tone] (label)}
        <div class="card kpi"><span class="kpi-icon"><Icon name={icon} size={22} /></span><div><div class="small muted">{label}</div><div class={['big', 'money', tone]}>{value}</div></div></div>
      {/each}
    </div>

    <section class="card">
      <h2>Metode bayar</h2>
      <ul class="list">
        {#each Object.entries(methods) as [key, label] (key)}
          <li><span class="grow">{label}</span><strong class="money">{rp(summary.byMethod[key as keyof typeof methods])}</strong></li>
        {/each}
      </ul>
    </section>

    {#if daily.length > 1}
      <section class="card stack">
        <h2>Per hari</h2>
        {#each daily as [day, value] (day)}
          <div class="bar">
            <span class="small">{day.slice(5)}</span>
            <span class="track"><span style="width: {(value / peak) * 100}%"></span></span>
            <span class="small money">{rp(value)}</span>
          </div>
        {/each}
      </section>
    {/if}

    <section class="card">
      <h2>Produk terlaris</h2>
      <ul class="list">
        {#each summary.top.slice(0, 10) as t (t.productId)}
          <li><span class="grow">{t.name}</span><span class="muted">{angka(t.qty)} {data.productMap.get(t.productId)?.units[0].name ?? ''}</span><strong class="money">{rp(t.revenue)}</strong></li>
        {:else}<li class="muted">Belum ada penjualan.</li>{/each}
      </ul>
    </section>

    <section class="card">
      <h2>Perlu perhatian</h2>
      <p class="small">Bon berjalan: <strong>{rp(debtTotal)}</strong></p>
      <p class="small">Stok menipis: <strong>{low.length}</strong> barang</p>
      <ul class="list">
        {#each low.slice(0, 10) as p (p.id)}
          <li><span class="grow">{p.name}</span><span class="badge warn">{angka(data.balances[p.id] ?? 0)} {p.units[0].name}</span></li>
        {/each}
      </ul>
    </section>
  {/if}

  <section class="card stack">
    <div class="row">
      <h2 class="grow">Riwayat transaksi</h2>
      {#if isOwner()}<button type="button" onclick={exportCsv} disabled={!inRange.length}>Ekspor CSV</button>{/if}
    </div>
    <ul class="list">
      {#each inRange.slice(0, limit) as s (s.id)}
        <li>
          <div class="grow">
            <strong>{s.receiptNo}</strong>
            <div class="small muted">{waktu(s.createdAt)} · {s.userName}</div>
          </div>
          {#if voided.has(s.id)}<span class="badge bad">Batal</span>{/if}
          <span class="money">{rp(s.total)}</span>
          <button type="button" onclick={() => (receipt = s)}>Struk</button>
        </li>
      {:else}<li class="muted">Tidak ada transaksi pada rentang ini.</li>{/each}
    </ul>
    {#if inRange.length > limit}<button type="button" onclick={() => (limit += 50)}>Tampilkan lebih banyak</button>{/if}
    <p class="small muted">Perangkat baru hanya mengunduh riwayat 90 hari terakhir.</p>
  </section>
</div>

{#if receipt}<Receipt sale={receipt} onclose={() => (receipt = undefined)} />{/if}

<style>
  .profit { color: var(--green); }
  .kpi { display: flex; align-items: center; gap: 12px; }
  .kpi-icon { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: var(--radius); background: var(--bg); }
  .bar:hover .track span { background: var(--navy); }
  @media (max-width: 1099px) {
    .kpi { padding: 12px; }
    .kpi-icon { display: none; }
    .kpi .big { font-size: 1.2rem; }
  }
  .bar { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; align-items: center; gap: 8px; }
  .track { height: 10px; border-radius: 5px; background: var(--bg); }
  .track span { display: block; height: 100%; border-radius: 5px; background: var(--slate); transition: width 0.4s ease-out; }
</style>
