# PROMPT-EKSEKUSI-AGENT.md - Prompt Siap Pakai per Sesi (10 Sesi)

Cara pakai: kirim **Prompt pembuka** digabung dengan **satu prompt fase/sub-fase** di bawah ini dalam satu sesi agent AI. Setiap fase telah dilengkapi daftar endpoint eksak, enum status, guardrails, dan kode test case di `doc/TASKS.md` agar akurat dieksekusi oleh model AI ukuran kecil maupun besar.

## Prompt pembuka (sertakan di awal setiap sesi)
```text
Baca README.md, doc/AGENTS.md, doc/PRD.md, doc/SRS-Sistem-Informasi-IPAL-v0.2.md, doc/DATABASE.md, prisma/schema.prisma, doc/DESIGN.md, design-system/simpal-tirta-musi/MASTER.md, doc/API.md, openapi.yaml, doc/TASKS.md, dan doc/TEST-PLAN-UAT.md.
Aktifkan dan ikuti skill workspace di .agents/skills/ (ui-ux-pro-max, ui-styling, design-system, awesome-shadcn-simpal, simpal-sqlserver-nextjs).

Patuhi seluruh aturan di doc/AGENTS.md dan bagian "Aturan Lintas Semua Fase" di doc/TASKS.md:
- Proyek Next.js (TypeScript, App Router + Route Handlers /api/*) di root repositori.
- Tailwind CSS, shadcn/ui, @tanstack/react-table, recharts, sonner, lucide-react (tanpa emoji sebagai ikon), tipografi Plus Jakarta Sans + Inter + JetBrains Mono (next/font/google), design system Executive Water-Utility Command Center (design-system/simpal-tirta-musi/MASTER.md & doc/DESIGN.md), Bahasa Indonesia.
- Zod, bcryptjs, sesi server kustom `user_sessions` (cookie HTTP-only `ipal_session` + `SESSION_SECRET` tanpa NextAuth, plus Bearer token), SQL Server (`NEWSEQUENTIALID()`), Prisma ORM (NoAction), $executeRaw untuk kolom geography (GeoJSON), MapLibre GL JS, ExcelJS, pdfkit (PDF laporan backend), @media print (kwitansi), IndexedDB/idb dengan `clientDraftId` (offline PWA), backup/restore berbasis job infrastruktur (`backup_logs`), dan Vitest. Tanpa Rust, tanpa native Windows, tanpa Puppeteer.
- JANGAN mengarang path API, enum status (wajib HURUF_BESAR_SNAKE_CASE Bahasa Indonesia), tarif, pajak, periode L2T2/L2T3, SLA, atau parameter SCADA. Tetap bangun kerangka berstatus MENUNGGU_VALIDASI dan berhenti hanya pada gerbang berhenti produksi di doc/AGENTS.md.
- JANGAN pernah mengembalikan passwordHash di respons API; selalu konversi BigInt/Decimal melalui src/lib/api-response.ts; selalu catat audit_logs di dalam prisma.$transaction.

Sebelum melapor selesai, wajib jalankan dan luluskan: typecheck, lint, test (Vitest) untuk semua TC-* fase ini, dan build. Setelah lulus, centang [x] item selesai di doc/TASKS.md dan perbarui status di doc/TEST-PLAN-UAT.md, lalu wajib jalankan git status (pastikan .env dan data pribadi tidak ikut), git add -A, git commit dengan format "version 0.abcde: deskripsi perubahan", dan git push origin <branch-aktif> (cek dengan git branch --show-current, saat ini prototype) sesuai aturan prototipe sementara di root AGENTS.md & doc/AGENTS.md. Akhiri dengan laporan standar doc/AGENTS.md.
```

---

## Fase 0A — Setup Proyek, Prisma/SQL Server, Seed, Core Libs & Autentikasi
**Kode FR:** `FR-UMUM-01`, `FR-ADM-05` *(bagian ganti kata sandi sendiri)*
```text
Kerjakan hanya Fase 0A di doc/TASKS.md.
Ikuti persis daftar Endpoint API eksak (4 endpoint /api/auth/*), Halaman UI (/login), Enum, Guardrails, dan Test Case Wajib Lulus pada bagian Fase 0A di doc/TASKS.md. Inisialisasi Next.js App Router langsung di root repositori sejajar prisma/ dan doc/, pasang 2 filtered unique index SQL Server, buat prisma/seed.ts (7 peran dari seed-data-contoh.json), dan bangun helper inti src/lib/{prisma,api-response,auth,rbac,pii,audit}.ts.
```

