// `kasirin.exe --reset-pin`: untuk pemilik yang lupa PIN. Hanya dari komputer kasir, tidak pernah lewat jaringan.
import type { Auth } from './application/auth.ts';
import type { Repository } from './domain/ports.ts';

export async function resetOwnerPin(repo: Repository, auth: Auth, ask: (question: string) => Promise<string>, say: (text: string) => void = console.log): Promise<boolean> {
  const stop = (reason: string) => { say(`${reason} Tidak ada yang diubah.`); return false; };
  const owners = repo.users().filter((u) => u.role === 'owner');
  if (!owners.length) return stop('Belum ada akun pemilik; buka Kasirin untuk membuatnya.');

  if (owners.length > 1) owners.forEach((u, i) => say(`${i + 1}. ${u.name}`));
  const owner = owners.length > 1 ? owners[Number(await ask('Nomor akun pemilik: ')) - 1] : owners[0];
  if (!owner) return stop('Nomor tidak ada.');

  say(`Reset PIN untuk pemilik "${owner.name}".`);
  const pin = (await ask('PIN baru (6 angka): ')).trim();
  if (pin !== (await ask('Ulangi PIN baru: ')).trim()) return stop('PIN tidak sama.');
  try {
    auth.updateUser(owner, owner.id, { pin, active: true });
  } catch (error) {
    return stop(`${(error as Error).message}.`);
  }
  return true;
}
