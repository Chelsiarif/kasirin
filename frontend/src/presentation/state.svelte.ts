import type { Category, Customer, OpData, OpType, Product, Shift, StoreSettings, Role } from '@kasirin/shared';
import { registerSW } from 'virtual:pwa-register';
import { ApiError, createApi } from '../data/api.ts';
import type { SetupState } from '../data/api.ts';
import * as authData from '../data/auth.ts';
import type { Session } from '../data/auth.ts';
import { openLocal } from '../data/db.ts';
import type { LocalDb } from '../data/db.ts';
import { createStore } from '../data/repo.ts';
import type { LocalStore } from '../data/repo.ts';
import { sync } from '../data/sync.ts';
import type { CartLine } from '../domain/cart.ts';

export const api = createApi();
let db: LocalDb;
export let store: LocalStore;

export const ui = $state({
  ready: false, online: false, syncing: false, pending: 0, failed: 0, lastSync: 0, authExpired: false,
  /** naik setiap data lokal berubah; halaman memuat ulang daftarnya */
  version: 0,
  toasts: [] as { id: number; text: string; kind: 'ok' | 'warn' | 'bad' }[],
});

class Data {
  products = $state.raw<Product[]>([]);
  categories = $state.raw<Category[]>([]);
  customers = $state.raw<Customer[]>([]);
  settings = $state.raw<StoreSettings | undefined>(undefined);
  balances = $state.raw<Record<string, number>>({});
  /** shift terbuka pada laci perangkat ini */
  shift = $state.raw<Shift | undefined>(undefined);
  productMap = $derived(new Map(this.products.map((p) => [p.id, p])));
}
export const data = new Data();

class Auth { session = $state.raw<Session | null>(null); }
export const auth = new Auth();
export const isOwner = () => auth.session?.user.role === 'owner';

function savedCart(): { lines: CartLine[]; discount: number } {
  try {
    const saved = JSON.parse(localStorage.getItem('cart') ?? '{}');
    return { lines: Array.isArray(saved.lines) ? saved.lines : [], discount: Number(saved.discount) || 0 };
  } catch {
    return { lines: [], discount: 0 };
  }
}
/** Keranjang disimpan agar tidak hilang bila halaman dimuat ulang. */
export const cart = $state(savedCart());
export const persistCart = () => localStorage.setItem('cart', JSON.stringify(cart));

/** Barcode yang di-scan di luar halaman Kasir, diproses begitu halaman Kasir terbuka. */
export const pendingScan = { code: '' };

let toastId = 0;
export function toast(text: string, kind: 'ok' | 'warn' | 'bad' = 'ok') {
  const id = ++toastId;
  ui.toasts.push({ id, text, kind });
  setTimeout(() => { ui.toasts = ui.toasts.filter((t) => t.id !== id); }, kind === 'ok' ? 2000 : 4500);
}

export const update = $state({ ready: false });
let applyUpdate: ((reload?: boolean) => Promise<void>) | undefined;
export const reloadForUpdate = () => applyUpdate?.(true);

export async function refresh() {
  const [products, categories, customers, settings, balances, shifts, outbox, shiftId] = await Promise.all([
    store.all<Product>('products'), store.all<Category>('categories'), store.all<Customer>('customers'),
    store.all<StoreSettings>('settings'), store.balances(), store.all<Shift>('shifts'), store.outbox(), store.meta<string>('shiftId'),
  ]);
  data.products = products.sort((a, b) => a.name.localeCompare(b.name, 'id'));
  data.categories = categories.filter((c) => !c.deleted).sort((a, b) => a.name.localeCompare(b.name, 'id'));
  data.customers = customers.filter((c) => !c.deleted).sort((a, b) => a.name.localeCompare(b.name, 'id'));
  data.settings = settings[0];
  data.balances = balances;
  data.shift = shifts.find((s) => s.id === shiftId && !s.closedAt);
  ui.pending = outbox.filter((e) => !e.error).length;
  ui.failed = outbox.length - ui.pending;
  ui.version++;
}

