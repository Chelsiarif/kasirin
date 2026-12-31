# Kasirin

Aplikasi kasir (Point of Sale) untuk toko dan warung. **Offline-first**: tetap bisa berjualan saat internet atau server mati, lalu tersinkron sendiri. Ringan, berjalan di HP, tablet, dan komputer kasir sebagai PWA.

## Fitur

| Area | Isi |
|---|---|
| Kasir | Pencarian cepat (nama/SKU/barcode), satuan dan harga grosir, diskon, tahan transaksi, Tunai/QRIS/Transfer/Bon (boleh sebagian) |
| Scan | Kamera (EAN-13, EAN-8, UPC, Code-128, QR) dengan beep/getar; scanner USB/Bluetooth; barcode belum terdaftar langsung bisa didaftarkan |
| Barang dan stok | Stok masuk, opname, riwayat mutasi, peringatan menipis, cetak label barcode |
| Struk | Cetak thermal 58/80 mm lewat dialog cetak browser, bagikan, pembatalan (pemilik) |
| Bon | Saldo per pelanggan, cicilan |
| Shift | Modal awal, kas masuk/keluar, uang seharusnya di laci, selisih |
| Laporan | Penjualan, laba kotor, metode bayar, produk terlaris, ekspor CSV |
| Peran | **Pemilik**: semua. **Kasir**: jualan, bon, shift, stok dilihat, tambah barang baru |
| Cloud (opsional) | Backup ke Firestore dan halaman **Pantau** untuk pemilik dari jauh |

Pintasan keyboard di halaman Kasir: `F2` cari, `F4` bayar, `F8` tahan, `+` / `-` ubah jumlah barang terakhir, `Esc` tutup dialog.

> Peran kasir membatasi tampilan dan operasi di server. Harga modal tetap ada di data perangkat, jadi jangan anggap rahasia terhadap orang yang paham alat pengembang browser.

## Arsitektur

Stack: Svelte 5 + Vite, TypeScript, IndexedDB (`idb`), Fastify, SQLite bawaan Node (`node:sqlite`), Firebase (opsional).

```
shared/src/          tipe, aturan ledger, validasi (dipakai dua sisi)
backend/src/
  domain/            error dan kontrak repository (tanpa framework)
  application/       applyOps (sinkron, idempotensi), pull, auth, mirror cloud
  infrastructure/    sqlite/ (repository + migrations), security/, firebase/
  presentation/      route HTTP, middleware, header keamanan
frontend/src/
  domain/            keranjang, deteksi scanner, laporan (tanpa UI)
  data/              IndexedDB + outbox, API, sync engine, login offline, kamera, Firebase
  presentation/      halaman, komponen, state, shortcut
firebase/            security rules Firestore
```

Ketergantungan satu arah: `presentation -> application -> domain`, sedangkan `infrastructure`/`data` mengimplementasikan kontrak. ESLint menolak impor framework atau driver dari folder `domain`.

## Offline-first dan sinkronisasi

```
Transaksi -> IndexedDB + sync_outbox -> backend (SQLite) -> Firestore
Perangkat <- perubahan baru dari backend
```

- **Sumber kebenaran:** SQLite di backend. Tiap perangkat menyimpan salinan di IndexedDB.
- **Satu transaksi lokal:** efek penjualan dan antrean outbox tersimpan bersamaan, atau tidak sama sekali.
- **Anti-duplikasi:** setiap operasi punya UUID sebagai `idempotency_key`; kiriman ulang tidak membuat data ganda.
- **Ledger append-only:** stok dan bon dihitung dari mutasi. Tidak ada angka stok yang ditimpa; trigger database menolak ubah/hapus.
- **Master data** (barang, kategori, pelanggan, data toko): *last-write-wins* menurut `updatedAt`, jadi jam perangkat harus benar.
- **Status di layar:** Online / Offline / Menyinkronkan..., jumlah antrean, tombol **Sinkronkan Sekarang**. Operasi yang ditolak server muncul di Setelan untuk dicoba lagi atau dibuang.
- Stok boleh minus bila dua perangkat offline menjual barang terakhir; penjualan tidak diblokir.
- Perangkat baru mengunduh data master, saldo stok, dan riwayat 90 hari.

> Data yang belum tersinkron **hanya ada di browser perangkat itu**. Jangan hapus data browser selama antrean belum 0.

## Menjalankan (PowerShell)

Butuh **Node.js 24 atau lebih baru** dan Git.

```powershell
npm install
```

```powershell
Copy-Item .env.example .env
```

