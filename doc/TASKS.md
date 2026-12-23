# TASKS.md - Blueprint Eksekusi Sistem Informasi IPAL (10 Sesi)

Total **64 FR**, **92 endpoint API**, dan **88 test case** dibagi menjadi **10 sesi fokus**: `0A`, `0B`, `1`, `2`, `3`, `4A`, `4B`, `5A`, `5B`, `6`. Dokumen ini ditulis secara eksplisit (endpoint, halaman UI, enum status, guardrails, dan kode test case) agar dapat dieksekusi dengan presisi tinggi oleh model AI apa pun tanpa mengarang kontrak.

## Aturan Lintas Semua Fase (Wajib Baca Sebelum Mulai)
1. **Jangan mengarang nama path API atau enum status:** Gunakan persis yang tertulis di tiap fase (semua status berbahasa Indonesia `HURUF_BESAR_SNAKE_CASE`).
2. **Jangan pernah mengembalikan `passwordHash`:** Setiap query `users` wajib memakai `select` eksplisit tanpa `passwordHash`.
3. **Serialisasi `BigInt` & `Decimal`:** Prisma mengembalikan `BigInt` untuk kolom uang/ukuran berkas (`baseAmount`, `taxAmount`, `totalAmount`, `fileSizeBytes`) yang akan melempar error pada `JSON.stringify`. Selalu konversi melalui helper `src/lib/api-response.ts`.
4. **Kolom spasial `Unsupported("geography")`:** Tidak bisa diisi langsung melalui `prisma.*.create/update`. Selalu simpan `latitude`/`longitude` (`decimal(10,7)`) via Prisma lalu perbarui kolom `location`/`geometry` melalui `$executeRaw` dalam transaksi yang sama.
5. **Audit log atomik:** Setiap operasi `CREATE`, `UPDATE`, `VOID`, `EXPORT`, `ROLE_CHANGE`, dan `LOGIN` dicatat ke `audit_logs` di dalam `prisma.$transaction`.
6. **Gerbang selesai tiap sesi:** Wajib lulus `npm run typecheck`, `npm run lint`, `npm run test`, dan `npm run build`, lalu centang `[x]` item selesai di file ini, perbarui status di `doc/TEST-PLAN-UAT.md`, pastikan `.env` tidak ikut via `git status`, lalu jalankan `git add -A`, `git commit -m "version 0.abcde: deskripsi perubahan"`, dan `git push origin <branch-aktif>` (mis. `prototype`) sesuai aturan prototipe sementara di root `AGENTS.md`.

---

## Fase 0A - Setup Proyek, Prisma/SQL Server, Seed, Core Libs & Autentikasi (2 FR, 4 Endpoint)

- **Tabel DB:** `users`, `user_sessions`, `audit_logs`, seluruh 33 tabel pada migrasi awal.
- **Endpoint API eksak:**
  - `POST /api/auth/login` (Publik; cek `isActive`, `lockedUntil`, `bcryptjs.compare`, buat sesi `user_sessions`, catat `audit_logs` action `LOGIN`)
  - `POST /api/auth/logout` (Semua peran; set `revokedAt` pada `user_sessions`)
  - `GET /api/auth/me` (Semua peran; kembalikan profil & `roleCode` tanpa `passwordHash`)
  - `POST /api/auth/change-password` (Semua peran; verifikasi kata sandi lama, hash baru `bcryptjs`, cabut sesi lama selain sesi aktif)
- **Halaman UI eksak:** `/login` (form username/password, pesan galat jelas termasuk info akun terkunci sementara, redirect ke `/dashboard`).
- **Enum & aturan kritis:**
  - `role_code`: `ADMIN`, `OPERATOR`, `PETUGAS_L2T`, `SURVEYOR`, `CS`, `PENGAWAS`, `PIMPINAN`.
  - Lockout: gagal login ≥ `LOGIN_MAX_ATTEMPTS` mengunci akun selama `LOGIN_LOCKOUT_MINUTES`; login berhasil mereset `failedLoginAttempts = 0` dan `lockedUntil = null`.
  - Idle timeout: setiap request memeriksa `lastActivityAt` di `user_sessions` terhadap `SESSION_IDLE_TIMEOUT_MINUTES`; jika lewat, tolak HTTP `401` dan set `revokedAt`.
- **Guardrails Fase 0A:**
  - Inisialisasi Next.js (App Router, TypeScript, Tailwind CSS, shadcn/ui) **langsung di root repositori** agar `prisma/schema.prisma` tetap di lokasi semula.
  - Jalankan migrasi Prisma **dan** pastikan dua *filtered unique index* SQL Server (`UQ_users_email_not_null`, `UQ_receipts_active_waste_disposal`) terpasang.
  - Buat helper inti di `src/lib/`: `prisma.ts`, `api-response.ts` (serializer `BigInt`/`Decimal` + format `ApiResponse`, `PaginatedResponse`, `ApiError`), `auth.ts`, `rbac.ts`, `pii.ts` (masking NIK, HP, alamat), `audit.ts`.
  - Buat `prisma/seed.ts` yang membaca `seed-data-contoh.json` (7 peran dengan 2 akun `email: null` untuk memverifikasi *filtered unique index*).
- **Checklist Tugas & FR:**
  - [x] Setup proyek Next.js App Router di root + Tailwind CSS + shadcn/ui + Zod + `bcryptjs` + Vitest + PWA manifest (`manifest.webmanifest`).
  - [x] Setup koneksi SQL Server, migrasi Prisma + *filtered unique index*, dan `prisma/seed.ts` (7 peran + DATA CONTOH fiktif).
  - [x] Bangun helper inti `src/lib/{prisma,api-response,auth,rbac,pii,audit}.ts`.
  - [x] FR-UMUM-01 (Wajib) Pengguna masuk dengan nama pengguna dan kata sandi perorangan, dan keluar dari sistem.
  - [x] FR-ADM-05 (Wajib) Pengguna dapat mengganti kata sandinya sendiri (bagian reset oleh admin diselesaikan di Fase 0B).