let running = false;
let again = false;
export async function syncNow(manual = false): Promise<void> {
  const session = auth.session;
  if (!session) return;
  if (running) { again = true; return; }
  running = true;
  let changed = false;
  try {
    await api.health();
    ui.online = true;
    ui.syncing = true;
    const before = await store.cursor();
    const pending = ui.pending;
    await sync(store, api, { token: session.token, role: session.user.role, tokenFor: (id) => authData.tokenFor(db, id) });
    changed = pending > 0 || (await store.cursor()) !== before;
    ui.authExpired = false;
    ui.lastSync = Date.now();
    if (manual) toast('Data tersinkron');
  } catch (error) {
    changed = true;
    if (!(error instanceof ApiError)) ui.online = false;
    else if (error.status === 401) ui.authExpired = true;
    if (manual) toast(error instanceof ApiError ? error.message : 'Server tidak terjangkau. Data aman di perangkat.', 'warn');
  } finally {
    running = false;
    ui.syncing = false;
    if (changed) await refresh();
    if (again) { again = false; void syncNow(); }
  }
}

/** Satu-satunya jalur tulis: simpan lokal + antrean, lalu coba kirim di latar. */
export async function save<K extends OpType>(type: K, value: OpData<K>) {
  await store.commit(type, $state.snapshot(value) as OpData<K>, auth.session!.user.id);
  await refresh();
  void syncNow();
}

/** Keadaan server sebelum login: perlu daftar pemilik? akun apa saja? */
export const server = $state<SetupState>({ needsSetup: false, local: true, accounts: [] });
async function checkServer() {
  // Offline: biarkan nilai lama, login memakai akun yang tersimpan di perangkat.
  Object.assign(server, await api.setupState().catch(() => ({})));
}

export async function setupOwner(name: string, pin: string, shop: string) {
  await api.setup(name, pin);
  // Server baru: salinan lokal yang lama milik database lain. Ditinggalkan utuh, bukan dihapus.
  const dbName = `kasirin-${Date.now()}`;
  localStorage.setItem('db', dbName);
  cart.lines = [];
  cart.discount = 0;
  localStorage.removeItem('cart');
  db.close();
  db = await openLocal(dbName);
  store = createStore(db);
  // needsSetup dimatikan paling akhir: layar login tidak boleh memakai database saat sedang diganti.
  try {
    await signIn(name, pin);
  } finally {
    server.needsSetup = false;
  }
  if (shop) await save('settings', { id: 'store', name: shop, address: '', footer: 'Terima kasih sudah berbelanja', updatedAt: Date.now() });
}

export async function signIn(name: string, pin: string) {
  const { offline, ...session } = await authData.login(db, api, name, pin);
  auth.session = session;
  ui.authExpired = false;
  ui.online = !offline;
  localStorage.setItem('user', session.user.name);
  if (offline) toast('Masuk dalam mode offline', 'warn');
  await refresh();
  await syncNow();
}

export function signOut() {
  localStorage.removeItem('user');
  auth.session = null;
  location.hash = '#/kasir';
  void checkServer();
}

export const savedOwners = () => authData.savedOwners(db);

/** Tambah akun dari layar login: PIN pemilik dipakai sekali lalu dibuang; server yang memeriksa haknya. */
export async function addAccount(owner: string, ownerPin: string, account: { name: string; pin: string; role: Role }) {
  const { token } = await api.login(owner, ownerPin);
  await api.createUser(token, account);
  await checkServer();
}

export async function init() {
  db = await openLocal(localStorage.getItem('db') ?? undefined);
  store = createStore(db);
  await checkServer();
  const name = localStorage.getItem('user');
  if (name && !server.needsSetup) auth.session = (await authData.savedSession(db, name)) ?? null;
  await refresh();
  ui.ready = true;
  // Minta browser tidak menghapus data saat ruang penyimpanan menipis.
  void navigator.storage?.persist?.();
  applyUpdate = registerSW({ onNeedRefresh: () => { update.ready = true; } });
  window.addEventListener('online', () => void syncNow());
  window.addEventListener('offline', () => { ui.online = false; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void syncNow(); });
  setInterval(() => void syncNow(), 10_000);
  void syncNow();
}
