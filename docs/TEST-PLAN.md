# An-Nizam OS — Test Plan

## Strategi Pengujian
- Setiap perubahan skema/logika inti wajib memiliki pengujian otomatis yang dapat dijalankan ulang (`npm test`).
- Verifikasi build frontend (`npm run build`) dilakukan terpisah dari verifikasi runtime native (`tauri dev` / APK Android).
- Tidak ada fase yang dianggap selesai tanpa bukti hasil pengujian nyata.

## M0 — Foundation Tests

### Otomatis (dapat dijalankan tanpa Rust/Android SDK)
File: `tests/migrations.test.mjs` (menggunakan `node:test` + `node:sqlite` bawaan Node 24)
- Parser SQL (`splitSqlStatements`) menangani komentar `--`, string bertanda kutip tunggal, dan titik koma di dalam string.
- Migrasi `001_initial_schema.sql` berjalan bersih pada SQLite dengan `foreign_keys = ON` dan `journal_mode = WAL`.
- Migrasi bersifat idempoten (dijalankan 2x tidak menduplikasi data dan tidak mengubah `schema_migrations`).
- 6 domain awal terbentuk dengan `is_active = 1` dan `sort_order` benar.
- Domain dapat ditambah, diubah nama, disembunyikan (`is_active = 0`), diurutkan ulang, dan dihapus (tugas terkait menjadi `domain_id = NULL` karena `ON DELETE SET NULL`).
- Penghapusan tugas menghapus `task_logs` terkait (`ON DELETE CASCADE`).
- Constraint `CHECK` menolak `tasks.status`, `tasks.priority`, dan `domains.is_active` yang tidak valid.
- `daily_notes.note_date` menolak duplikat.
- `verifyFoundation` mengembalikan versi skema, jumlah domain total/aktif, serta status `PRAGMA` dengan akurat.

### Manual / Runtime (memerlukan Rust + MSVC / Android SDK)
- [ ] `npm run tauri -- dev` membuka jendela aplikasi di Windows.
- [ ] Status UI menampilkan `Siap`, `v1 · 6/6 domain aktif`, dan `FK ON · WAL`.
- [ ] File `an-nizam-os.db` dibuat di direktori app-config OS, bukan di folder proyek.
- [ ] Tutup dan buka ulang aplikasi → data uji tetap tersimpan.
- [ ] Mode offline (Wi-Fi/data dimatikan) → aplikasi terbuka dan berfungsi tanpa error jaringan.
- [ ] Capability `sql:default` diverifikasi cukup untuk `load`/`execute`/`select` pada versi `tauri-plugin-sql` yang terpasang.
- [ ] Build Android APK berhasil dan berjalan di perangkat Samsung target.
