// Klien baca-saja untuk halaman Pantau. SDK Firebase dimuat hanya saat halaman itu dibuka.
export interface Overview {
  days: { date: string; count: number; revenue: number; profit: number }[];
  sales: { id: string; receiptNo: string; userName: string; total: number; createdAt: number; voided: boolean }[];
  lowStock: { id: string; name: string; stock: number; unit: string }[];
}

const env = import.meta.env;
export const cloudConfigured = Boolean(env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_API_KEY);

export async function connectCloud() {
  const [{ initializeApp, getApps }, authSdk, fs] = await Promise.all([
    import('firebase/app'), import('firebase/auth'), import('firebase/firestore/lite'),
  ]);
  const first = !getApps().length;
  const app = getApps()[0] ?? initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID,
  });
  const auth = authSdk.getAuth(app);
  const db = fs.getFirestore(app);
  if (first && env.VITE_FIREBASE_EMULATOR === '1') {
    authSdk.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    fs.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  const root = `stores/${env.VITE_STORE_ID || 'toko-utama'}`;
  const latest = async <T>(name: string, field: string, n: number) =>
    (await fs.getDocs(fs.query(fs.collection(db, `${root}/${name}`), fs.orderBy(field, 'desc'), fs.limit(n)))).docs.map((d) => d.data() as T);

  return {
    signIn: (email: string, password: string) => authSdk.signInWithEmailAndPassword(auth, email, password).then(() => undefined),
    signOut: () => authSdk.signOut(auth),
    async overview(): Promise<Overview> {
      const [days, sales, voids, low] = await Promise.all([
        latest<Overview['days'][number]>('dailySummaries', 'date', 14),
        latest<Overview['sales'][number]>('sales', 'createdAt', 20),
        latest<{ saleId: string }>('voids', 'createdAt', 50),
        fs.getDoc(fs.doc(db, `${root}/meta/lowStock`)),
      ]);
      const voided = new Set(voids.map((v) => v.saleId));
      return { days, sales: sales.map((s) => ({ ...s, voided: voided.has(s.id) })), lowStock: (low.data()?.items ?? []) as Overview['lowStock'] };
    },
  };
}
