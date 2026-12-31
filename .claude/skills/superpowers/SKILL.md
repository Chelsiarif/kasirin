---
name: superpowers
description: Alur rekayasa perangkat lunak terstruktur sebelum dan sesudah menulis kode (desain, rencana, implementasi bertahap, debugging sistematis, dan verifikasi akhir). Gunakan untuk fitur baru, refactoring, atau bug kompleks.
---

# Superpowers Workflow

Terapkan urutan kerja berikut tanpa melompati tahap:

1. **Pahami & Brainstorm Singkat**
   - Baca file terkait dan `CLAUDE.md` terlebih dahulu.
   - Tulis asumsi penting, batasan teknis, dan risiko sebelum mengubah banyak file.
2. **Rencana Bertahap**
   - Pecah pekerjaan menjadi langkah kecil yang bisa diuji satu per satu.
   - Pastikan urutan perubahan menjaga arah Clean Architecture (`domain` tidak bergantung ke UI/DB/SDK).
3. **Implementasi Terfokus**
   - Ubah kode seperlunya (hindari rewrite besar yang tidak diminta).
   - Untuk logika bisnis kritis (perhitungan total, kembalian, mutasi stok, idempotency sync), buat atau perbarui unit test terlebih dahulu bila memungkinkan.
4. **Debugging Sistematis (jika ada error)**
   - Baca pesan error dan stack trace lengkap.
   - Ajukan 1 hipotesis akar masalah → verifikasi → perbaiki sumber masalahnya (bukan tambal sulam gejala).
5. **Verifikasi Sebelum Klaim Selesai**
   - Jalankan perintah lint, test, dan build via PowerShell.
   - Untuk perubahan UI/alur kasir, verifikasi langsung di browser dan cek console error.
   - Laporkan apa saja yang sudah teruji dan apa yang belum diuji (jika ada).