## Fase 0B — Layout RBAC, Pengguna, Data Referensi, Settings, Attachments & Audit Log
**Kode FR:** `FR-UMUM-02`, `FR-UMUM-03`, `FR-UMUM-04`, `FR-UMUM-05`, `FR-ADM-01`, `FR-ADM-02`, `FR-ADM-03`, `FR-ADM-05` *(bagian reset admin)*
```text
Kerjakan hanya Fase 0B di doc/TASKS.md.
Ikuti persis daftar Endpoint API eksak (12 endpoint: users, reference-data, system-settings, audit-logs, attachments), peningkatan pondasi visual (muat Plus Jakarta Sans + Inter + JetBrains Mono via next/font/google, pasang @tanstack/react-table, recharts, sonner, poles ulang /login menjadi Split-Screen Editorial, bangun App Shell dark-navy #0B192C di src/app/(app)/layout.tsx, komponen reusable DataTable, StatusBadge, PageHeader, StatCard), Halaman UI (/pengguna, /referensi, /pengaturan, /audit-log), Guardrails (jangan simpan file di public/, cabut sesi user_sessions saat nonaktif/ubah peran), dan Test Case Wajib Lulus pada Fase 0B di doc/TASKS.md.
```

## Fase 1 — Data Induk Pelanggan, Pemberitahuan & Kerangka Dashboard
**Kode FR:** `FR-PLG-01`, `FR-PLG-02`, `FR-PLG-03`, `FR-PLG-04`, `FR-PLG-05`, `FR-PLG-06`, `FR-UMUM-06`
```text
Kerjakan hanya Fase 1 di doc/TASKS.md.
Ikuti persis daftar Endpoint API eksak (11 endpoint: customers, notifications, kerangka dashboard/summary & trends), Halaman UI (/dashboard, /pelanggan, /pelanggan/[id]), aturan PII masking, sinkronisasi kolom geography via $executeRaw (decimal(10,7)), Guardrails, dan Test Case Wajib Lulus pada Fase 1 di doc/TASKS.md.
```

## Fase 2 — Layanan Lumpur Tinja L2T2/L2T3 + Metrik Dashboard Layanan
**Kode FR:** `FR-L2T-01`, `FR-L2T-02`, `FR-L2T-03`, `FR-L2T-04`, `FR-L2T-05`, `FR-L2T-06`, `FR-L2T-07`, `FR-L2T-08`, `FR-DASH-01`, `FR-DASH-02`
```text
Kerjakan hanya Fase 2 di doc/TASKS.md.
Ikuti persis daftar Endpoint API eksak (11 endpoint: service-requests, desludging-schedules, dashboard/schedules/today), Halaman UI (/layanan-lumpur-tinja, /layanan-lumpur-tinja/[id], update /dashboard), transisi status sah, cek bentrok armada & petugas (HTTP 409) dalam transaksi, helper offline IndexedDB (src/lib/offline-queue.ts), Guardrails, dan Test Case Wajib Lulus pada Fase 2 di doc/TASKS.md.
```

## Fase 3 — Limbah Pihak Ketiga, Tarif, Kwitansi + Metrik Dashboard Penerimaan
**Kode FR:** `FR-LPK-01`, `FR-LPK-02`, `FR-LPK-03`, `FR-LPK-04`, `FR-LPK-05`, `FR-LPK-06`, `FR-DASH-04`
```text
Kerjakan hanya Fase 3 di doc/TASKS.md.
Ikuti persis daftar Endpoint API eksak (15 endpoint: third-party-companies, company-vehicles, tariff-configs, waste-disposals, receipts), Halaman UI (/limbah-pihak-ketiga, /limbah-pihak-ketiga/kwitansi/[id] @media print, update /dashboard), perhitungan BigInt rupiah (tanpa float), status MENUNGGU_VALIDASI bila tarif resmi belum ada, tanda SALINAN pada cetak ulang, Guardrails, dan Test Case Wajib Lulus pada Fase 3 di doc/TASKS.md.
```

## Fase 4A — Survei Pelanggan Baru & Impor mWater
**Kode FR:** `FR-SRV-01`, `FR-SRV-02`, `FR-SRV-03`, `FR-SRV-04`, `FR-SRV-05`, `FR-SRV-06`
```text
Kerjakan hanya Fase 4A di doc/TASKS.md.
Ikuti persis daftar Endpoint API eksak (6 endpoint: surveys & imports/mwater), Halaman UI mobile-first (/survei, /survei/baru, /survei/[id]), draf offline + foto di IndexedDB (idb), pratinjau & laporan kesalahan impor mWater, Guardrails, dan Test Case Wajib Lulus pada Fase 4A di doc/TASKS.md.
```