Buka `.env`, isi `SEED_OWNER_PIN` dan `SEED_CASHIER_PIN` (6 digit, pilih sendiri). Lalu buat akun `pemilik` dan `kasir` beserta contoh barang:

```powershell
npm run seed -- --demo
```

Tanpa `--demo` hanya akun yang dibuat.

```powershell
npm run build
```

```powershell
npm start
```

Buka <http://localhost:3000>. Login pertama di tiap perangkat harus online; setelah itu bisa login offline.

### Aplikasi Windows (installer)

Untuk toko: unduh `Kasirin-Setup-x.y.z.exe` dari halaman **Releases**, jalankan, lalu buka ikon **Kasirin** di Desktop. Tidak perlu memasang Node.

- **Pertama kali**, aplikasi meminta pemilik membuat akunnya sendiri (nama + PIN 6 angka), hanya bisa dari komputer kasir. Akun kasir dibuat pemilik lewat menu **Karyawan**, atau tombol **Tambah akun** di layar login (meminta PIN pemilik). Layar login hanya menampilkan pemilik; kasir mengetik namanya.
- **Lupa PIN pemilik:** di komputer kasir buka menu Start → **Reset PIN Pemilik Kasirin**, lalu ketik PIN baru dua kali. Dari sumber kode: `npm run reset-pin`. Siapa pun yang bisa membuka akun Windows di komputer itu bisa melakukannya, jadi karyawan sebaiknya memakai akun Windows terpisah atau tidak dibiarkan sendiri di luar aplikasi.
- Jendela hitam yang diperkecil adalah server; jangan ditutup selama kasir dipakai.
- Terpasang di `%LOCALAPPDATA%\Programs\Kasirin`. Data ada di folder `data\` di sana dan tidak dihapus saat memperbarui atau menghapus aplikasi. Untuk cadangan, tutup aplikasi lalu salin folder itu.
- Pengaturan (`HOST`, `TLS_CERT`, Firebase, dll.) dibaca dari file `.env` di sebelah `kasirin.exe`.
- Belum ditandatangani, jadi SmartScreen bisa muncul: **More info → Run anyway**.

Membangun sendiri: `npm run build:exe` menghasilkan folder portabel `dist/kasirin/`. Installer dan rilis dibuat GitHub Actions saat tag `v*` di-push:

```powershell
git tag v1.2.0
git push origin v1.2.0
```

### Mode pengembangan

Dua terminal: `npm run dev:api` (port 3000) dan `npm run dev:web` (port 5173).

### Pemeriksaan

```powershell
npm run lint
```

```powershell
npm test
```

`npm run build` sudah menjalankan pemeriksaan tipe.

## Variabel `.env`

| Variabel | Fungsi |
|---|---|
| `HOST`, `PORT` | Alamat server. `127.0.0.1` hanya komputer ini; `0.0.0.0` bisa diakses HP di jaringan yang sama |
| `DB_PATH` | File SQLite (bawaan `data/kasirin.db`) |
| `SESSION_SECRET` | Kunci token login. Kosong = dibuat otomatis di `data/session.key` |
| `TLS_CERT`, `TLS_KEY` | Path sertifikat untuk HTTPS |
| `SEED_OWNER_PIN`, `SEED_CASHIER_PIN` | PIN awal, hanya dipakai `npm run seed` |
| `FIREBASE_PROJECT_ID`, `STORE_ID` | Mengaktifkan backup cloud |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path kunci service account (jangan pernah di-commit) |
| `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST` | Untuk uji dengan emulator |
| `VITE_FIREBASE_*`, `VITE_STORE_ID`, `VITE_FIREBASE_EMULATOR` | Konfigurasi web untuk halaman Pantau (dibaca saat build) |

Cadangan: hentikan server, lalu salin seluruh folder `data/`.

**Memulihkan cadangan lama:** perangkat tidak menyesuaikan diri otomatis, dan transaksi setelah waktu cadangan hanya tersisa di perangkat. Ekspor CSV dari Laporan di tiap perangkat lebih dulu, baru buka Setelan -> **Unduh ulang data** (data perangkat diganti isi server).

## Uji kamera barcode di HP

Browser hanya mengizinkan kamera dan mode offline pada `localhost` atau **HTTPS**. Membuka `http://192.168.x.x:3000` dari HP tidak cukup.

### Cara 1: Android lewat kabel USB (tanpa sertifikat)

