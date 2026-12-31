---
name: claude-mem
description: Memori proyek lintas sesi berbasis file ringan untuk menyimpan keputusan arsitektur, progres, bug penting, dan konfigurasi agar konteks tetap nyambung antar sesi. Gunakan di awal sesi panjang, setelah selesai milestone, atau saat menutup tugas.
---

# Lightweight Session Memory

Gunakan file `.claude/memory/project-memory.md` sebagai memori persisten proyek (buat folder & file jika belum ada). Pastikan file ini masuk `.gitignore` jika memuat catatan lokal sementara, atau simpan hanya keputusan teknis bersih tanpa kredensial.

## Aturan Baca (Awal Sesi)
- Sebelum mulai mengerjakan fitur besar, baca `.claude/memory/project-memory.md` secara ringkas untuk mengecek:
  - Tech stack final yang sudah dikunci.
  - Keputusan arsitektur & skema SQL/Firebase terbaru.
  - Kendala/bug yang belum beres dari sesi sebelumnya.

## Aturan Tulis (Akhir Milestone / Sesi)
Catat secara singkat dan padat (hindari log mentah panjang):
- **Keputusan Baru:** (contoh: library barcode yang dipilih, struktur tabel `sync_outbox`).
- **Perubahan File Penting:** maksimal 1 baris per area.
- **Bug & Solusi:** akar masalah + cara mencegah terulang.
- **Langkah Berikutnya:** 1–3 prioritas konkret untuk sesi berikutnya.

## Batasan Keamanan
- Jangan pernah menulis password, API key, token Firebase, atau connection string produksi ke file memori.
- Pangkas catatan lama yang sudah usang agar file tetap di bawah ~150 baris.
