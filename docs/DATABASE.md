# An-Nizam OS — Database Schema & Roadmap

Database engine: **SQLite** (`an-nizam-os.db`, disimpan di direktori app-config OS).  
Sumber tunggal skema M0: [001_initial_schema.sql](../database/migrations/001_initial_schema.sql).

## Skema Aktif — M0 (`schema_version = 1`)

| Tabel | Fungsi | Catatan Penting |
| :--- | :--- | :--- |
| `schema_migrations` | Riwayat versi migrasi yang sudah diterapkan | Dibuat oleh migration runner (`version`, `name`, `applied_at`) |
| `app_meta` | Metadata aplikasi (`schema_version`, `app_name`, `storage_mode`) | Key-value sederhana |
| `domains` | Bidang kehidupan pengguna | 6 kategori awal (`Spiritual`, `Akademik`, `Skill`, `Finansial`, `Kesehatan`, `Sosial`); mendukung tambah, ubah nama, sembunyikan (`is_active`), urutkan (`sort_order`), dan hapus |
| `tasks` | Daftar tugas dasar | `domain_id` nullable dengan `ON DELETE SET NULL`; `status` & `priority` dibatasi `CHECK` |
| `inbox_items` | Penangkap cepat ide/tugas sebelum diorganisasi | `processed_at` menandai item yang sudah diproses |
| `daily_notes` | Catatan harian | `note_date` unik |
| `task_logs` | Log perubahan tugas | `task_id` dengan `ON DELETE CASCADE` |

Indeks M0:
- `idx_domains_active_sort` (`is_active`, `sort_order`)
- `idx_tasks_status` (`status`)
- `idx_tasks_domain` (`domain_id`)
- `idx_tasks_due_date` (`due_date`)

## Rancangan Tabel Mendatang (Belum Dibuat di M0)

Tabel berikut sengaja **belum** dimasukkan ke migrasi M0 agar skema tetap ringkas dan bertahap sesuai roadmap:

- **M1 (Core system):**
  - `activity_templates` — definisi kegiatan yang biasa dilakukan (judul, domain, durasi perkiraan, catatan default).
  - `activity_schedules` — rencana waktu pelaksanaan (`template_id` opsional, tanggal/jam mulai, durasi rencana, aturan ulang, status: `planned`, `running`, `done`, `postponed`, `cancelled`).
  - `activity_logs` — aktivitas aktual & spontan (`schedule_id` opsional, `template_id` opsional, waktu mulai/selesai aktual, catatan pelaksanaan). Tidak menimpa `activity_schedules` atau `activity_templates`.
  - `projects` — proyek dengan tujuan bersama (`domain_id`, `goal_id` opsional, status, deadline).
  - Perluasan `tasks`: kolom `project_id`, `next_action`, `estimated_minutes`, `blocker_note`.
- **M3 (Life management):**
  - `goals` — target jangka panjang (`domain_id`, rentang waktu, status) untuk menghubungkan `Tujuan → Proyek → Tugas → Kegiatan → Hasil`.
  - Modul Finansial: `finance_categories`, `finance_transactions`, `finance_budgets`, `finance_savings_goals`.
  - Modul Kesehatan: `health_logs` (tidur, olahraga, aktivitas fisik, istirahat, catatan kondisi).
- **M4 (Reflection):**
  - `reviews` — review harian, mingguan, dan bulanan (`period_type`, `period_start`, `period_end`, jawaban reflektif opsional).
