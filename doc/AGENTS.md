# AGENTS.md - Aturan Agent AI Sistem Informasi IPAL

Dokumen ini wajib dibaca sebelum agent AI mengubah kode, skema, atau dokumen proyek ini.

## Sumber kebenaran
Urutan sumber kebenaran:
1. Hasil validasi wawancara yang sudah disetujui (`doc/VALIDASI-WAWANCARA.md`)
2. `doc/SRS-Sistem-Informasi-IPAL-v0.2.md` (sumber kebenaran utama; `.docx`/`.pdf` hanya artefak ekspor pada tonggak rilis)
3. `doc/PRD.md`
4. `doc/DATABASE.md`, `prisma/schema.prisma`, `database/schema.sql`
5. `doc/API.md`, `openapi.yaml`
6. `doc/DESIGN.md` dan `design-system/simpal-tirta-musi/MASTER.md` (`tokens.css`, `tokens.json`)
7. `doc/TASKS.md` dan `doc/TEST-PLAN-UAT.md`

## Skill Workspace Wajib (`.agents/skills/`)
Repositori ini memiliki skill workspace yang otomatis terdeteksi Antigravity. Sebelum menulis kode terkait, agent **wajib membaca dan mengikuti**:
- **UI/UX & Desain:** `.agents/skills/ui-ux-pro-max/SKILL.md`, `.agents/skills/ui-styling/SKILL.md`, `.agents/skills/design-system/SKILL.md`, dan `.agents/skills/awesome-shadcn-simpal/SKILL.md` (beserta `design-system/simpal-tirta-musi/MASTER.md`).
- **Backend, SQL Server & Keamanan:** `.agents/skills/simpal-sqlserver-nextjs/SKILL.md`.

Bila ada pertentangan antar dokumen, agent berhenti dan melaporkan pertentangannya, bukan memilih sendiri.

## Stack & konvensi implementasi terkunci
- **Bahasa dan framework:** TypeScript dan Next.js (**App Router** + **Route Handlers** pada `src/app/api/**/route.ts`) untuk PWA utama serta backend API. Tidak memakai Pages Router.
- **Lokasi proyek:** Proyek Next.js diinisialisasi **langsung di root repositori** sejajar dengan `prisma/`, `database/`, `doc/`, `openapi.yaml`, dan `seed-data-contoh.json`.
- **Struktur direktori standar:**
  - `src/app/` — halaman PWA (App Router) dan Route Handlers (`src/app/api/.../route.ts`)
  - `src/components/` — komponen UI (`ui/` untuk shadcn/ui, komponen fitur per modul)
  - `src/lib/` — utilitas terpusat (`prisma.ts`, `auth.ts`, `rbac.ts`, `pii.ts`, `audit.ts`, `api-response.ts`, `offline-queue.ts`)
  - `src/services/` — logika bisnis per modul yang dipanggil Route Handlers
  - `prisma/seed.ts` — skrip seed dari `seed-data-contoh.json`
  - `tests/` — pengujian otomatis Vitest
