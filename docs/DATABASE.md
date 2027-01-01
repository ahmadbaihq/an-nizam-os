# An-Nizam OS — Database Schema & Roadmap

Database engine: **SQLite** (`an-nizam-os.db`, disimpan di direktori app-config OS).  
Sumber tunggal skema:
- [001_initial_schema.sql](../database/migrations/001_initial_schema.sql) (v1 — M0 Foundation)
- [002_m1_core.sql](../database/migrations/002_m1_core.sql) (v2 — M1 Core)
- [003_m3_life.sql](../database/migrations/003_m3_life.sql) (v3 — M3 Life Management)
- [004_m4_reviews.sql](../database/migrations/004_m4_reviews.sql) (v4 — M4 Reflection)

## Skema Aktif — v4 (`schema_version = 4`)

| Tabel | Lapisan / Fungsi | Catatan Penting |
| :--- | :--- | :--- |
| `schema_migrations` | Riwayat migrasi yang sudah diterapkan | `version`, `name`, `applied_at` |
| `app_meta` | Metadata aplikasi | `schema_version = '4'`, `app_name`, `storage_mode` |
| `domains` | Bidang kehidupan pengguna | 6 kategori awal; dapat dikustomisasi penuh (`is_active`, `sort_order`) |
| `inbox_items` | Penangkap cepat ide/tugas sebelum diorganisasi | `processed_at` |
| `goals` | Target jangka panjang | Terhubung ke `projects.goal_id` (`ON DELETE SET NULL`) |
| `projects` | Kumpulan tugas dengan tujuan bersama | Diperluas di v3: `goal_id` (ditambah idempoten via `PRAGMA table_info`) |
| `tasks` | Hal yang perlu diselesaikan | Diperluas di v2: `project_id`, `next_action`, `estimated_minutes`, `blocker_note` |
| `task_logs` | Log perubahan tugas | `task_id` dengan `ON DELETE CASCADE` |
| `daily_notes` | Catatan harian | `note_date` unik |
| `activity_templates` | **Lapisan 1:** definisi kegiatan biasa | Durasi perkiraan, domain, `is_active` |
| `activity_schedules` | **Lapisan 2:** jadwal rencana pelaksanaan | `template_id` opsional, `recurrence` (`none`/`daily`/`weekly`), `status` |
| `activity_logs` | **Lapisan 3:** aktivitas aktual & spontan | Tidak pernah menimpa jadwal atau template |
| `finance_categories` | Kategori pemasukan/pengeluaran | Tanpa seed bawaan (ditentukan pengguna) |
| `finance_transactions` | Catatan pemasukan & pengeluaran | Nominal integer Rupiah (`> 0`) |
| `finance_budgets` | Anggaran bulanan per kategori | Unik `(category_id, month_key)` |
| `finance_savings_goals` | Target tabungan | Status otomatis `achieved` saat `saved_amount >= target_amount` |
| `health_logs` | Catatan tidur, olahraga, istirahat, kondisi | `log_date` unik; seluruh kolom opsional |
| `reviews` | Review reflektif harian, mingguan, bulanan | Unik `(period_type, period_start)`; seluruh kolom teks opsional, tanpa skor |

## Status Skema
Seluruh tabel inti M0–M4 sudah aktif di skema **v4**. Tahap berikutnya adalah **M5** (build Windows & Android), **M6** (stabilisasi, backup/restore aman, keamanan, migrasi sisi Rust), dan *polish* desain akhir.
