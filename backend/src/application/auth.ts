import { randomUUID } from 'node:crypto';
import type { PublicUser, Role } from '@kasirin/shared';
import { DomainError } from '../domain/errors.ts';
import type { PinHasher, Repository, TokenSigner, User } from '../domain/ports.ts';

const TOKEN_TTL = 30 * 86_400_000;
const MAX_FAILS = 5;
const LOCK_MS = 5 * 60_000;

export const toPublic = (u: User): PublicUser => ({ id: u.id, name: u.name, role: u.role, active: u.active });

const checkPin = (pin: string) => {
  if (!/^\d{6}$/.test(pin)) throw new DomainError('invalid_pin', 'PIN harus 6 digit angka');
};

export function createAuth(repo: Repository, hasher: PinHasher, tokens: TokenSigner, now = () => Date.now()) {
  const fails = new Map<string, { count: number; until: number }>();

  return {
    needsSetup: () => repo.users().length === 0,

    /** Akun pemilik pertama; hanya bisa selama belum ada akun sama sekali. */
    setup(name: string, pin: string) {
      if (repo.users().length) throw new DomainError('already_setup', 'Akun pemilik sudah ada. Silakan masuk.', 409);
      this.createUser(name, 'owner', pin);
      return this.login(name, pin);
    },

    login(name: string, pin: string) {
      const key = name.trim().toLowerCase();
      const f = fails.get(key);
      if (f && f.count >= MAX_FAILS && f.until > now()) throw new DomainError('locked', 'Terlalu banyak percobaan. Coba lagi 5 menit.', 429);
      const user = repo.userByName(key);
      if (!user || !hasher.verify(pin, user.pinHash)) {
        fails.set(key, { count: f && f.until > now() ? f.count + 1 : 1, until: now() + LOCK_MS });
        throw new DomainError('bad_credentials', 'Nama atau PIN salah', 401);
      }
      if (!user.active) throw new DomainError('inactive', 'Akun dinonaktifkan', 401);
      fails.delete(key);
      return { token: tokens.sign(user.id, now() + TOKEN_TTL), user: toPublic(user) };
    },

    authenticate(token: string): User {
      const id = tokens.verify(token, now());
      const user = id ? repo.userById(id) : undefined;
      if (!user?.active) throw new DomainError('unauthorized', 'Sesi berakhir, silakan masuk lagi', 401);
      return user;
    },

    listUsers: () => repo.users().map(toPublic),

    createUser(name: string, role: Role, pin: string): PublicUser {
      checkPin(pin);
      const clean = name.trim();
      if (!clean) throw new DomainError('invalid_name', 'Nama wajib diisi');
      if (repo.userByName(clean)) throw new DomainError('duplicate', 'Nama sudah dipakai', 409);
      const user = { id: randomUUID(), name: clean, role, pinHash: hasher.hash(pin), active: true, updatedAt: now() };
      repo.saveUser(user);
      return toPublic(user);
    },

    updateUser(actor: User, id: string, patch: { pin?: string; active?: boolean }): PublicUser {
      const user = repo.userById(id);
      if (!user) throw new DomainError('not_found', 'Pengguna tidak ditemukan', 404);
      if (patch.active === false && id === actor.id) throw new DomainError('self', 'Tidak bisa menonaktifkan akun sendiri');
      if (patch.pin !== undefined) { checkPin(patch.pin); user.pinHash = hasher.hash(patch.pin); }
      if (patch.active !== undefined) user.active = patch.active;
      user.updatedAt = now();
      repo.saveUser(user);
      return toPublic(user);
    },
  };
}
export type Auth = ReturnType<typeof createAuth>;