- **Test Case Wajib Lulus (Vitest):** `TC-FR-001`, `TC-FR-064` (ganti sandi sendiri), `TC-NFR-001`, `TC-NFR-002` (dasar 401/403).

---

## Fase 0B - Layout RBAC, Manajemen Pengguna, Data Referensi, Settings, Attachments & Audit Log (7 FR, 12 Endpoint)

- **Tabel DB:** `users`, `user_sessions`, `service_areas`, `vehicle_fleets`, `waste_types`, `complaint_categories`, `system_settings`, `attachments`, `audit_logs`.
- **Endpoint API eksak:**
  - `GET /api/users` (`ADMIN`), `POST /api/users` (`ADMIN`, HTTP `201`), `PATCH /api/users/{id}` (`ADMIN`; bila `isActive=false` atau `roleCode` berubah, **cabut semua sesi** user di `user_sessions`), `POST /api/users/{id}/reset-password` (`ADMIN`; cabut semua sesi user)
  - `GET /api/reference-data/{type}` (Semua sesuai hak; `type`: `service-areas`, `vehicle-fleets`, `waste-types`, `complaint-categories`), `POST /api/reference-data/{type}` (`ADMIN`, HTTP `201`), `PATCH /api/reference-data/{type}/{id}` (`ADMIN`)
  - `GET /api/system-settings` (`ADMIN`), `PATCH /api/system-settings/{key}` (`ADMIN`)
  - `GET /api/audit-logs` (`ADMIN`, `PENGAWAS` lihat saja)
  - `POST /api/attachments` (Sesuai hak entitas; multipart/form-data, validasi MIME & `FILE_MAX_SIZE_MB`, simpan ke `FILE_STORAGE_PATH`, HTTP `201`), `GET /api/attachments/{id}` (Sesuai hak entitas; stream file biner dengan pengecekan RBAC)
- **Halaman UI eksak & peningkatan pondasi visual:**
  - Upgrade pondasi visual Fase 0A mengikuti `design-system/simpal-tirta-musi/MASTER.md`, `doc/DESIGN.md`, serta skill `.agents/skills/{ui-ux-pro-max,ui-styling,awesome-shadcn-simpal}`:
    - Muat font **`Plus Jakarta Sans`**, **`Inter`**, dan **`JetBrains Mono`** via `next/font/google` di `src/app/layout.tsx` + daftarkan di `tailwind.config.ts` & `globals.css` (`tokens.css`).
    - Pasang **`@tanstack/react-table`**, **`recharts`**, **`sonner`** (Toaster global di `RootLayout`), serta primitif shadcn/ui (`Sheet`, `Table`, `Tabs`, `Select`, `Skeleton`, `DropdownMenu`, `Separator`, `Tooltip`).
    - Poles ulang `/login` menjadi **Split-Screen Editorial** (panel brand Perumda Tirta Musi gradien navy-ocean `#0B192C` → `#0369A1` di kiri + kartu login bersih di kanan).
  - Layout utama (`src/app/(app)/layout.tsx`): **Sidebar desktop `#0B192C`** + header atas lengket (*breadcrumb*, notifikasi, akun) + navigasi bawah/drawer mobile sesuai `doc/DESIGN.md` & menu dinamis berdasarkan `roleCode`.
  - `/pengguna` (`ADMIN`), `/referensi` (`ADMIN`), `/pengaturan` (`ADMIN`), `/audit-log` (`ADMIN`, `PENGAWAS`).
- **Enum & aturan kritis:**
  - `vehicle_fleets.status`: `AKTIF`, `PERAWATAN`, `NONAKTIF`.
  - `complaint_categories.default_priority`: `RENDAH`, `SEDANG`, `TINGGI`, `DARURAT`.
  - `attachments.entity_type`: `SURVEY`, `SCHEDULE`, `COMPLAINT`, `MANHOLE`, `ASSET`, `DISPOSAL`.
  - `audit_logs.action`: `LOGIN`, `CREATE`, `UPDATE`, `VOID`, `EXPORT`, `ROLE_CHANGE`.
- **Guardrails Fase 0B:**
  - Jangan pernah menyimpan berkas unggahan ke folder `public/` (berkas wajib terproteksi di `FILE_STORAGE_PATH` dan hanya diakses via `GET /api/attachments/{id}`).
  - Bangun komponen tabel reusable (`DataTable` berbasis `@tanstack/react-table` + shadcn `Table`) yang sudah mendukung `page`, `pageSize`, `search`, `sort`, `status`, `dateFrom`, `dateTo`, *skeleton loading*, keadaan kosong berikon, dan keadaan galat agar dipakai ulang di Fase 1–6.
  - Buat komponen `StatusBadge` memakai tabel 5 kelompok warna standar di `doc/DESIGN.md` dan `PageHeader` + `StatCard` (KPI monospasi `tabular-nums`) yang konsisten di seluruh modul.
