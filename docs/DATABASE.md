# An-Nizam OS — Database Schema & Roadmap

Database engine: **SQLite** (`an-nizam-os.db`, disimpan di direktori app-config OS).  
Sumber tunggal skema:
- [001_initial_schema.sql](../database/migrations/001_initial_schema.sql) (v1 — M0 Foundation)
- [002_m1_core.sql](../database/migrations/002_m1_core.sql) (v2 — M1 Core)

## Skema Aktif — v2 (`schema_version = 2`)

| Tabel | Lapisan / Fungsi | Catatan Penting |
| :--- | :--- | :--- |
| `schema_migrations` | Riwayat migrasi yang sudah diterapkan | `version`, `name`, `applied_at` |
| `app_meta` | Metadata aplikasi | `schema_version = '2'`, `app_name`, `storage_mode` |
| `domains` | Bidang kehidupan pengguna | 6 kategori awal; dapat ditambah, diubah nama, disembunyikan (`is_active`), diurutkan (`sort_order`), dan dihapus |
| `inbox_items` | Penangkap cepat ide/tugas sebelum diorganisasi | `processed_at` menandai item selesai/dikonversi |
| `projects` | Kumpulan tugas dengan tujuan bersama | `status`: `active`, `paused`, `done`, `archived` |
| `tasks` | Hal yang perlu diselesaikan | Diperluas di v2: `project_id`, `next_action`, `estimated_minutes`, `blocker_note` (ditambah idempoten via `PRAGMA table_info`) |
| `task_logs` | Log perubahan tugas | `task_id` dengan `ON DELETE CASCADE` |
| `daily_notes` | Catatan harian | `note_date` unik |
| `activity_templates` | **Lapisan 1:** definisi kegiatan yang biasa dilakukan | Durasi perkiraan, domain, `is_active` |
| `activity_schedules` | **Lapisan 2:** jadwal rencana pelaksanaan | `template_id` opsional, `scheduled_date`, `start_time`, `planned_minutes`, `recurrence` (`none`/`daily`/`weekly`), `status` |
| `activity_logs` | **Lapisan 3:** aktivitas aktual & spontan | `schedule_id`/`template_id` opsional, `is_spontaneous`, waktu aktual; **tidak pernah menimpa** jadwal atau template |

## Rancangan Tabel Mendatang

- **M3 (Life management):**
  - `goals` (`Tujuan → Proyek → Tugas → Kegiatan → Hasil`)
  - Modul Finansial: `finance_categories`, `finance_transactions`, `finance_budgets`, `finance_savings_goals`
  - Modul Kesehatan: `health_logs`
- **M4 (Reflection):**
  - `reviews` (harian, mingguan, bulanan)
