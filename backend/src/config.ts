import { join, resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '../..');
const env = process.env;
const fromRoot = (p: string) => (p === ':memory:' ? p : resolve(ROOT, p));

export const config = {
  host: env.HOST || '127.0.0.1',
  port: Number(env.PORT || 3000),
  dbPath: fromRoot(env.DB_PATH || 'data/kasirin.db'),
  secretFile: join(ROOT, 'data/session.key'),
  sessionSecret: env.SESSION_SECRET || undefined,
  staticDir: join(ROOT, 'frontend/dist'),
  tls: env.TLS_CERT && env.TLS_KEY ? { cert: fromRoot(env.TLS_CERT), key: fromRoot(env.TLS_KEY) } : undefined,
  firebaseProjectId: env.FIREBASE_PROJECT_ID || undefined,
  storeId: env.STORE_ID || 'toko-utama',
};