- **Checklist FR:**
  - [x] FR-UMUM-02 (Wajib) Menu dan tombol tampil sesuai peran; akses langsung halaman/API di luar peran ditolak HTTP 403.
  - [x] FR-UMUM-03 (Wajib) Komponen & standar API daftar data (pencarian, saringan status/periode, pengurutan, pagination).
  - [x] FR-UMUM-04 (Wajib) Validasi Zod pada formulir & API dengan pesan galat Bahasa Indonesia yang menyebut kolom bermasalah.
  - [x] FR-UMUM-05 (Penting) Penonaktifan/pembatalan beralasan (tanpa hapus permanen) tercatat pada `audit_logs`.
  - [x] FR-ADM-01 (Wajib) Admin membuat, mengubah, menonaktifkan akun, dan menetapkan peran (pencabutan sesi instan).
  - [x] FR-ADM-02 (Wajib) Admin mengelola data referensi dan pengaturan sistem.
  - [x] FR-ADM-03 (Wajib) Pencatatan dan penayangan audit log (immutable).
  - [x] Lengkapi bagian reset kata sandi admin pada FR-ADM-05.
- **Test Case Wajib Lulus (Vitest):** `TC-FR-002` s.d. `TC-FR-005`, `TC-FR-060` s.d. `TC-FR-062`, `TC-FR-064` (reset admin), `TC-NFR-002`, `TC-NFR-004`, `TC-BR-012`.

---

## Fase 1 - Data Induk Pelanggan, Pemberitahuan & Kerangka Dashboard (7 FR, 11 Endpoint)

- **Tabel DB:** `customers`, `notifications`, `service_areas`, `audit_logs`.
- **Endpoint API eksak:**
  - `GET /api/customers` (`CS`, `PENGAWAS`, `ADMIN`, `OPERATOR` lihat; PII tersamar untuk peran tanpa hak)
  - `POST /api/customers` (`CS`, `ADMIN`, HTTP `201`; auto-generate `customer_code` unik, update kolom `location` geography via `$executeRaw` bila lat/lng ada)
  - `GET /api/customers/{id}` (Sesuai hak, PII tersamar; memuat riwayat survei, layanan, keluhan)
  - `PATCH /api/customers/{id}` (`CS`, `ADMIN`)
  - `POST /api/customers/{id}/deactivate` (`CS`, `ADMIN`; wajib `reason`)
  - `POST /api/customers/{id}/convert` (`CS`, `PENGAWAS`; ubah `CALON` → `PELANGGAN` hanya bila ada survei berstatus `DITERIMA` sesuai `BR-08`)
  - `GET /api/customers/duplicates` (`CS`, `ADMIN`; cek kemiripan NIK, no HP, alamat)
  - `GET /api/notifications` (Semua peran; hanya notifikasi miliknya), `PATCH /api/notifications/{id}/read` (Semua peran)
  - `GET /api/dashboard/summary` (Kerangka awal sesuai hak), `GET /api/dashboard/trends` (`PENGAWAS`, `PIMPINAN`, `ADMIN`; kerangka awal)
- **Halaman UI eksak:** `/dashboard` (kerangka KPI + keadaan kosong bersih untuk modul Fase 2–5A), `/pelanggan`, `/pelanggan/[id]` (tab riwayat survei, layanan, keluhan).
- **Enum & aturan kritis:**
  - `customers.customer_status`: `CALON`, `PELANGGAN`, `NONAKTIF`.
  - PII masking (`src/lib/pii.ts`): `identityNumber`, `phoneNumber`, dan alamat rinci **hanya** tampil utuh untuk `ADMIN`, `CS`, `PENGAWAS` (dan `PETUGAS_L2T`/`SURVEYOR` terbatas pada tugas miliknya); peran lain (`OPERATOR`, `PIMPINAN`) menerima nilai tersamar (`3201********0001`, `08**-****-0001`).
- **Guardrails Fase 1:**
  - Koordinat `latitude`/`longitude` divalidasi rentang valid (`-90..90`, `-180..180`) dengan presisi `decimal(10,7)`.
  - Jangan buat angka dummy/hardcode di `/dashboard`; selalu query dari DB (mengembalikan `0` bila belum ada data).
- **Checklist FR:**
  - [x] Kerangka halaman `/dashboard` + `GET /api/dashboard/summary` & `GET /api/dashboard/trends`.
  - [x] FR-PLG-01 (Wajib) Tambah, ubah, dan nonaktifkan pelanggan/calon pelanggan beralasan.
  - [x] FR-PLG-02 (Wajib) Kolom wajib identitas, alamat, koordinat (`decimal(10,7)`), status berlangganan, jenis layanan.
  - [x] FR-PLG-03 (Penting) Peringatan & daftar kemiripan data sebelum simpan (NIK, HP, alamat).
  - [x] FR-PLG-04 (Wajib) Penyamaran PII pada API, daftar, dan rincian sesuai peran.
  - [x] FR-PLG-05 (Penting) Rincian pelanggan memuat riwayat survei, layanan lumpur tinja, dan keluhan.
  - [x] FR-PLG-06 (Penting) Konversi calon pelanggan → pelanggan tanpa mengisi ulang data.
  - [x] FR-UMUM-06 (Penting) Pemberitahuan dalam aplikasi & tandai sudah dibaca.
- **Test Case Wajib Lulus (Vitest):** `TC-FR-006`, `TC-FR-013` s.d. `TC-FR-018`, `TC-NFR-003`, `TC-BR-001`.

---

## Fase 2 - Layanan Lumpur Tinja L2T2/L2T3 + Metrik Dashboard Layanan (10 FR, 11 Endpoint)

