import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { PinHasher, TokenSigner } from '../../domain/ports.ts';

const equal = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

export const pinHasher: PinHasher = {
  hash(pin) {
    const salt = randomBytes(16);
    return `${salt.toString('hex')}:${scryptSync(pin, salt, 32).toString('hex')}`;
  },
  verify(pin, stored) {
    const [salt, hash] = stored.split(':');
    return equal(scryptSync(pin, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
  },
};

export function tokenSigner(secret: string): TokenSigner {
  const mac = (body: string) => createHmac('sha256', secret).update(body).digest();
  return {
    sign(userId, expiresAt) {
      const body = Buffer.from(JSON.stringify([userId, expiresAt])).toString('base64url');
      return `${body}.${mac(body).toString('base64url')}`;
    },
    verify(token, now) {
      const [body, sig] = token.split('.');
      if (!body || !sig || !equal(mac(body), Buffer.from(sig, 'base64url'))) return null;
      const [userId, expiresAt] = JSON.parse(Buffer.from(body, 'base64url').toString()) as [string, number];
      return expiresAt > now ? userId : null;
    },
  };
}

/** Secret dari env; kalau kosong dibuat sekali dan disimpan di folder data (di-gitignore). */
export function loadSecret(fromEnv: string | undefined, file: string): string {
  if (fromEnv) return fromEnv;
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 });
  }
  return readFileSync(file, 'utf8').trim();
}
