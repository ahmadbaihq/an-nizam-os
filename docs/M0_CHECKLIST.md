# M0 Acceptance Checklist

## Terverifikasi lokal (tanpa toolchain native)
- [x] Folder proyek aktif berada di `c:\Users\ThinkPad\Documents\Software\an-nizam-os`.
- [x] Bug pengecekan tabel `users` di `src/main.js` diperbaiki menjadi verifikasi `schema_migrations`, `domains`, dan `PRAGMA`.
- [x] Sumber tunggal skema SQL diterapkan (`database/migrations/001_initial_schema.sql` di-import lewat `?raw`).
- [x] Tabel `domains` mendukung kustomisasi penuh (tambah, ubah nama, sembunyikan via `is_active`, urutkan, hapus).
- [x] `src-tauri/tauri.conf.json` diperbaiki (`targets: ["nsis", "msi"]`, ikon lokal tersedia di `src-tauri/icons/`, CSP mencakup `https://ipc.localhost`).
- [x] Dokumentasi inti lengkap dan sinkron (`PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `TEST-PLAN.md`, `README.md`).
- [x] `npm install` selesai (18 paket, 0 kerentanan).
- [x] `npm test` (tes migrasi SQLite otomatis) lolos (4/4 pass).
- [x] `npm run build` (build frontend Vite) lolos (`dist/` terbangun bersih).

## Menunggu setup Rust / MSVC / Android SDK (+ ruang disk C:)
- [ ] Tauri desktop development app terbuka di Windows (`npm run tauri -- dev`).
- [ ] File SQLite dibuat di direktori app-config OS, bukan di folder proyek/public.
- [ ] Verifikasi runtime `PRAGMA foreign_keys = ON`, `WAL`, dan capability `sql:default` di `tauri-plugin-sql`.
- [ ] Data tetap ada setelah aplikasi ditutup dan dibuka ulang.
- [ ] Aplikasi berjalan penuh saat Wi-Fi/data seluler dimatikan.
- [ ] Android APK berhasil dibuild dan dipasang di perangkat Samsung target.