- **Tabel DB:** `service_requests`, `desludging_schedules`, `schedule_officers`, `vehicle_fleets`, `attachments`, `notifications`, `audit_logs`.
- **Endpoint API eksak:**
  - `GET /api/service-requests`, `POST /api/service-requests` (`CS`, HTTP `201`), `GET /api/service-requests/{id}`, `POST /api/service-requests/{id}/verify` (`PENGAWAS`)
  - `GET /api/desludging-schedules`, `POST /api/desludging-schedules` (`PENGAWAS`, HTTP `201`; tolak HTTP `409` bila armada atau petugas bentrok waktu!)
  - `PATCH /api/desludging-schedules/{id}/status` (`PETUGAS_L2T`, `PENGAWAS`), `POST /api/desludging-schedules/{id}/confirm` (`PENGAWAS`), `POST /api/desludging-schedules/{id}/reschedule` (`PENGAWAS`), `GET /api/desludging-schedules/reminders` (`PENGAWAS`, `CS`)
  - `GET /api/dashboard/schedules/today` (Semua sesuai hak) + sambungkan `FR-DASH-01` ke `GET /api/dashboard/summary`
- **Halaman UI eksak:** `/layanan-lumpur-tinja` (tab Pengajuan, Penjadwalan, Tugas Saya untuk `PETUGAS_L2T`, Pengingat Berkala), `/layanan-lumpur-tinja/[id]`, update kartu penyedotan & jadwal hari ini di `/dashboard`.
- **Enum & transisi status sah:**
  - `service_requests.service_type`: `L2T2`, `L2T3`.
  - `service_requests.verification_status`: `MENUNGGU` → `DISETUJUI` | `DITOLAK` (wajib catatan) | `PERLU_SURVEI`.
  - `service_requests.status`: `BARU` → `TERVERIFIKASI` → `TERJADWAL` → `BERLANGSUNG` → `SELESAI` | `BATAL`.
  - `desludging_schedules.status`: `TERJADWAL` → `BERANGKAT` → `BERLANGSUNG` → `SELESAI_MENUNGGU_KONFIRMASI` (wajib ada ≥1 foto bukti di `attachments`!) → `SELESAI` (hanya lewat `/confirm` oleh `PENGAWAS`) | `JADWAL_ULANG` | `BATAL`.
- **Guardrails Fase 2:**
  - Cek bentrok jadwal (`BR-03`) wajib dilakukan di dalam transaksi untuk **armada** (`vehicleFleetId`) **dan** setiap **petugas** (`schedule_officers.userId`) pada jadwal aktif (`status NOT IN ('BATAL','SELESAI','JADWAL_ULANG')`) dengan irisan `[scheduledStart, scheduledEnd]`.
  - `nextDueDate` (`FR-L2T-06`) dihitung dari `system_settings` key `l2t_periodic_months`; bila masih kosong (`MENUNGGU_VALIDASI`), biarkan `null` dan tampilkan banner info di tab Pengingat (jangan karang angka bulan!).
  - Siapkan helper offline `src/lib/offline-queue.ts` berbasis IndexedDB (`idb`) untuk simpan draf update status + foto bukti petugas saat offline, lengkap dengan `clientDraftId` (*idempotency key*), kompresi foto sisi klien, dan pengecekan sesi sebelum *flush* (jika HTTP `401`, minta masuk ulang tanpa menghapus draf lokal).
- **Checklist FR:**
  - [x] FR-L2T-01 (Wajib) Pencatatan pengajuan penyedotan terhubung ke pelanggan.
  - [x] FR-L2T-02 (Wajib) Verifikasi pengawas (setujui/tolak beralasan/minta survei).
  - [x] FR-L2T-03 (Wajib) Penjadwalan armada & petugas dengan penolakan bentrok (HTTP 409).
  - [x] FR-L2T-04 (Wajib) Daftar tugas petugas, update status, unggah foto bukti (+ draf offline IndexedDB).
  - [x] FR-L2T-05 (Penting) Konfirmasi hasil oleh pengawas sebelum status `SELESAI`.
  - [x] FR-L2T-06 (Penting) Perhitungan `next_due_date` & daftar pengingat berbasis konfigurasi.
  - [x] FR-L2T-07 (Wajib) Pembedaan jenis layanan L2T2 dan L2T3 pada input & filter.
  - [x] FR-L2T-08 (Penting) Pembatalan / penjadwalan ulang beralasan.
  - [x] FR-DASH-01 (Wajib) Kartu jumlah penyedotan selesai & belum selesai di Dashboard.
  - [x] FR-DASH-02 (Wajib) Daftar jadwal penyedotan hari ini & terdekat di Dashboard.
- **Test Case Wajib Lulus (Vitest):** `TC-FR-007`, `TC-FR-008`, `TC-FR-019` s.d. `TC-FR-026`, `TC-BR-002` s.d. `TC-BR-005`, `TC-NFR-011`.

---

## Fase 3 - Limbah Pihak Ketiga, Tarif, Kwitansi + Metrik Dashboard Penerimaan (7 FR, 15 Endpoint)

- **Tabel DB:** `third_party_companies`, `company_vehicles`, `tariff_configs`, `waste_disposals`, `receipts`, `audit_logs`.
- **Endpoint API eksak:**
  - `GET /api/third-party-companies`, `POST /api/third-party-companies` (`OPERATOR`, `ADMIN`, HTTP `201`)
  - `GET /api/third-party-companies/{id}/vehicles`, `POST /api/third-party-companies/{id}/vehicles` (`OPERATOR`, `ADMIN`, HTTP `201`), `PATCH /api/company-vehicles/{id}` (`OPERATOR`, `ADMIN`)
  - `GET /api/tariff-configs` (`ADMIN`, `PENGAWAS`, `OPERATOR`), `POST /api/tariff-configs` (`ADMIN`, HTTP `201`), `PATCH /api/tariff-configs/{id}` (`ADMIN`)
  - `GET /api/waste-disposals`, `POST /api/waste-disposals` (`OPERATOR`, HTTP `201`), `GET /api/waste-disposals/{id}`, `POST /api/waste-disposals/{id}/cancel` (`OPERATOR` + `approvedBy` `PENGAWAS`), `POST /api/waste-disposals/{id}/receipt` (`OPERATOR`, HTTP `201`), `GET /api/receipts/{id}/print` (`OPERATOR`, `PENGAWAS`, `ADMIN`; inkremen `reprintCount`), `GET /api/waste-disposals/recap` (`OPERATOR`, `PENGAWAS`, `PIMPINAN`)
  - Sambungkan `FR-DASH-04` ke `GET /api/dashboard/summary`
