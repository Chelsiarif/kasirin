// Composition root.
import { createAuth } from './application/auth.ts';
import { mirror } from './application/mirror.ts';
import { config } from './config.ts';
import { loadSecret, pinHasher, tokenSigner } from './infrastructure/security/crypto.ts';
import { openDatabase } from './infrastructure/sqlite/db.ts';
import { createRepository } from './infrastructure/sqlite/repository.ts';
import { buildServer } from './presentation/server.ts';

const repo = createRepository(openDatabase(config.dbPath));
const auth = createAuth(repo, pinHasher, tokenSigner(loadSecret(config.sessionSecret, config.secretFile)));

let syncCloud: (() => void) | undefined;
if (config.firebaseProjectId) {
  const { firestoreMirror } = await import('./infrastructure/firebase/admin.ts');
  const cloud = firestoreMirror(config.firebaseProjectId);
  let running = false;
  syncCloud = () => {
    if (running) return;
    running = true;
    mirror(repo, cloud, config.storeId)
      .catch((e: Error) => console.error('Backup cloud tertunda:', e.message))
      .finally(() => { running = false; });
  };
  setInterval(syncCloud, 15_000).unref();
  syncCloud();
}

const emulators = [process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_AUTH_EMULATOR_HOST].filter(Boolean).map((h) => `http://${h}`);
const app = buildServer({ repo, auth, onChanged: syncCloud, staticDir: config.staticDir, tls: config.tls, extraConnectSrc: emulators });
await app.listen({ host: config.host, port: config.port });
console.log(`Kasirin berjalan di ${config.tls ? 'https' : 'http'}://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.port}`);
if (!repo.users().length) console.log('Belum ada akun. Jalankan: npm run seed');
