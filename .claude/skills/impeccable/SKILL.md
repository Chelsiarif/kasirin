---
name: impeccable
description: Standar kualitas desain UI/UX modern, formal, elegan, dan ringan. Gunakan saat merancang halaman, komponen, layout responsif, atau melakukan audit visual di browser.
---

# Impeccable UI Craft (Formal & Lightweight)

Bangun antarmuka yang terasa seperti software profesional matang—bukan template generik.

## Prinsip Visual
- **Hierarki Jelas:** satu titik fokus utama per layar (di kasir: area scan/input barang dan total bayar harus langsung terbaca).
- **Keteraturan Grid & Ruang:** gunakan spacing konsisten (kelipatan 4px/8px), alignment lurus, dan batas garis tipis (`#E2E8F0`) alih-alih bayangan tebal berlebihan.
- **Warna Formal Terkendali:** ikuti palet `CLAUDE.md` (Deep Navy/Slate untuk aksi utama, Off-White/Cool Gray untuk latar, aksen Emerald/Amber/Crimson hanya untuk status fungsional). Hindari gradien mencolok dan warna neon.
- **Tipografi & Angka:** gunakan kontras ukuran/bobot teks yang tegas, serta wajib `tabular-nums` untuk seluruh harga, subtotal, kembalian, stok, dan laporan.

## Interaktivitas & Responsivitas
- **Mobile (~375px):** target sentuh minimal ~44px, tombol scan mudah dijangkau jempol, hindari tabel lebar yang memaksa scroll horizontal kasar.
- **Desktop (~1280px+):** manfaatkan *split-view*, kepadatan informasi seimbang, fokus keyboard terlihat jelas (`focus-visible`), dan pintasan keyboard bekerja mulus.
- **Ringan:** pakai ikon SVG tipis yang konsisten, skeleton loading sederhana, dan micro-interaction cepat tanpa library animasi berat.

## Audit Visual Wajib (di Browser)
- Cek keterbacaan teks, jarak antar elemen, konsistensi radius/padding, overflow di 3 viewport (375px, 768px, 1280px+), serta kondisi state kosong (empty state), loading, dan error.
