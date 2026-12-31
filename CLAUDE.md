# CLAUDE.md — Kasirin (POS Toko/Warung)

Kasirin adalah aplikasi kasir (Point of Sale) **offline-first + online** yang ringan, responsif di HP/tablet/desktop, berfokus pada **scan barcode cepat**, dan siap dipublikasikan ke GitHub.

## 1. Izin Kerja & Batasan
- **Diizinkan di dalam folder proyek:** menggunakan PowerShell (setup, install dependency, migrasi DB, dev server, build, lint, test, git lokal) dan browser (inspeksi UI, uji alur end-to-end, cek responsivitas, audit console/network).
- **Dilarang:** mengubah/menghapus file di luar folder proyek Kasirin, menulis kredensial/API key secara *hardcoded* ke kode sumber, atau melakukan `git push` sebelum ada konfirmasi eksplisit dari pengguna.
- **Kredensial produksi:** jika kunci Firebase/SQL produksi belum tersedia, gunakan konfigurasi lokal/mock/emulator dan dokumentasikan variabelnya di `.env.example`.
- **Disiplin stack:** pertahankan tech stack ringan yang sudah ditetapkan di awal proyek; jangan mengganti stack atau menambah dependency berat tanpa alasan performa yang jelas.

## 2. Aturan Clean Architecture (Frontend & Backend Terpisah)
Jaga arah ketergantungan searah ke dalam: `presentation` -> `application/usecases` -> `domain`, sedangkan `infrastructure/data` mengimplementasikan kontrak dari `domain`. Layer `domain` **tidak boleh** mengimpor framework UI, driver SQL, SDK Firebase, atau library HTTP.

- **Backend:**
  - `domain/` — entities, aturan bisnis, repository interfaces, domain errors.
  - `application/` (atau `usecases/`) — alur transaksi, stok, autentikasi, sinkronisasi.
  - `infrastructure/` (atau `data/`) — implementasi SQL repository, Firebase Admin SDK, helper auth/security.
  - `presentation/` — routes/controllers, middleware, validasi input, response formatter.
- **Frontend:**
  - `domain/` — models/entities, contracts, business validators.
  - `data/` — penyimpanan SQL lokal/offline client, API client, Firebase client, sync engine/outbox queue.
  - `presentation/` — halaman, komponen UI reusable, state management, keyboard shortcuts.
- Hindari over-engineering: buat abstraksi secukupnya untuk kebutuhan fitur aktif.

## 3. Strategi Database Hybrid: SQL + Firebase (Offline-First)
- **SQL Lokal (sumber utama operasional):** kasir wajib bisa bertransaksi 100% normal tanpa internet (produk, kategori, varian/satuan, pelanggan/bon, shift, transaksi, mutasi stok, dan tabel `sync_outbox`). Setiap perubahan skema dilakukan melalui migrasi terstruktur.
- **Firebase (cloud/online):** gunakan Firestore & Firebase Auth untuk backup cloud, sinkronisasi multi-perangkat, dan pemantauan jarak jauh pemilik toko.
- **Idempotency & Anti-Duplikasi:** setiap transaksi dan mutasi stok wajib membawa `UUID` / `idempotency_key` unik agar *retry* sinkronisasi tidak pernah menghasilkan data ganda.
- **Resolusi Konflik:**
  - Transaksi dan mutasi stok wajib bersifat **append-only ledger** (dilarang menimpa angka stok mentah dari remote).
  - Data master (produk, kategori, harga) menggunakan **last-write-wins** berbasis timestamp versi terbaru (`updated_at`).
- **Indikator UI Wajib:** tampilkan status koneksi real-time (`Online`, `Offline`, `Menyinkronkan...`), jumlah antrean `sync_outbox` yang menunggu, serta tombol **Sinkronkan Sekarang**.

## 4. Fitur Inti Barcode & Alur Kasir
- **Wajib dukung dua mode scan sekaligus:**
  - **Kamera (HP/Laptop/Webcam):** deteksi EAN-13, EAN-8, UPC, Code-128, dan QR Code dengan overlay bidikan rapi serta umpan balik suara *beep*/getar ringan.
  - **Barcode Scanner USB/Bluetooth (HID / Keyboard Wedge):** tangkap pola ketikan cepat scanner secara global sehingga barang langsung masuk keranjang tanpa fokus manual ke kolom pencarian.
- **Barcode belum terdaftar:** langsung tawarkan dialog/aksi cepat mendaftarkan produk baru memakai kode tersebut.
- **Fallback manual:** sediakan pencarian *autocomplete* cepat (nama, SKU, kode) dan dukungan *keyboard shortcut* untuk mempercepat operasional desktop.

## 5. Standar UI Formal, Responsif & Ringan
- **Palet Warna Formal (wajib konsisten, hindari warna neon/ramai):**
  - Primary: Deep Navy / Midnight Slate `#0F172A`, `#1E293B`
  - Background / Surface: Off-White / Cool Gray `#F8FAFC`, `#F1F5F9` (kartu putih bersih)
  - Divider / Border: `#E2E8F0`
  - Teks: `#0F172A` (utama), `#475569` (sekunder)
  - Aksen Fungsional Terbatas: Muted Forest/Emerald `#166534` (Online/Lunas/Laba), Warm Amber `#B45309` (Offline/Stok Menipis), Muted Crimson `#991B1B` (Hapus/Batal)
- **Tipografi:** gunakan `tabular-nums` pada seluruh nominal harga, kembalian, stok, dan total laporan agar angka selalu sejajar.
- **Responsif:**
  - Mobile (~375px): navigasi bawah ringkas, tombol scan besar ramah jempol, keranjang via drawer/bottom sheet.
  - Tablet (~768px) & Desktop (~1280px+): layout *split-view* (katalog & scan di kiri, keranjang & bayar di kanan) dengan sidebar ramping *collapsible*.
- **Performa Ringan:** pakai ikon SVG ringan, *lazy loading*, dan optimasi daftar untuk ratusan–ribuan barang. Dilarang menambah library animasi atau aset gambar berat.

## 6. Checklist QA Wajib Sebelum Selesai
Jalankan dan verifikasi semua poin di bawah sebelum menyatakan tugas tuntas:
- [ ] Build produksi, lint, dan automated test Backend + Frontend lulus nol error via PowerShell.
- [ ] Alur inti teruji langsung di browser: seed data -> tambah produk -> scan/input barcode (terdaftar & belum terdaftar) -> ubah qty -> checkout -> cek struk -> cek laporan.
- [ ] Simulasi offline/online teruji: putus koneksi -> transaksi tersimpan di SQL & masuk `sync_outbox` -> sambung kembali -> sync berjalan tanpa data ganda -> antrean kembali `0`.
- [ ] Responsivitas terverifikasi di viewport ~375px, ~768px, dan ~1280px+ tanpa overflow horizontal, teks terpotong, atau elemen tumpang tindih.
- [ ] Console browser dan network tab bebas dari error yang tidak tertangani.
- [ ] Audit GitHub: `.gitignore` memblokir `node_modules`, folder build, `.env`, kunci JSON service account Firebase, dan database lokal dev; `README.md` mutakhir (arsitektur, setup PowerShell, `.env`, sync SQL/Firebase, dan cara push GitHub).