## Fase 4B — Keluhan Pelanggan + Metrik Dashboard Keluhan & Tren
**Kode FR:** `FR-KLH-01`, `FR-KLH-02`, `FR-KLH-03`, `FR-KLH-04`, `FR-KLH-05`, `FR-KLH-06`, `FR-DASH-03`, `FR-DASH-06`
```text
Kerjakan hanya Fase 4B di doc/TASKS.md.
Ikuti persis daftar Endpoint API eksak (7 endpoint: complaints & actions), Halaman UI (/keluhan, /keluhan/[id], update kartu keluhan & grafik tren di /dashboard), transisi status sah (/close & /reopen beralasan), perhitungan dueAt berbasis sla_hours tanpa mengarang SLA, Guardrails, dan Test Case Wajib Lulus pada Fase 4B di doc/TASKS.md.
```

## Fase 5A — Aset SIMAS, SCADA Read-Only + Metrik Dashboard SCADA
**Kode FR:** `FR-AST-01`, `FR-AST-02`, `FR-AST-03`, `FR-AST-04`, `FR-AST-05`, `FR-AST-06`, `FR-DASH-05`
```text
Kerjakan hanya Fase 5A di doc/TASKS.md.
Ikuti persis daftar Endpoint API eksak (13 endpoint: assets, imports/simas, scada/points, scada/readings, scada/imports, scada/alerts, operational-notes), Halaman UI (/aset-scada, /aset-scada/[id], update /dashboard), aturan SCADA mutlak read-only, deteksi DI_LUAR_BATAS/HILANG/TERLAMBAT, Guardrails, dan Test Case Wajib Lulus pada Fase 5A di doc/TASKS.md.
```

## Fase 5B — Peta Jaringan Pipa dan Manhole
**Kode FR:** `FR-PETA-01`, `FR-PETA-02`, `FR-PETA-03`, `FR-PETA-04`, `FR-PETA-05`
```text
Kerjakan hanya Fase 5B di doc/TASKS.md.
Ikuti persis daftar Endpoint API eksak (6 endpoint: map/layers, pipe-segments, manholes, imports/webgis), Halaman UI (/peta dengan MapLibre GL JS), pertukaran GeoJSON + $executeRaw geography SQL Server, lapisan opsional pelanggan/keluhan dengan PII tersamar, Guardrails, dan Test Case Wajib Lulus pada Fase 5B di doc/TASKS.md.
```

## Fase 6 — Laporan Excel/PDF, Impor Excel, Pencadangan & Pemulihan, UAT
**Kode FR:** `FR-LAP-01`, `FR-LAP-02`, `FR-LAP-03`, `FR-LAP-04`, `FR-ADM-04`
```text
Kerjakan hanya Fase 6 di doc/TASKS.md.
Ikuti persis daftar Endpoint API eksak (7 endpoint: reports, reports/export, imports/excel, imports/errors, backups & restore), Halaman UI (/laporan, /impor, /cadangan), ekspor ExcelJS & pdfkit (tanpa Puppeteer) dengan PII tersamar + audit_logs EXPORT + periode/waktu cetak/pencetak + label CONTOH - MENUNGGU VALIDASI, uji pemulihan lingkungan uji, Guardrails, dan jalankan seluruh Test Case Wajib Lulus pada Fase 6 di doc/TASKS.md.
```

---

## Prompt revisi setelah wawancara
```text
Baca doc/VALIDASI-WAWANCARA.md yang sudah diisi. Revisi doc/SRS-Sistem-Informasi-IPAL-v0.2.md, doc/PRD.md, doc/DATABASE.md, prisma/schema.prisma, database/schema.sql, doc/DESIGN.md, doc/API.md, openapi.yaml, doc/TASKS.md, dan doc/TEST-PLAN-UAT.md sesuai keputusan wawancara. Bila kode Fase 0A ke atas sudah dibuat, sertakan rencana migrasi Prisma yang aman tanpa menghapus data. Tandai perubahan pada riwayat revisi. Nilai tarif, periode, batas waktu, format, dan parameter hanya diisi dari dokumen resmi atau jawaban narasumber yang tercatat. Laporkan setiap file yang berubah dan asumsi yang masih terbuka.
```
