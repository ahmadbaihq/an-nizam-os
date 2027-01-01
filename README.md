# An-Nizam OS

Offline personal life management application for Windows and Android.

> Mengatur kehidupan agar lebih terarah, tanpa membuat kehidupan terasa seperti pekerjaan yang harus terus dikejar.

## Dokumentasi

- [PRD](docs/PRD.md) — visi produk, enam domain awal, pemisahan kegiatan/tugas/proyek, non-goals, dan roadmap M0–M6.
- [Arsitektur](docs/ARCHITECTURE.md) — keputusan teknis, offline-first, catatan pooling SQLite, dan keamanan.
- [Database](docs/DATABASE.md) — skema M0 aktif dan rancangan skema M1–M4.
- [Rencana Pengujian](docs/TEST-PLAN.md) — cakupan tes otomatis dan verifikasi runtime.
- [Checklist M0](docs/M0_CHECKLIST.md) — status penerimaan fondasi M0.

## Ruang Lingkup Saat Ini (M1 & M2 Selesai)
- Shell lintas platform Tauri 2 (Windows & Android) dengan navigasi responsif (sidebar desktop, tab bawah mobile) dan **toggle Light / Dark mode**.
- Frontend bersama HTML/CSS/JavaScript (Vite), tanpa CDN eksternal.
- Skema SQLite lokal **v2** (`001_initial_schema.sql` + `002_m1_core.sql`): `domains`, `inbox_items`, `projects`, `tasks`, `task_logs`, `daily_notes`, serta 3 tabel kegiatan terpisah (`activity_templates`, `activity_schedules`, `activity_logs`).
- **M1:** Inbox, Tugas, Proyek, Kegiatan (3 lapisan terpisah: Template, Jadwal, Aktivitas Aktual & Spontan), dan Domain (dapat dikustomisasi penuh).
- **M2:** Dashboard utama (prioritas maks. 3, jadwal hari ini, tugas mendatang 7 hari, proyek aktif, refleksi singkat), Kalender (Harian / Mingguan / Bulanan dengan ekspansi jadwal berulang in-memory dan pemisahan rencana vs aktual vs deadline), dan Catatan Harian.
- Berikutnya: **M3** (Target/Goals, Finansial, Kesehatan), **M4** (Review reflektif), lalu *polish* desain akhir secara menyeluruh.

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