- **Tampilan & UI Polish:** Tailwind CSS, shadcn/ui, `lucide-react` (tanpa emoji sebagai ikon), **`@tanstack/react-table`** (DataTable), **`recharts`** (grafik dashboard & SCADA), **`sonner`** (toast notifikasi), serta tipografi **`Plus Jakarta Sans`** + **`Inter`** + **`JetBrains Mono`** dimuat via `next/font/google`. Bahasa Indonesia, responsif komputer kantor & telepon genggam, mengikuti `doc/DESIGN.md` dan `design-system/simpal-tirta-musi/MASTER.md`.
- **Validasi:** Zod untuk seluruh payload API dan formulir, menghasilkan respons galat terstandar (`code`, `message`, `details[{field, message}]`).
- **Basis data:** Microsoft SQL Server di server yang disetujui perusahaan.
- **Akses data:** Prisma ORM untuk tabel relasional dan migrasi (`onDelete: NoAction, onUpdate: NoAction` pada seluruh relasi SQL Server). Query SQL khusus (`$queryRaw` / `$executeRaw`) untuk kolom spasial `geography` dengan pertukaran data peta memakai GeoJSON (serta WKT *on-demand* via `.STAsText()`).
- **Autentikasi & sesi:** Sesi server kustom pada tabel `user_sessions` (cookie HTTP-only `ipal_session` untuk PWA dengan rahasia `SESSION_SECRET` — **tanpa NextAuth** — dan Bearer token untuk aplikasi pendamping/adapter), hashing kata sandi dengan **`bcryptjs`**, pembatasan percobaan login gagal (`failed_login_attempts`, `locked_until`), dan *idle timeout*.
- **Peta:** MapLibre GL JS.
- **Excel & PDF:** **ExcelJS** untuk impor/ekspor Excel; **`pdfkit`** untuk pembuatan PDF laporan di backend (`GET /api/reports/{reportType}/export?format=pdf`); halaman cetak HTML **`@media print`** untuk kwitansi (`GET /api/receipts/{id}/print`). Tidak memakai Puppeteer/headless Chrome.
- **Offline PWA:** **IndexedDB** (via `idb`) untuk draf formulir lapangan dan antrean kirim beserta foto (jangan memakai `localStorage` untuk foto/lampiran). Wajib menyertakan `clientDraftId` (*idempotency key*) agar *retry* parsial tidak menggandakan data, kompresi foto di sisi klien sebelum disimpan, dan pemeriksaan sesi sebelum *flush* (bila HTTP `401`, minta masuk ulang tanpa menghapus draf lokal).
- **Berkas & pencadangan:** Penyimpanan berkas di server perusahaan (`FILE_STORAGE_PATH`), metadata di SQL Server (`attachments`), dan akses berkas **wajib** melalui `GET /api/attachments/{id}` dengan pemeriksaan RBAC (bukan direktori statis publik). Eksekusi pencadangan & pemulihan SQL Server/berkas berjalan di **level infrastruktur** (SQL Server Agent / Windows Task Scheduler / skrip CLI terisolasi); endpoint `/api/backups` hanya mengantrekan *job* (`DIANTREKAN`) atau memantau status pada `backup_logs`, bukan menjalankan `BACKUP/RESTORE DATABASE` sinkron di dalam HTTP Route Handler.
- **Pengujian:** **Vitest** untuk unit/integrasi API & aturan bisnis (Playwright opsional untuk E2E).
- **Mobile:** PWA adalah platform utama. Flutter hanya aplikasi Android pendamping petugas lapangan bila wawancara membuktikan kebutuhan offline yang kuat. Tidak ada native Windows dan tidak ada Rust pada lingkup ini.
- **SCADA:** Adapter atau impor read-only. Sistem tidak mengendalikan pompa atau peralatan proses.

Agent tidak mengganti stack, tidak menambah Rust, tidak membuat native Windows, tidak menambah Puppeteer, dan tidak memindahkan basis data ke layanan cloud tanpa persetujuan tertulis pembimbing.

## Aturan data dan keamanan
- Jangan mengarang tarif, pajak, periode L2T2 atau L2T3, batas waktu keluhan, nama pejabat, jumlah pengguna, atau parameter SCADA. Nilai tersebut berasal dari konfigurasi (`tariff_configs`, `system_settings`, `complaint_categories`, `scada_points`) dan dokumen resmi setelah validasi.
- Jangan memakai data pribadi pelanggan asli pada seed, pengujian, tangkapan layar, log, atau repositori. Gunakan DATA CONTOH fiktif dari `seed-data-contoh.json`.
- Nomor identitas, nomor telepon, dan alamat rinci hanya tampil bagi peran berhak, tersamar bagi peran lain pada daftar, rincian, peta, API, dan ekspor, serta akses ekspornya tercatat pada `audit_logs`.
- Kata sandi disimpan tersandi dengan `bcryptjs`. Rahasia hanya dari variabel lingkungan, tidak pernah ditulis di kode atau dokumen.
- Hak akses diperiksa di server pada setiap Route Handler. Menyembunyikan tombol di tampilan tidak cukup. Perubahan peran atau penonaktifan akun wajib mencabut sesi aktif di `user_sessions`.
- Data operasional tidak dihapus permanen. Gunakan penonaktifan atau pembatalan beralasan, tercatat pada `audit_logs` di dalam transaksi Prisma (`prisma.$transaction`).
- Nilai uang disimpan sebagai `BigInt` rupiah atau `Decimal` tetap, tidak memakai `float`/`number` pecahan mengambang untuk perhitungan uang.
- Adapter SCADA bersifat read-only. Agent tidak membuat fungsi pengendalian pompa, katup, atau peralatan proses.
- Aplikasi PWA dan aplikasi Android pendamping tidak terhubung langsung ke SQL Server. Semua akses melalui backend API.