- **Halaman UI eksak:** `/limbah-pihak-ketiga` (tab Transaksi, Perusahaan & Kendaraan, Konfigurasi Tarif, Rekap), `/limbah-pihak-ketiga/kwitansi/[id]` (halaman cetak `@media print`), update kartu penerimaan di `/dashboard`.
- **Enum & aturan kritis:**
  - `tariff_configs.status`: `MENUNGGU_VALIDASI`, `AKTIF`, `NONAKTIF`.
  - `waste_disposals.payment_status`: `BELUM_BAYAR`, `LUNAS`, `BATAL`; `status`: `TERCATAT`, `SELESAI`, `BATAL`.
  - `receipts.status`: `AKTIF`, `BATAL`.
- **Guardrails Fase 3:**
  - **Dilarang keras memakai `float` untuk uang:** Hitung `baseAmount`, `taxAmount`, `totalAmount` memakai aritmetika integer (`BigInt` rupiah).
  - Bila tidak ada `tariff_configs` berstatus `AKTIF` (masih `MENUNGGU_VALIDASI`), transaksi tetap bisa dicatat dengan nominal `null` dan badge `MENUNGGU_VALIDASI`, dan penerbitan kwitansi ditolak HTTP `422` dengan pesan jelas sampai tarif resmi diaktifkan admin.
  - Nomor kwitansi (`receipt_number`) wajib di-generate secara atomik di dalam `prisma.$transaction` agar tidak pernah ganda saat request bersamaan.
  - Halaman cetak kwitansi wajib menampilkan label `CONTOH - MENUNGGU VALIDASI` sebelum format resmi diterima, dan menandai **`SALINAN`** bila `reprintCount > 0`.
- **Checklist FR:**
  - [ ] FR-LPK-01 (Wajib) Pencatatan pembuangan limbah pihak ketiga.
  - [ ] FR-LPK-02 (Wajib) Hitung bayar otomatis dari `tariff_configs` (`BigInt`), petugas pencatat tidak dapat mengubah tarif.
  - [ ] FR-LPK-03 (Wajib) Penerbitan & cetak kwitansi bernomor urut (`@media print`) dengan tanda `SALINAN` saat cetak ulang.
  - [ ] FR-LPK-04 (Penting) Pembatalan transaksi & kwitansi beralasan dengan persetujuan pengawas (`cancelApprovedBy`), tidak masuk rekap.
  - [ ] FR-LPK-05 (Wajib) Rekap penerimaan harian & laporan bulanan menurut perusahaan dan jenis limbah.
  - [ ] FR-LPK-06 (Penting) Data referensi perusahaan pihak ketiga dan kendaraannya.
  - [ ] FR-DASH-04 (Penting) Kartu jumlah, volume, dan penerimaan kwitansi pihak ketiga di Dashboard.
- **Test Case Wajib Lulus (Vitest):** `TC-FR-010`, `TC-FR-027` s.d. `TC-FR-032`, `TC-BR-006`, `TC-BR-007`, `TC-NFR-011`.

---

## Fase 4A - Survei Pelanggan Baru & Impor mWater (6 FR, 6 Endpoint)

- **Tabel DB:** `customer_surveys`, `customers`, `attachments`, `import_batches`, `import_errors`, `notifications`, `audit_logs`.
- **Endpoint API eksak:**
  - `GET /api/surveys` (`SURVEYOR` terbatas miliknya, `PENGAWAS`, `CS`), `POST /api/surveys` (`SURVEYOR`, HTTP `201`), `GET /api/surveys/{id}`, `PATCH /api/surveys/{id}` (`SURVEYOR`, `PENGAWAS`), `POST /api/surveys/{id}/review` (`PENGAWAS`), `POST /api/imports/mwater` (`ADMIN`, `PENGAWAS`; mode `preview` & `commit`)
- **Halaman UI eksak:** `/survei`, `/survei/baru` (mobile-first ≤390px, tombol ambil GPS, unggah foto kamera, tombol Simpan Draf Offline & Kirim), `/survei/[id]` (panel review pengawas + tombol lanjut konversi `FR-PLG-06`), dialog Impor mWater.
- **Enum & transisi status sah:**
  - `customer_surveys.status`: `DRAF` → `DIKIRIM` → `DIPERIKSA` → `DITERIMA` | `DITOLAK` | `SURVEI_ULANG`.
  - `customer_surveys.source_system`: `SISTEM`, `MWATER`, `EXCEL`.
- **Guardrails Fase 4A:**
  - Draf (`status = 'DRAF'`) **tidak boleh muncul** di antrean pemeriksaan `PENGAWAS`.
  - Penyimpanan draf offline & foto survei wajib memakai **IndexedDB (`idb`)** di `src/lib/offline-queue.ts` (bukan `localStorage`), dengan kompresi gambar klien, `clientDraftId` untuk mencegah duplikat saat *retry* parsial, dan penanganan HTTP `401` (sesi kedaluwarsa saat offline) tanpa menghapus draf lokal.
  - Impor mWater wajib 2 tahap: `mode=preview` (validasi semua baris, simpan batch `PRATINJAU` & `import_errors`) lalu `mode=commit` (hanya baris valid yang masuk).
