import { randomInt } from 'node:crypto';
import type { Auth } from './application/auth.ts';
import type { createRepository } from './infrastructure/sqlite/repository.ts';

/** Buat akun pemilik & kasir bila belum ada; PIN acak hanya dicetak sekali. */
export function createDefaultAccounts(repo: ReturnType<typeof createRepository>, auth: Auth) {
  for (const [name, role, envPin] of [['pemilik', 'owner', process.env.SEED_OWNER_PIN], ['kasir', 'cashier', process.env.SEED_CASHIER_PIN]] as const) {
    if (repo.userByName(name)) continue;
    const pin = envPin || String(randomInt(0, 1_000_000)).padStart(6, '0');
    auth.createUser(name, role, pin);
    console.log(envPin ? `Akun "${name}" dibuat (PIN dari .env)` : `Akun "${name}" dibuat, PIN: ${pin}  <- catat, hanya tampil sekali`);
  }
}