## Aturan pengerjaan
- Kerjakan satu fase (atau sub-fase `0A`/`0B`/`4A`/`4B`/`5A`/`5B`) `doc/TASKS.md` dalam satu sesi. Sebutkan kode FR yang dikerjakan pada laporan hasil.
- Patuhi daftar endpoint API eksak, enum status, dan guardrails (`BigInt` serializer, `select` tanpa `passwordHash`, `$executeRaw` untuk `geography`, transaksi `prisma.$transaction`) yang tertulis pada fase terkait di `doc/TASKS.md`.
- Sebelum coding, periksa `prisma/schema.prisma`, `doc/DATABASE.md`, `doc/API.md`, dan `openapi.yaml` yang terkait. Ubah semuanya bersama bila ada perubahan kontrak.
- Migrasi basis data harus dapat dijalankan ulang pada lingkungan uji dan tidak menghapus data tanpa persetujuan.
- Sebelum menyatakan satu fase selesai, agent **wajib menjalankan dan meluluskan**:
  1. Pemeriksaan tipe (`npm run typecheck` / `tsc --noEmit`)
  2. Linting (`npm run lint`)
  3. Pengujian otomatis (`npm run test`) untuk FR/NFR/BR fase terkait
  4. Build produksi (`npm run build`)
- Setelah verifikasi lulus, agent memperbarui tanda centang `[x]` pada `doc/TASKS.md` dan status hasil uji pada `doc/TEST-PLAN-UAT.md` untuk item yang benar-benar sudah diuji.
- Tampilan Bahasa Indonesia, istilah mengikuti istilah kerja petugas IPAL, responsif, mengikuti *design tokens* & warna status pada `doc/DESIGN.md`, dan dapat dipakai dari telepon genggam.
- Laporan dan kwitansi mengikuti format resmi setelah diterima. Sebelum itu, tandai templat sebagai `CONTOH - MENUNGGU VALIDASI`.
- **Aturan Git otomatis (khusus masa pengembangan prototipe sementara — juga terpasang sebagai always-on rule di root `AGENTS.md`):**
  - Setelah melakukan perubahan dan **seluruh gerbang verifikasi wajib (`typecheck`, `lint`, `test`, `build`) lulus** (atau setelah pembaruan dokumen/konfigurasi selesai), agent **wajib** menjalankan `git status`, memastikan tidak ada berkas rahasia (`.env`, `.env.local`, data pribadi asli) yang ikut ter-stage, lalu menjalankan `git add -A`, `git commit`, dan `git push origin <branch-aktif>` (cek branch aktif via `git branch --show-current`, saat ini `prototype`).
  - **Standar pesan commit wajib:** `version 0.abcde: deskripsi perubahan` (5 digit angka versi setelah `0.` yang naik berurutan dari commit versi sebelumnya; cek `git log -n 5 --oneline` terlebih dahulu).
    - Contoh: `version 0.00010: selesaikan Fase 0A fondasi Next.js, Prisma SQL Server, seed 7 peran, dan autentikasi`, lalu berikutnya `version 0.00020: selesaikan Fase 0B layout RBAC, pengguna, referensi, attachments, dan audit log`, atau `version 0.00021: perbaiki validasi ...` untuk perbaikan kecil.
  - Aturan auto commit & push ini hanya berlaku selama masa pengembangan prototipe sementara dan akan dicabut kembali saat masuk tahap produksi/serah terima.

## Gerbang berhenti (klarifikasi batas)
Bedakan dua situasi berikut:
- **Lanjut bangun kerangka (jangan berhenti):** Selama wawancara belum selesai, agent **tetap membangun** UI, API, validasi, RBAC, audit log, dan pengujian memakai konfigurasi berstatus `MENUNGGU_VALIDASI` (nilai tarif/SLA/periode/parameter SCADA kosong/placeholder), mode impor `"file"`, dan penanda templat `CONTOH - MENUNGGU VALIDASI`.
- **Wajib berhenti dan minta keputusan manusia bila:**
  1. Diminta mengunci nilai final/produksi untuk tarif, pajak, periode L2T2/L2T3, SLA, atau parameter SCADA tanpa dokumen resmi.
  2. Diminta merilis kwitansi/laporan resmi tanpa format resmi perusahaan.
  3. Diminta membuat koneksi langsung ke sistem produksi SIMAS, SCADA, WebGIS PTM, atau mWater tanpa izin dan spesifikasi akses resmi.
  4. Data pribadi pelanggan asli diminta masuk repositori atau lingkungan uji tanpa izin tertulis pembimbing.
  5. Tempat pemasangan produksi belum disetujui atau muncul kebutuhan baru di luar enam area layanan.

## Laporan hasil setiap fase
Laporan wajib berisi:
1. Kode FR yang diselesaikan.
2. Daftar berkas yang dibuat/diubah.
3. Migrasi atau perubahan skema yang dibuat.
4. Hasil perintah verifikasi (`typecheck`, `lint`, `test`, `build`) dan test case `TEST-PLAN-UAT.md` yang dijalankan apa adanya.
5. Asumsi yang masih terbuka (`MENUNGGU_VALIDASI`).
6. Langkah berikutnya untuk fase selanjutnya.

Jangan menyatakan selesai bila pengujian dan build belum dijalankan.