- **Checklist FR:**
  - [ ] FR-SRV-01 (Wajib) Formulir survei calon pelanggan mobile-first (≤390px).
  - [ ] FR-SRV-02 (Wajib) Pengambilan koordinat GPS (`decimal(10,7)`) & foto tangki septik/lingkungan.
  - [ ] FR-SRV-03 (Wajib) Pencatatan kesediaan berlangganan & tautan tindak lanjut ke `FR-PLG-06`.
  - [ ] FR-SRV-04 (Penting) Pemeriksaan hasil survei & penugasan survei ulang oleh pengawas.
  - [ ] FR-SRV-05 (Penting) Impor data survei mWater dengan pemetaan kolom, pratinjau, dan laporan kesalahan.
  - [ ] FR-SRV-06 (Pelengkap) Simpan draf offline IndexedDB dan lanjutkan sebelum dikirim.
- **Test Case Wajib Lulus (Vitest):** `TC-FR-033` s.d. `TC-FR-038`, `TC-BR-008`, `TC-NFR-008`.

---

## Fase 4B - Keluhan Pelanggan + Metrik Dashboard Keluhan & Tren (8 FR, 7 Endpoint)

- **Tabel DB:** `complaints`, `complaint_actions`, `complaint_categories`, `attachments`, `notifications`, `audit_logs`.
- **Endpoint API eksak:**
  - `GET /api/complaints` (`CS`, `PENGAWAS`, `PETUGAS_L2T` terbatas miliknya), `POST /api/complaints` (`CS`, HTTP `201`), `GET /api/complaints/{id}`, `POST /api/complaints/{id}/assign` (`CS`, `PENGAWAS`; kirim notifikasi ke petugas), `POST /api/complaints/{id}/actions` (`PETUGAS_L2T`, `CS`, `PENGAWAS`, HTTP `201`), `POST /api/complaints/{id}/close` (`CS`, `PENGAWAS`), `POST /api/complaints/{id}/reopen` (`CS`, `PENGAWAS`; wajib `reason`)
  - Sambungkan `FR-DASH-03` ke `GET /api/dashboard/summary` & finalisasi grafik tren `FR-DASH-06` di `GET /api/dashboard/trends`.
- **Halaman UI eksak:** `/keluhan`, `/keluhan/[id]` (timeline `complaint_actions` + foto penyelesaian + dialog konfirmasi tutup/buka kembali), update kartu keluhan terbuka & grafik tren di `/dashboard`.
- **Enum & transisi status sah:**
  - `complaints.priority`: `RENDAH`, `SEDANG`, `TINGGI`, `DARURAT`.
  - `complaints.status`: `TERBUKA` → `DITUGASKAN` → `DIPROSES` → `MENUNGGU_KONFIRMASI` → `SELESAI` (hanya lewat `/close`) → `DIBUKA_KEMBALI` (hanya lewat `/reopen` beralasan, melanjutkan tiket yang sama).
  - `complaint_actions.action_type`: `CATATAN`, `STATUS`, `PENUGASAN`, `KONFIRMASI`.
- **Guardrails Fase 4B:**
  - `dueAt` dihitung otomatis dari `complaint_categories.sla_hours`; bila `sla_hours` masih `null` (`MENUNGGU_VALIDASI`), biarkan `dueAt = null` dan jangan mengarang batas jam SLA.
  - Tiket tidak boleh langsung diubah ke `SELESAI` lewat `/actions`; wajib melalui endpoint `/close` oleh `CS` atau `PENGAWAS` (`BR-09`).
- **Checklist FR:**
  - [ ] FR-KLH-01 (Wajib) Pencatatan tiket keluhan terhubung ke pelanggan (kanal, kategori, isi).
  - [ ] FR-KLH-02 (Wajib) Penetapan prioritas, penugasan petugas/unit, dan notifikasi otomatis.
  - [ ] FR-KLH-03 (Wajib) Pembaruan status penanganan, catatan tindakan berurutan, dan foto penyelesaian.
  - [ ] FR-KLH-04 (Penting) Konfirmasi tutup tiket & buka kembali tiket beralasan pada riwayat tiket sama.
  - [ ] FR-KLH-05 (Penting) Hitung waktu penyelesaian & tandai tiket melewati `dueAt` (berbasis `sla_hours`).
  - [ ] FR-KLH-06 (Pelengkap) Integrasi kategori keluhan dari data referensi admin.
  - [ ] FR-DASH-03 (Wajib) Kartu jumlah keluhan terbuka menurut kategori & prioritas di Dashboard.
  - [ ] FR-DASH-06 (Pelengkap) Grafik tren layanan, keluhan, dan pembuangan pihak ketiga di Dashboard.
- **Test Case Wajib Lulus (Vitest):** `TC-FR-009`, `TC-FR-012`, `TC-FR-039` s.d. `TC-FR-044`, `TC-BR-009`.

---

## Fase 5A - Aset SIMAS, SCADA Read-Only + Metrik Dashboard SCADA (7 FR, 13 Endpoint)

