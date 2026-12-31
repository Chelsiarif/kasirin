import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { isSea } from 'node:sea';

export const ROOT = isSea() ? dirname(process.execPath) : resolve(import.meta.dirname, '../..');
// kasirin.exe: .env dan path relatif (mis. service account) dibaca dari folder exe, bukan dari cwd shortcut.
if (isSea()) {
  process.chdir(ROOT);
  if (existsSync('.env')) process.loadEnvFile('.env');
}
const env = process.env;
const fromRoot = (p: string) => (p === ':memory:' ? p : resolve(ROOT, p));

export const config = {
  host: env.HOST || '127.0.0.1',
  port: Number(env.PORT || 3000),
  dbPath: fromRoot(env.DB_PATH || 'data/kasirin.db'),
  secretFile: join(ROOT, 'data/session.key'),
  sessionSecret: env.SESSION_SECRET || undefined,
  staticDir: join(ROOT, isSea() ? 'web' : 'frontend/dist'),
  tls: env.TLS_CERT && env.TLS_KEY ? { cert: fromRoot(env.TLS_CERT), key: fromRoot(env.TLS_KEY) } : undefined,
  firebaseProjectId: env.FIREBASE_PROJECT_ID || undefined,
  storeId: env.STORE_ID || 'toko-utama',
};
