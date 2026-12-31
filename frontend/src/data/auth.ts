// Login online menyimpan verifier PIN (PBKDF2) di perangkat agar bisa masuk lagi tanpa internet.
import type { PublicUser } from '@kasirin/shared';
import { ApiError } from './api.ts';
import type { Api } from './api.ts';
import type { LocalDb } from './db.ts';

export interface Session { user: PublicUser; token: string }
interface Saved extends Session { salt: Uint8Array<ArrayBuffer>; verifier: string; fails: number; lockedUntil: number }

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 200_000 }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

const keyOf = (name: string) => name.trim().toLowerCase();

export async function login(db: LocalDb, api: Api, name: string, pin: string): Promise<Session & { offline: boolean }> {
  const key = keyOf(name);
  try {
    const session = await api.login(name, pin);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    await db.put('auth', { ...session, salt, verifier: await derive(pin, salt), fails: 0, lockedUntil: 0 } satisfies Saved, key);
    return { ...session, offline: false };
  } catch (error) {
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
      if (error.code === 'inactive') await db.delete('auth', key);
      throw error;
    }
    const saved = (await db.get('auth', key)) as Saved | undefined;
    if (!saved) throw new Error('Server tidak terjangkau. Login pertama di perangkat ini harus online.', { cause: error });
    if (saved.lockedUntil > Date.now()) throw new Error('Terlalu banyak percobaan. Tunggu 30 detik.', { cause: error });
    if ((await derive(pin, saved.salt)) !== saved.verifier) {
      saved.fails++;
      if (saved.fails >= 5) { saved.fails = 0; saved.lockedUntil = Date.now() + 30_000; }
      await db.put('auth', saved, key);
      throw new Error('Nama atau PIN salah', { cause: error });
    }
    if (saved.fails) await db.put('auth', { ...saved, fails: 0 }, key);
    return { user: saved.user, token: saved.token, offline: true };
  }
}

const savedAll = (db: LocalDb) => db.getAll('auth') as Promise<Saved[]>;
export const savedOwners = async (db: LocalDb) => (await savedAll(db)).filter((s) => s.user.role === 'owner').map((s) => s.user.name);
export const tokenFor = async (db: LocalDb, userId: string) => (await savedAll(db)).find((s) => s.user.id === userId)?.token;
export async function savedSession(db: LocalDb, name: string): Promise<Session | undefined> {
  const s = (await db.get('auth', keyOf(name))) as Saved | undefined;
  return s && { user: s.user, token: s.token };
}
