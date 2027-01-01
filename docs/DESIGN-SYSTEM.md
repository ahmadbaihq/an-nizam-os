# An-Nizam OS — Design System (Calm Minimal / Minimal Islamic Modern)

Sumber tunggal token: [src/assets/tokens.css](../src/assets/tokens.css)  
Stylesheet komponen & layout: [src/assets/app.css](../src/assets/app.css)  
Ikon SVG lokal: [src/ui/icons.js](../src/ui/icons.js)  
Komponen UI bersama: [src/ui/components.js](../src/ui/components.js)

## 1. Prinsip Visual

- **Calm Minimal / Minimal Islamic Modern:** hangat, tenang, rapi, profesional, dan praktis—tanpa motif dekoratif berlebihan.
- **Offline-first:** font **Inter** lokal (`.woff2` + `LICENSES.txt` di `src/assets/fonts/`) dan seluruh ikon adalah SVG lokal.
- **Garis hari:** banner `#163a2b` menampilkan status jendela waktu sholat perkiraan (`Subuh / Dzuhur / Ashar / Maghrib / Isya`), tanggal Hijriah offline via `Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura')`, dan jadwal real pengguna yang dipetakan berdasarkan jam mulai.
- **Clarity > Complexity:** form tambah disembunyikan di balik tombol `+ Tambah ...` (`collapsibleForm`), kecuali quick-capture satu baris di **Inbox**.
- **Accessibility & Restrained Motion:** fokus terlihat (`:focus-visible`), `aria-current`, `aria-pressed`, `aria-expanded`, `role="progressbar"`, `role="status"`, dan `@media (prefers-reduced-motion: reduce)`.

## 2. Palet & Tema Adaptif (`Light` / `Dark` / `System`)

Dikelola oleh [src/core/theme.js](../src/core/theme.js) (tersimpan di `localStorage` kunci `an-nizam-theme-mode`, mendengarkan `prefers-color-scheme` saat mode `system`).

| Peran Token | Warm Light | Forest Dark | Penggunaan |
| :--- | :--- | :--- | :--- |
| `--bg` | `#f6f4ef` | `#0b1411` | Latar aplikasi |
| `--surface` | `#ffffff` | `#121e19` | Panel utama |
| `--surface-sage` | `#e6ece7` | `#1a2a23` | Slot fokus terisi & kartu Jadwal |
| `--surface-sand` | `#f4efe4` | `#1a241f` | Strip hari pada 7 Hari ke Depan |
| `--border` / `--border-dashed` | `#e3e0d8` / `#dcd7cc` | `#23352d` / `#2c4138` | Border halus & slot fokus kosong |
| `--accent` | `#1f4f3c` | `#4aa881` | Forest green & hari aktif |
| `--sage-btn` | `#6e917f` | `#4ca37c` | Tombol `Selesai` tenang |
| `--gold` | `#9a7d42` | `#cfb070` | Angka fokus `1/2/3` & sorotan halus |

## 3. Struktur Navigasi (13 Modul → 4 Grup)

| Grup | Modul |
| :--- | :--- |
| **Utama** | Hari ini, Inbox, Tugas |
| **Perencanaan** | Kalender, Catatan, Proyek, Aktivitas |
| **Pilar Hidup** | Target, Keuangan, Kesehatan, Domain |
| **Sistem** | Refleksi, Pengaturan |

- **Desktop (> 768px):** sidebar `224px` dengan brand `An-Nizam` + dot hijau, 4 grup, dan kontrol tema **`Light` / `Dark` / `System`** di bawah.
- **Mobile (≤ 768px, `360px`+):** topbar `An-Nizam` + tanggal singkat, bottom nav 5 slot (`Hari ini`, `Inbox`, `Tugas`, `Aktivitas`, `Menu`), serta *bottom sheet* berisi semua modul + kontrol tema.

## 4. Komponen UI Bersama (`src/ui/components.js`)

| Komponen | Kegunaan |
| :--- | :--- |
| `pageHeader` | Eyebrow beraksen garis emas tipis, judul `h1`, deskripsi, dan slot aksi |
| `sectionHeader` | Judul panel + tombol aksi kanan |
| `statCard` | Kartu angka (`tabular-nums`), opsional bisa diklik |
| `badge` | Label status (`neutral`, `ok`, `gold`, `warn`, `danger`) |
| `domainDot` / `domainBadge` | Titik warna halus untuk 6 domain awal & domain kustom |
| `progressBar` | Indikator progres tipis (`role="progressbar"`) untuk Proyek, Target, Anggaran, Tabungan |
| `button` | Varian `primary`, `secondary`, `ghost`, `danger`, `danger-ghost` + dukungan ikon SVG |
| `collapsibleForm` | Form tambah ringkas dengan tombol buka/tutup & fokus otomatis |
| `emptyState` | Tampilan kosong tenang dengan ikon, pesan, dan tombol aksi opsional |
| `feedbackNode` / `showFeedback` | Pesan status `aria-live="polite"` |
| `confirmBar` | Konfirmasi hapus/restore inline (tanpa popup `window.confirm`) |
| `statusRow` | Baris key-value status sistem/database |
