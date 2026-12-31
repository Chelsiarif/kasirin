---
name: task-observer
description: Pemantauan progres tugas bertahap, deteksi error berulang/loop, dan audit penyelesaian checklist. Gunakan saat menjalankan tugas multi-langkah, membangun fitur end-to-end, atau melakukan QA via PowerShell dan browser.
---

# Task Observer

Pantau jalannya eksekusi tugas agar tidak melebar, tidak berputar di error yang sama, dan benar-benar tuntas.

## Checklist Observasi
1. **Lacak Status Tugas:** pertahankan daftar singkat `Selesai` / `Sedang Dikerjakan` / `Terhambat` di setiap pergantian tahap besar.
2. **Deteksi Loop (Batas 2 Percobaan):**
   - Jika perintah PowerShell, build, atau perbaikan bug gagal dengan akar masalah yang sama sebanyak **2 kali berturut-turut**, hentikan pengulangan membabi buta.
   - Ringkas fakta dari log, evaluasi ulang asumsi, dan ubah pendekatan atau minta konfirmasi jika perlu keputusan pengguna.
3. **Verifikasi Bukti Nyata:**
   - Jangan menandai tugas `Selesai` hanya karena kode sudah ditulis. Wajib ada bukti dari output test/build atau hasil cek browser.
4. **Ringkasan Penutup:**
   - Sebutkan status akhir tiap item, perubahan penting, dan risiko/catatan lanjutan (misalnya kredensial produksi yang masih placeholder).
