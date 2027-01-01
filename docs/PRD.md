# An-Nizam OS — Product Requirements Document (PRD)

**Status:** Draft terstruktur (hasil revisi awal sebelum M1)  
**Target Platform:** Windows (Desktop) & Android (Mobile)  
**Mode:** Full offline, satu database lokal terpisah per perangkat

## 1. Filosofi Produk

**An-Nizam OS** adalah *Personal Life Management System* untuk membantu pengguna mengatur, menjalankan, mencatat, dan mengevaluasi kegiatan hidup secara terarah—**tanpa membuat kehidupan terasa seperti pekerjaan yang harus terus dikejar**.

Prinsip utama:
- Mengatur hidup, bukan mengendalikan hidup pengguna.
- Tidak memaksakan jadwal harian, template aktivitas, atau pengisian semua kolom.
- Evaluasi bersifat reflektif, bukan menghukum.

## 2. Masalah & Solusi Inti

| Masalah | Solusi |
| :--- | :--- |
| Banyak kegiatan dan tanggung jawab | Satu tempat terorganisasi lintas enam domain awal |
| Sering lupa hal yang harus dilakukan | Inbox cepat untuk menangkap semua hal |
| Bingung menentukan prioritas | Prioritas harian realistis (maksimal 3 prioritas utama) |
| Jadwal berubah-ubah | Jadwal fleksibel yang terpisah dari template & catatan aktual |
| Sulit konsisten menjalankan rencana | Pencatatan aktivitas aktual & spontan |
| Banyak ide dan proyek terbengkalai | Manajemen proyek dan langkah berikutnya |
| Tidak tahu perkembangan diri | Review harian, mingguan, dan bulanan |
| Hidup terasa tidak seimbang | Gambaran enam domain kehidupan yang bisa dikustomisasi |

## 3. Enam Domain Awal (Dapat Dikustomisasi)

Kategori awal yang disediakan:
1. **Spiritual** — ibadah dan refleksi spiritual (bukan skor/perlombaan).
2. **Akademik** — perkuliahan, tugas, ujian, praktikum, target akademik.
3. **Skill** — programming, AI, desain, bahasa, eksperimen, portofolio.
4. **Finansial** — pemasukan, pengeluaran, tabungan, anggaran, target finansial.
5. **Kesehatan** — tidur, olahraga, istirahat, pola makan, catatan kondisi diri.
6. **Sosial** — keluarga, teman, tanggung jawab pondok, organisasi, masyarakat.

Pengguna **wajib** dapat menambah, mengubah nama, menyembunyikan (`is_active = 0`), mengurutkan, atau menghapus domain.

## 4. Pemisahan Konsep Data Inti

### A. Tiga jenis data kegiatan (tidak boleh dicampur)
1. **Template kegiatan** — aktivitas yang biasa dilakukan (mis. *Belajar programming*, estimasi 60 menit).
2. **Jadwal kegiatan** — rencana waktu pelaksanaan (mis. *Senin 19.00*).
3. **Aktivitas aktual** — apa yang benar-benar terjadi (mis. *19.15–20.00*, catatan, termasuk aktivitas spontan tanpa jadwal).

Mengubah jadwal satu hari tidak boleh mengubah template; mencatat aktivitas aktual tidak boleh menimpa jadwal rencana sebelumnya.

### B. Kegiatan vs Tugas vs Proyek
- **Kegiatan:** sesuatu yang dilakukan pada waktu tertentu.
- **Tugas:** sesuatu yang perlu diselesaikan (judul, deskripsi, domain, prioritas, deadline, estimasi, status, proyek terkait, langkah berikutnya, hambatan).
- **Proyek:** kumpulan tugas dengan tujuan bersama.

Alur tugas: **Inbox → Organize → Today → Review**.

### C. Target & Perkembangan Diri
Relasi terstruktur: **Tujuan → Proyek → Tugas → Kegiatan → Hasil**.

## 5. Area Fitur per Modul

- **Dashboard utama:** ringkasan hari ini, jadwal hari ini, maksimal 3 prioritas, tugas mendatang, proyek aktif, item Inbox, refleksi singkat. Ringkas dulu, detail saat dibuka.
- **Kalender & waktu:** agenda harian/mingguan/bulanan, kegiatan berulang, deadline tugas, jadwal proyek, aktivitas selesai (rencana vs aktual terpisah).
- **Catatan & jurnal:** daily notes, catatan bebas, pembelajaran, ide, refleksi harian, evaluasi mingguan (opsional, tidak wajib diisi semua).
- **Finansial (M3):** pemasukan, pengeluaran, kategori transaksi, saldo, anggaran, tabungan, ringkasan bulanan.
- **Kesehatan (M3):** tidur, olahraga, aktivitas fisik, istirahat, catatan kondisi harian.
- **Review reflektif (M4):** harian, mingguan, bulanan.

## 6. Non-Goals (Tidak Boleh Dipaksakan)

- AI assistant yang wajib selalu aktif.
- Gamifikasi, leaderboard, skor ibadah, atau streak wajib.
- Otomatisasi jadwal yang memaksakan rutinitas.
- Integrasi WhatsApp.
- Sinkronisasi cloud wajib atau server eksternal.
- Analitik berlebihan atau banyak notifikasi.
- Data pribadi pengguna tidak pernah disimpan di repositori GitHub.

## 7. Peta Pengembangan

| Fase | Fokus | Status |
| :--- | :--- | :--- |
| **M0** | Foundation: struktur proyek, Tauri 2, SQLite lokal, migrasi, verifikasi awal | Dalam pengerjaan |
| **M1** | Core system: CRUD domain, 3 lapisan kegiatan, tugas, proyek, Inbox | Belum mulai |
| **M2** | Daily management: Dashboard, Today, kalender, catatan | Belum mulai |
| **M3** | Life management: target, keuangan, kesehatan | Belum mulai |
| **M4** | Reflection: review harian, mingguan, bulanan | Belum mulai |
| **M5** | Cross-platform: build Windows & Android | Belum mulai |
| **M6** | Stabilization: testing, keamanan (app lock, proteksi lokal & backup), pemulihan data | Belum mulai |
