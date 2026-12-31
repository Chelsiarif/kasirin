// Dimuat lewat dynamic import hanya bila FIREBASE_PROJECT_ID diisi.
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import type { CloudMirror } from '../../domain/ports.ts';

function app(projectId: string) {
  // Emulator tidak butuh kredensial; produksi memakai GOOGLE_APPLICATION_CREDENTIALS.
  return getApps()[0] ?? initializeApp(process.env.FIRESTORE_EMULATOR_HOST ? { projectId } : { projectId, credential: applicationDefault() });
}

export function firestoreMirror(projectId: string): CloudMirror {
  const db = getFirestore(app(projectId));
  return {
    async write(docs) {
      for (let i = 0; i < docs.length; i += 400) {
        const batch = db.batch();
        for (const d of docs.slice(i, i + 400)) batch.set(db.doc(d.path), d.data);
        await batch.commit();
      }
    },
  };
}

/** Jadikan akun Firebase Auth sebagai anggota toko (boleh membaca halaman Pantau). */
export async function addMember(projectId: string, storeId: string, email: string, password?: string): Promise<string> {
  const auth = getAuth(app(projectId));
  const user = await auth.getUserByEmail(email).catch(async (e: { code?: string }) => {
    if (e.code !== 'auth/user-not-found' || !password) throw e;
    return auth.createUser({ email, password });
  });
  await getFirestore(app(projectId)).doc(`stores/${storeId}/members/${user.uid}`).set({ role: 'owner' });
  return user.uid;
}