- **Tabel DB:** `assets`, `asset_maintenance_logs`, `scada_points`, `scada_readings`, `operational_notes`, `import_batches`, `import_errors`, `audit_logs`.
- **Endpoint API eksak:**
  - `GET /api/assets`, `GET /api/assets/{id}`, `POST /api/assets/{id}/maintenance-logs` (`OPERATOR`, HTTP `201`), `POST /api/imports/simas` (`ADMIN`, `OPERATOR`)
  - `GET /api/scada/points`, `POST /api/scada/points` (`OPERATOR`, `ADMIN`, HTTP `201`), `PATCH /api/scada/points/{id}` (`OPERATOR`, `ADMIN`)
  - `GET /api/scada/readings/latest`, `GET /api/scada/readings`, `POST /api/scada/imports` (Adapter/Admin; read-only ingest), `GET /api/scada/alerts`
  - `GET /api/operational-notes`, `POST /api/operational-notes` (`OPERATOR`, HTTP `201`)
  - Sambungkan `FR-DASH-05` ke `GET /api/dashboard/summary`.
- **Halaman UI eksak:** `/aset-scada` (tab Aset SIMAS, Bacaan SCADA & Peringatan, Titik Ukur SCADA, Catatan Operasional, Laporan SCADA Harian/Bulanan), `/aset-scada/[id]`, update kartu ringkasan SCADA & gangguan aset di `/dashboard`.
- **Enum & aturan kritis:**
  - `assets.status`: `AKTIF`, `GANGGUAN`, `PERAWATAN`, `NONAKTIF`; `source_system`: `SIMAS`, `MANUAL`.
  - `asset_maintenance_logs.log_type`: `GANGGUAN`, `PEMELIHARAAN`, `PEMERIKSAAN`; `status`: `TERBUKA`, `DIPROSES`, `SELESAI`.
  - `scada_readings.quality_flag`: `NORMAL`, `HILANG`, `TERLAMBAT`, `DI_LUAR_BATAS`, `TIDAK_VALID`; `source_system`: `SCADA`, `IMPOR`, `MANUAL_TERDOKUMENTASI`.
- **Guardrails Fase 5A:**
  - **Mutlak read-only:** Dilarang keras membuat endpoint atau tombol pengendalian pompa, katup, atau peralatan proses SCADA.
  - Saat mengimpor bacaan SCADA, sistem otomatis menandai `quality_flag = 'DI_LUAR_BATAS'` bila `value < minNormalValue` atau `value > maxNormalValue` (jika batas sudah diisi operator).
  - Laporan operasional SCADA (`FR-AST-04`) **tidak boleh** memasukkan data `HILANG`/`TIDAK_VALID`/`DI_LUAR_BATAS` sebagai rata-rata normal tanpa pemisahan & penanda peringatan (`BR-10`).
  - Query bacaan terbaru & rentang waktu wajib memanfaatkan composite index `(scada_point_id, reading_at)`.
- **Checklist FR:**
  - [ ] FR-AST-01 (Wajib) Daftar aset tersinkron/impor SIMAS beserta waktu sinkronisasi terakhir.
  - [ ] FR-AST-02 (Wajib) Riwayat gangguan & pemeliharaan setiap aset.
  - [ ] FR-AST-03 (Wajib) Manajemen titik ukur & penerimaan data SCADA read-only.
  - [ ] FR-AST-04 (Wajib) Laporan operasional harian & bulanan otomatis dari data SCADA tersimpan.
  - [ ] FR-AST-05 (Penting) Deteksi & daftar peringatan data SCADA hilang, terlambat, atau di luar batas wajar.
  - [ ] FR-AST-06 (Penting) Catatan operasional harian operator yang tampil pada laporan tanggal sama.
  - [ ] FR-DASH-05 (Penting) Ringkasan bacaan SCADA terakhir & gangguan aset terbuka di Dashboard.
- **Test Case Wajib Lulus (Vitest):** `TC-FR-011`, `TC-FR-045` s.d. `TC-FR-050`, `TC-BR-010`, `TC-NFR-005` (indeks SCADA).

---

## Fase 5B - Peta Jaringan Pipa dan Manhole (5 FR, 6 Endpoint)

- **Tabel DB:** `pipe_segments`, `manholes`, `manhole_updates`, `customers`, `complaints`, `attachments`, `import_batches`, `import_errors`, `audit_logs`.
- **Endpoint API eksak:**
  - `GET /api/map/layers` (Semua sesuai hak; kembalikan GeoJSON FeatureCollection untuk lapisan `pipes`, `manholes`, dan opsional `customers` + `complaints` sesuai RBAC dengan PII tersamar)
  - `GET /api/pipe-segments`, `GET /api/manholes`, `GET /api/manholes/{id}`, `PATCH /api/manholes/{id}` (Petugas berhak, `OPERATOR`, `PENGAWAS`; buat baris `manhole_updates` + `audit_logs` dalam transaksi), `POST /api/imports/webgis` (`ADMIN`)
- **Halaman UI eksak:** `/peta` (MapLibre GL JS full-height, panel kontrol lapisan, pencarian kode/wilayah/kondisi, drawer rincian & form pembaruan manhole + unggah foto).
- **Enum & aturan kritis:**
  - `manholes.condition_status`: `BAIK`, `PERLU_PERBAIKAN`, `RUSAK`, `BELUM_DIPERIKSA`.
  - `manholes.update_status`: `BELUM_DIPERBARUI`, `SUDAH_DIPERBARUI`.
- **Guardrails Fase 5B:**
  - API **tidak pernah** mengembalikan objek biner `geography` mentah SQL Server — selalu kembalikan `latitude`/`longitude` atau GeoJSON valid.
  - Saat `PATCH /api/manholes/{id}` mengubah koordinat atau saat impor WebGIS menyimpan pipa/manhole, sinkronkan kolom `geography` via `$executeRaw` (`geography::STGeomFromText(..., 4326)`).
  - Lapisan `customers` dan `complaints` pada peta wajib memeriksa peran di server dan menyamarkan PII pada properti GeoJSON (`FR-PETA-04`).
