// npm run cloud:member -- email@contoh.com
import { config } from './config.ts';
import { addMember } from './infrastructure/firebase/admin.ts';

const email = process.argv[2];
if (!email || !config.firebaseProjectId) {
  console.error('Pakai: npm run cloud:member -- <email>   (FIREBASE_PROJECT_ID harus diisi di .env)');
  process.exit(1);
}
const password = process.env.FIREBASE_AUTH_EMULATOR_HOST ? process.env.CLOUD_OWNER_PASSWORD : undefined;
console.log('Anggota toko ditambahkan, uid:', await addMember(config.firebaseProjectId, config.storeId, email, password));
