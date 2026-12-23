# Paket Lengkap SRS Sistem Informasi IPAL Perumda Tirta Musi

Versi paket: 0.2, 22 Desember 2026. Status: draf lengkap untuk validasi wawancara narasumber IPAL minggu depan, siap dieksekusi agent AI per fase dan siap dipresentasikan atau diserahkan sebagai dokumen kerja.

Nama anggota kelompok: (diisi)
Pembimbing magang: (diisi)
Pembimbing lapangan: (diisi)

## Isi paket dan urutan baca
1. `doc/SRS-Sistem-Informasi-IPAL-v0.2.md`, `.docx`, dan `.pdf`: dokumen utama untuk pengembangan, presentasi, dan serah terima dokumen.
2. `doc/PRD.md`: ringkasan produk, lingkup, aktor, dan prioritas.
3. `doc/AGENTS.md`: aturan wajib agent AI sebelum menulis kode.
4. `doc/DATABASE.md`, `prisma/schema.prisma`, `database/schema.sql`: rancangan data SQL Server.
5. `doc/DESIGN.md` dan `design-system/simpal-tirta-musi/MASTER.md`: rancangan tampilan PWA & master design system.
6. `.agents/skills/`: skill workspace otomatis untuk agent AI (`ui-ux-pro-max`, `ui-styling`, `design-system`, `awesome-shadcn-simpal`, `simpal-sqlserver-nextjs`).
7. `doc/API.md` dan `openapi.yaml`: kontrak backend API.
8. `doc/TASKS.md`: backlog eksekusi per fase berkode FR.
9. `doc/TEST-PLAN-UAT.md`: rencana pengujian dan UAT berkode.
10. `doc/VALIDASI-WAWANCARA.md`: 30 item validasi dan pemetaan revisinya.
11. `doc/PROMPT-EKSEKUSI-AGENT.md`: prompt siap pakai per fase.
12. `seed-data-contoh.json`: data fiktif berlabel DATA CONTOH.
13. `.env.example`: contoh konfigurasi tanpa rahasia asli.

## Keputusan yang sudah terkunci
- Bahasa dan framework: TypeScript dan Next.js untuk PWA utama serta backend API.
- Tampilan: Tailwind CSS dan shadcn/ui, Bahasa Indonesia, responsif untuk komputer kantor dan telepon genggam.
- Basis data: Microsoft SQL Server di server yang disetujui perusahaan.
- Akses data: Prisma ORM untuk tabel relasional dan migrasi. Query SQL khusus untuk kolom spasial geography atau geometry, dengan pertukaran data peta memakai GeoJSON atau WKT.
- Peta: MapLibre GL JS.
- Excel: ExcelJS untuk impor dan ekspor.
- Berkas: penyimpanan berkas di server perusahaan, metadata berkas di SQL Server.
- Keamanan: HTTPS wajib, akun perorangan, hak akses berbasis peran diperiksa di server, audit log, pencadangan terjadwal.
- Mobile: PWA adalah platform utama. Flutter hanya aplikasi Android pendamping petugas lapangan bila wawancara membuktikan kebutuhan offline yang kuat. Tidak ada native Windows dan tidak ada Rust pada lingkup ini.
- SCADA: adapter atau impor read-only. Sistem tidak mengendalikan pompa atau peralatan proses.

## Fakta dan asumsi
Penanda [FAKTA DOKUMEN] berarti berasal dari dokumen enam area sistem Bagian Air Limbah yang diterima pada diskusi hari pertama magang, 21 Desember 2026. Penanda [ASUMSI RANCANGAN] berarti usulan kelompok yang belum dikonfirmasi narasumber. Tarif, nama pejabat, jumlah pengguna, periode penyedotan, batas waktu keluhan, dan parameter SCADA tidak dikarang. Semuanya kosong atau berstatus menunggu validasi sampai dokumen resmi diterima.

## Cara eksekusi agent AI
1. Agent membaca README, AGENTS, PRD, SRS, DATABASE, DESIGN, dan API sebelum coding.
2. Agent mengerjakan satu fase dari TASKS.md, bukan seluruh sistem dalam satu prompt.
3. Setiap fase memakai prompt pada PROMPT-EKSEKUSI-AGENT.md dan berhenti pada gerbang validasi yang tertulis.
4. Data contoh hanya dari seed-data-contoh.json. Data pribadi asli tidak masuk repositori, seed, tangkapan layar, atau lingkungan uji tanpa izin pembimbing.
5. Setelah wawancara, jawaban dicatat pada VALIDASI-WAWANCARA.md, lalu SRS dan file teknis direvisi sebelum aturan final dikunci di kode.
6. Selesai berarti kode FR terkait lulus test case pada TEST-PLAN-UAT.md, bukan hanya tampilan terlihat jadi.

## Ringkasan jumlah
- Kebutuhan fungsional: 64 FR.
- Kebutuhan nonfungsional: 12 NFR.
- Aturan bisnis: 12 BR.
- Tabel basis data: 33 tabel.
- Endpoint API: 92 endpoint.
- Item validasi wawancara: 30 item.
