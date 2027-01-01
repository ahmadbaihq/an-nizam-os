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

## Terverifikasi runtime Windows (`npm run tauri -- dev`)
- [x] Tauri desktop development app terbuka di Windows (`npm run tauri -- dev`, `target\debug\an-nizam-os.exe`).
- [x] File SQLite dibuat di direktori app-config OS (`%APPDATA%\id.annur.annizamos\an-nizam-os.db`), bukan di folder proyek/public.
- [x] Bug capability ditemukan dan diperbaiki: `sql:allow-execute` ditambahkan ke `src-tauri/capabilities/default.json` (karena `sql:default` di `tauri-plugin-sql 2.7.0` hanya memberi `allow-close`, `allow-load`, `allow-select`).
- [x] Isi database live terverifikasi: `journal_mode = wal`, 7 tabel (`app_meta`, `daily_notes`, `domains`, `inbox_items`, `schema_migrations`, `task_logs`, `tasks`), `schema_migrations = [(1, 'initial_schema')]`, dan 6 domain aktif.
- [ ] Data tetap ada setelah aplikasi ditutup dan dibuka ulang (uji manual oleh pengguna).
- [ ] Aplikasi berjalan penuh saat Wi-Fi/data seluler dimatikan (uji manual oleh pengguna).

## Menunggu setup Android SDK/NDK
- [ ] Android APK berhasil dibuild dan dipasang di perangkat Samsung target.
