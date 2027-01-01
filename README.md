# An-Nizam OS

Offline personal life management application for Windows and Android.

> Mengatur kehidupan agar lebih terarah, tanpa membuat kehidupan terasa seperti pekerjaan yang harus terus dikejar.

## Dokumentasi

- [PRD](docs/PRD.md) — visi produk, enam domain awal, pemisahan kegiatan/tugas/proyek, non-goals, dan roadmap M0–M6.
- [Design System](docs/DESIGN-SYSTEM.md) — token desain Calm Minimal / Minimal Islamic Modern, tema Light/Dark/System, navigasi 4 grup, dan komponen UI bersama.
- [Arsitektur](docs/ARCHITECTURE.md) — keputusan teknis, offline-first, catatan pooling SQLite, dan keamanan.
- [Database](docs/DATABASE.md) — skema M0 aktif dan rancangan skema M1–M4.
- [Rencana Pengujian](docs/TEST-PLAN.md) — cakupan tes otomatis dan verifikasi runtime.
- [Checklist M0](docs/M0_CHECKLIST.md) — status penerimaan fondasi M0.

## Ruang Lingkup Saat Ini (M1–M4 Selesai)
- Shell lintas platform Tauri 2 (Windows & Android) dengan navigasi responsif (sidebar desktop, tab bawah mobile) dan **toggle Light / Dark mode**.
- Frontend bersama HTML/CSS/JavaScript (Vite), tanpa CDN eksternal.
- Skema SQLite lokal **v4** (`001_initial_schema.sql` s.d. `004_m4_reviews.sql`).
- **M1:** Inbox, Tugas, Proyek, Kegiatan (3 lapisan terpisah: Template, Jadwal, Aktivitas Aktual & Spontan), dan Domain (dapat dikustomisasi penuh).
- **M2:** Dashboard utama, Kalender (Harian / Mingguan / Bulanan), dan Catatan Harian.
- **M3:** Target (`Target → Proyek → Tugas`), Finansial (kategori, transaksi Rupiah integer, saldo, anggaran bulanan, target tabungan), dan Kesehatan.
- **M4:** Review reflektif (Harian / Mingguan / Bulanan) dengan ringkasan faktual dan gambaran enam bidang kehidupan tanpa skor atau hukuman.
- **Pengaturan & Backup/Restore:** export/import JSON manual dengan whitelist tabel/kolom, validasi skema, salinan pengaman otomatis sebelum restore, dan rollback otomatis jika restore gagal.
- **Design System (Calm Minimal / Minimal Islamic Modern):** palet warm white / forest green / sage / soft gold, tema adaptif **Light / Dark / System**, ikon SVG lokal, navigasi 13 modul dalam **4 grup**, sidebar desktop + mobile bottom nav dengan drawer (`360px`+), form *collapsible* di seluruh modul, quick-capture 1 baris di Inbox, dan komponen UI bersama tanpa dependensi baru.
- Berikutnya: stabilisasi **M5/M6** (build Android APK, migrasi ke sisi Rust `add_migrations`, enkripsi backup & app lock).

## Prasyarat
- Node.js LTS & npm (untuk frontend build dan tes otomatis).
- Rust toolchain + Visual Studio C++ Build Tools + Windows SDK (untuk build desktop Windows).
- Android Studio, JDK, Android SDK, NDK (untuk build Android APK).

## Perintah

```bash
npm install
npm test              # Tes otomatis skema & migrasi SQLite (Node 24 node:sqlite)
npm run build         # Build frontend saja (belum menghasilkan app native)
npm run tauri -- dev  # Jalankan app desktop Windows dalam mode pengembangan
```

## Database & Migrasi

- Sumber tunggal skema M0 ada di `database/migrations/001_initial_schema.sql` dan di-import langsung melalui Vite (`?raw`) oleh `src/core/migrations.js`.
- File database disimpan di direktori app-config OS sebagai `an-nizam-os.db`.
- Karena `@tauri-apps/plugin-sql` memakai pool koneksi, runner migrasi JS di M0 mengandalkan statement **idempotent** (`CREATE IF NOT EXISTS` / `INSERT OR IGNORE`) — **bukan** transaksi multi-statement lintas koneksi. Sebelum M1 menambah migrasi destruktif, eksekusi migrasi dan PRAGMA per-koneksi disarankan dipindahkan ke sisi Rust (`tauri_plugin_sql::Builder::add_migrations`).

## Offline & Privasi

Aplikasi tidak memerlukan internet untuk penggunaan normal setelah terpasang. Setiap perangkat memiliki database terpisah tanpa sinkronisasi otomatis. Repositori GitHub hanya untuk kode sumber; data pribadi tidak boleh diunggah.
