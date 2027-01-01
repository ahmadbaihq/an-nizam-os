# An-Nizam OS — Design System (Calm Minimal / Minimal Islamic Modern)

Sumber tunggal token: [src/assets/tokens.css](../src/assets/tokens.css)  
Stylesheet komponen & layout: [src/assets/app.css](../src/assets/app.css)  
Ikon SVG lokal: [src/ui/icons.js](../src/ui/icons.js)  
Komponen UI bersama: [src/ui/components.js](../src/ui/components.js)

## 1. Prinsip Visual

- **Calm Minimal / Minimal Islamic Modern:** hangat, tenang, rapi, profesional, dan praktis—tanpa motif dekoratif berlebihan.
- **Offline-first:** tipografi memakai sistem font lokal (`Segoe UI Variable` / `Inter` / `system-ui`), seluruh ikon adalah SVG lokal.
- **Clarity > Complexity:** form tambah disembunyikan di balik tombol `+ Tambah ...` (`collapsibleForm`), kecuali quick-capture satu baris di **Inbox**.
- **Accessibility & Restrained Motion:** fokus terlihat (`:focus-visible`), `aria-current`, `aria-pressed`, `aria-expanded`, `role="progressbar"`, `role="status"`, dan `@media (prefers-reduced-motion: reduce)`.

## 2. Palet & Tema Adaptif (`Light` / `Dark` / `System`)

Dikelola oleh [src/core/theme.js](../src/core/theme.js) (tersimpan di `localStorage` kunci `an-nizam-theme-mode`, mendengarkan `prefers-color-scheme` saat mode `system`).

| Peran Token | Light | Dark | Penggunaan |
| :--- | :--- | :--- | :--- |
| `--bg` | `#f7f5f0` (Warm White) | `#0f1613` | Latar aplikasi |
| `--surface` | `#ffffff` | `#17211d` | Panel, kartu, sidebar |
| `--border` | `#e3ded4` | `#283630` | Garis pemisah tipis |
| `--text` | `#1b2621` | `#eae7df` | Teks utama |
| `--text-muted` | `#617068` | `#93a39b` | Metadata & teks bantu |
| `--accent` | `#1f4e3d` (Forest Green) | `#5cb891` | Aksi utama & indikator aktif |
| `--sage` | `#5c7a6c` (Sage) | `#8aa899` | Penanda netral & sekunder |
| `--gold` / `--gold-line` | `#8c6d32` / `#bfa062` | `#d4b679` / `#b9995b` | Sorotan halus (dipakai hemat) |

## 3. Struktur Navigasi (13 Modul → 4 Grup)

| Grup | Modul |
| :--- | :--- |
| **Harian** | Dashboard, Inbox, Kalender, Catatan |
| **Eksekusi** | Tugas, Proyek, Kegiatan |
| **Kehidupan** | Target, Finansial, Kesehatan, Domain |
| **Refleksi** | Review, Pengaturan |

- **Desktop (> 768px):** sidebar tetap `248px` dengan 4 grup + kontrol tema `Terang / Gelap / Sistem` di bawah.
- **Mobile (≤ 768px, diuji mulai `360px`):** header ringkas + navigasi bawah 5 slot (`Beranda`, `Inbox`, `Tugas`, `Kalender`, `Menu`). Tombol `Menu` membuka *bottom sheet* berisi seluruh 13 modul + kontrol tema (`Escape` / klik backdrop untuk menutup).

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