- **Checklist FR:**
  - [ ] FR-PETA-01 (Wajib) Peta MapLibre jaringan pipa & manhole + impor GeoJSON WebGIS PTM.
  - [ ] FR-PETA-02 (Penting) Pencarian pipa & manhole berdasarkan kode, wilayah, dan kondisi dengan fokus lokasi peta.
  - [ ] FR-PETA-03 (Wajib) Pembaruan kondisi, foto, dan riwayat perbaikan manhole beserta pemantauan `update_status`.
  - [ ] FR-PETA-04 (Pelengkap) Lapisan tambahan pelanggan & keluhan sesuai hak akses (PII tersamar).
  - [ ] FR-PETA-05 (Penting) Riwayat perubahan jaringan tercatat di `manhole_updates` dan `audit_logs`.
- **Test Case Wajib Lulus (Vitest):** `TC-FR-051` s.d. `TC-FR-055`, `TC-BR-011`.

---

## Fase 6 - Laporan Excel/PDF, Impor Excel, Pencadangan & Pemulihan, UAT (5 FR, 7 Endpoint)

- **Tabel DB:** Seluruh modul laporan, `import_batches`, `import_errors`, `backup_logs`, `audit_logs`.
- **Endpoint API eksak:**
  - `GET /api/reports/{reportType}` (Sesuai hak; `reportType`: `l2t`, `limbah-pihak-ketiga`, `survei`, `keluhan`, `aset-scada`, `manhole`)
  - `GET /api/reports/{reportType}/export?format=xlsx|pdf` (Sesuai hak; ExcelJS untuk `xlsx`, `pdfkit` untuk `pdf`; PII tersamar bagi peran tanpa hak; wajib catat `audit_logs` action `EXPORT`!)
  - `POST /api/imports/excel` (`ADMIN`, `PENGAWAS`; mode `preview` & `commit`), `GET /api/imports/{id}/errors` (`ADMIN`, `PENGAWAS`)
  - `POST /api/backups` (`ADMIN`, HTTP `201`; mengantrekan job pencadangan status `DIANTREKAN` untuk dieksekusi oleh SQL Server Agent / Task Scheduler / skrip CLI server, bukan menjalankan `BACKUP DATABASE` sinkron di Route Handler), `GET /api/backups` (`ADMIN`), `POST /api/backups/{id}/restore` (`ADMIN`; hanya di lingkungan uji, mengantrekan job `PEMULIHAN_DIANTREKAN` dengan konfirmasi eksplisit)
- **Halaman UI eksak:** `/laporan` (pilihan modul, periode harian/mingguan/bulanan, saringan status, pratinjau tabel, tombol Ekspor Excel & PDF, tampilan keterangan periode/waktu cetak/nama pencetak), `/impor` (pratinjau + daftar kesalahan baris), `/cadangan` (antrekan & pantau job backup infrastruktur, riwayat `backup_logs`, tombol antrekan uji pemulihan).
- **Guardrails Fase 6:**
  - Gunakan **`pdfkit`** murni Node.js (jangan pakai Puppeteer). Pastikan setiap dokumen PDF dan Excel mencantumkan: periode, waktu cetak (WIB), nama pencetak, dan watermark/catatan `CONTOH - MENUNGGU VALIDASI` sebelum format resmi diterima.
  - Eksekusi fisik `BACKUP`/`RESTORE` SQL Server dan salin berkas dilakukan oleh **skrip CLI server / SQL Server Agent / Task Scheduler** yang memperbarui status pada `backup_logs` (`DIANTREKAN` → `BERJALAN` → `BERHASIL`/`GAGAL`); pastikan endpoint `POST /api/backups/{id}/restore` ditolak di lingkungan produksi dan hanya mengantrekan uji pemulihan di lingkungan uji dengan konfirmasi eksplisit.
  - Verifikasi bahwa berkas Excel/PDF yang diekspor oleh peran tanpa hak PII **tidak mengandung** NIK atau nomor HP utuh.
- **Checklist FR:**
  - [ ] FR-LAP-01 (Wajib) Laporan harian, mingguan, dan bulanan untuk seluruh modul dengan saringan periode & status.
  - [ ] FR-LAP-02 (Wajib) Ekspor Excel (ExcelJS) dan PDF (`pdfkit`) sesuai isi layar.
  - [ ] FR-LAP-03 (Wajib) Penyamaran PII pada berkas ekspor sesuai hak akses + pencatatan di `audit_logs`.
  - [ ] FR-LAP-04 (Penting) Pencantuman periode, waktu cetak, dan nama pengguna pencetak di layar, PDF, dan cetak.
  - [ ] FR-ADM-04 (Wajib) Pencadangan basis data & berkas unggahan serta uji pemulihan ke lingkungan uji.
- **Test Case Wajib Lulus (Vitest + UAT):** `TC-FR-056` s.d. `TC-FR-059`, `TC-FR-063`, `TC-NFR-005` s.d. `TC-NFR-012`.

---

## Tugas Pendukung Pasca-Wawancara & Serah Terima
- [ ] Setelah wawancara, revisi seluruh dokumen & skema sesuai `doc/VALIDASI-WAWANCARA.md` (tarif, pajak, periode L2T2/L2T3, SLA, format kwitansi/laporan, parameter SCADA, akses integrasi).
- [ ] Jalankan seluruh 88 test case `doc/TEST-PLAN-UAT.md` bersama petugas pendamping tiap area dan tutup seluruh cacat kritis.
- [ ] Susun panduan pengguna per peran, dokumentasi instalasi & pemeliharaan, pelatihan, dan berita acara serah terima.