1. Aktifkan *USB debugging* di HP, sambungkan ke komputer.
2. Di Chrome komputer buka `chrome://inspect/#devices`, pilih **Port forwarding**, tambahkan `3000` -> `localhost:3000`.
3. Di Chrome HP buka `http://localhost:3000`.

### Cara 2: HTTPS di jaringan Wi-Fi (untuk pemakaian harian, termasuk iPhone)

1. Pasang [mkcert](https://github.com/FiloSottile/mkcert). Perintah `mkcert -install` menambah otoritas sertifikat di komputer Anda; jalankan hanya bila Anda paham dan setuju.
2. Buat sertifikat (ganti IP dengan IP komputer kasir):

```powershell
mkdir certs; mkcert -cert-file certs/kasirin.pem -key-file certs/kasirin.key 192.168.1.10 localhost
```

3. Di `.env`: `HOST=0.0.0.0`, `TLS_CERT=certs/kasirin.pem`, `TLS_KEY=certs/kasirin.key`. Jalankan ulang `npm start`.
4. Pasang `rootCA.pem` (lokasinya dari `mkcert -CAROOT`) di HP. Berikan **hanya** file itu; `rootCA-key.pem` tidak boleh dibagikan.
5. Buka `https://192.168.1.10:3000`. Bila Windows bertanya soal firewall, izinkan untuk jaringan pribadi saja.

### Scanner USB / Bluetooth

Pasang sebagai keyboard (mode HID), atur akhiran **Enter** (bawaan hampir semua scanner). Tidak perlu klik kolom apa pun; scan dari halaman mana saja akan masuk keranjang. Bila kamera bermasalah, scanner dan pencarian manual tetap berjalan.

## Firebase (opsional)

Sinkronisasi antar perangkat berjalan lewat backend. Firestore dipakai untuk backup dan pantau jarak jauh: hanya server yang menulis, hanya anggota toko yang membaca ([firebase/firestore.rules](firebase/firestore.rules)).

### Uji dengan emulator (butuh Java 21+)

Perintah ini memakai Firebase CLI 15 lewat `npx` (diunduh saat pertama kali). CLI 16 ke atas mewajibkan Java 25.

```powershell
npm run emulators
```

Di `.env`: `FIREBASE_PROJECT_ID=demo-kasirin`, `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`, `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`, `CLOUD_OWNER_PASSWORD=<pilih sendiri>`, `VITE_FIREBASE_PROJECT_ID=demo-kasirin`, `VITE_FIREBASE_API_KEY=demo`, `VITE_FIREBASE_EMULATOR=1`. Lalu `npm run build`, `npm start`, dan:

```powershell
npm run cloud:member -- pemilik@example.com
```

Buka `http://localhost:3000/#/pantau`.

### Produksi

1. Buat proyek Firebase; aktifkan Firestore dan Authentication (Email/Password).
2. Buat akun pemilik di Authentication.
3. Unduh kunci service account, simpan **di luar repositori** atau di folder yang diabaikan Git, isi `GOOGLE_APPLICATION_CREDENTIALS`.
4. Isi `FIREBASE_PROJECT_ID`, `STORE_ID`, `VITE_FIREBASE_*`; kosongkan semua variabel emulator.
5. Pasang rules: `firebase deploy --only firestore:rules --project <id-proyek>`.
6. `npm run cloud:member -- <email-pemilik>`, lalu `npm run build` dan `npm start`.

Sebelum menyalakan dengan Firebase pertama kali, pastikan database tidak berisi data percobaan: semua isinya ikut terunggah.

#### Memantau dari luar toko

`localhost` hanya terjangkau dari komputer toko. Agar halaman Pantau bisa dibuka dari luar, unggah hasil build ke Firebase Hosting (halaman aplikasi jadi bisa dibuka publik; datanya tetap hanya untuk anggota toko):

```powershell
firebase login
```

```powershell
firebase deploy --only hosting --project <id-proyek>
```

Lalu buka `https://<id-proyek>.web.app/#/pantau`.

**Batasan:** Firestore hanya menerima salinan satu arah. Belum ada cara memulihkan data dari Firebase ke aplikasi; cadangan yang bisa dipakai lagi adalah salinan folder `data/`.

## Push ke GitHub

`.gitignore` sudah memblokir `.env`, kunci service account, sertifikat, database, `node_modules`, hasil build, dan `.claude/memory/`. Buat repositori **kosong** di GitHub, lalu:

```powershell
git remote add origin https://github.com/<akun>/kasirin.git
```

```powershell
git push -u origin main
```

Catatan: commit memuat nama dan email dari konfigurasi Git Anda, dan akan terlihat di GitHub.
