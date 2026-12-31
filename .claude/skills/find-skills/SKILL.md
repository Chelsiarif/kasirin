---
name: find-skills
description: Menemukan, mengevaluasi, dan merekomendasikan skill atau library yang paling ringan dan relevan saat proyek menghadapi kebutuhan baru. Gunakan sebelum menambah dependency atau skill eksternal.
---

# Find Skills & Dependency Gate

Saat menemukan kebutuhan baru yang belum tercakup oleh skill atau kode proyek:

1. **Cek Solusi Internal Dulu**
   - Periksa `.claude/skills/`, `CLAUDE.md`, dan dependency yang sudah terpasang agar tidak terjadi duplikasi.
2. **Kriteria Seleksi**
   - Pilih skill/package yang ringan, terawat, dokumentasinya jelas, dan tidak bertentangan dengan arsitektur proyek.
   - Prioritaskan solusi bawaan platform/bahasa jika perbedaan manfaatnya tipis.
3. **Audit Keamanan Sebelum Pasang**
   - Jika mengambil skill/script dari repositori pihak ketiga, periksa isi `SKILL.md` dan script-nya terlebih dahulu.
   - Dilarang langsung menjalankan script instalasi yang belum dijelaskan fungsinya atau yang meminta akses di luar folder proyek.
4. **Format Rekomendasi**
   - Sebutkan: nama, alasan dipilih, dampak ukuran/performa, dan apakah aman di-commit ke GitHub.
