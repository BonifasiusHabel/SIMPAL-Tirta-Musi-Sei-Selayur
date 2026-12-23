# PRD Sistem Informasi IPAL Perumda Tirta Musi

Versi 0.2, 22 Desember 2026. Status draf untuk validasi wawancara. Nama kelompok dan pembimbing diisi setelah dikonfirmasi.

## 1. Masalah
Enam area layanan Bagian Air Limbah saat ini tersebar pada SIMAS, SCADA, WebGIS PTM, mWater, dan beberapa berkas Excel. [FAKTA DOKUMEN] Akibat turunannya adalah data pelanggan tersimpan pada komputer pribadi, laporan direkap manual, data SCADA disalin manual ke laporan, hak akses belum terpusat, dan riwayat perubahan tidak tercatat. [ASUMSI RANCANGAN]

| No | Area | Sistem saat ini | Masalah tercatat |
|---|---|---|---|
| 1 | Manajemen aset dan SCADA | Program SIMAS untuk aset. SCADA IPAL dan stasiun pompa sudah berjalan. | Data SCADA masih dipindahkan manual ke laporan. |
| 2 | Jaringan pipa dan manhole | WebGIS PTM memuat gambar jaringan pipa dan manhole. | Data manhole masih dalam proses pembaruan. |
| 3 | Layanan lumpur tinja L2T2 dan L2T3 | Aplikasi Excel dengan basis data Excel. | Data pelanggan tersimpan pada komputer pribadi dan terdapat isu keamanan data. |
| 4 | Limbah swasta dan pihak ketiga | Formulir Excel untuk pencatatan pembuangan, kwitansi, dan laporan per bulan. | Pencatatan dan rekap laporan dilakukan manual pada berkas terpisah. |
| 5 | Survei pelanggan baru | Formulir Excel dan aplikasi mobile mWater untuk survei tangki septik. | Data survei tersebar pada dua tempat dan belum terhubung ke data pelanggan. |
| 6 | Keluhan pelanggan dan customer service | Formulir Excel. | Pencatatan keluhan dan tindak lanjutnya belum terpusat. |

## 2. Tujuan produk
Satu PWA internal dengan basis data SQL Server terpusat untuk dashboard, data induk pelanggan, layanan lumpur tinja L2T2 dan L2T3, limbah pihak ketiga dan kwitansi, survei pelanggan baru, keluhan, aset dan laporan SCADA, peta pipa dan manhole, laporan, pengguna, audit log, dan pencadangan. [ASUMSI RANCANGAN]

## 3. Pengguna
| Kode peran | Peran | Tanggung jawab |
|---|---|---|
| ADMIN | Admin Sistem | Mengelola akun, peran, hak akses, data referensi, konfigurasi, pencadangan, dan pemulihan. |
| OPERATOR | Operator IPAL | Memantau aset dan data SCADA, mencatat gangguan dan pemeliharaan, mencatat pembuangan pihak ketiga bila ditugaskan, dan menyusun laporan operasional. |
| PETUGAS_L2T | Petugas Layanan Lumpur Tinja | Melihat jadwal penyedotan, melaksanakan penyedotan, memperbarui status, dan mengunggah foto bukti. |
| SURVEYOR | Surveyor | Melakukan survei calon pelanggan dan tangki septik di lapangan melalui PWA atau aplikasi pendamping. |
| CS | Customer Service | Mencatat pengajuan layanan dan keluhan, memantau tindak lanjut, dan mengelola data pelanggan sesuai hak. |
| PENGAWAS | Pengawas | Memverifikasi pengajuan, menyetujui jadwal, mengonfirmasi hasil pekerjaan, memeriksa survei dan laporan. |
| PIMPINAN | Pimpinan atau Pembaca Laporan | Melihat dashboard dan laporan tanpa mengubah data operasional. |

Nama peran dan pembagian tugas divalidasi pada wawancara. [ASUMSI RANCANGAN]

## 4. Lingkup
Masuk lingkup: enam area di atas ditambah dashboard, data induk, laporan dan ekspor Excel serta PDF, impor data lama, pengguna dan RBAC, audit log, pencadangan, dan pemberitahuan dalam aplikasi.
Di luar lingkup: penggantian perangkat SCADA dan jaringan fisik, penggantian SIMAS dan WebGIS PTM sebagai sistem sumber, layanan publik tanpa akun, pembayaran daring pelanggan, native Windows, dan pengendalian peralatan proses.

## 5. Stack terkunci
- Bahasa dan framework: TypeScript dan Next.js (App Router + Route Handlers `/api/*`, diinisialisasi di root repositori) untuk PWA utama serta backend API.
- Tampilan: Tailwind CSS, shadcn/ui, `@tanstack/react-table`, `recharts`, `sonner`, `lucide-react`, dan tipografi `Plus Jakarta Sans` + `Inter` + `JetBrains Mono` (`next/font/google`), mengikuti `design-system/simpal-tirta-musi/MASTER.md` & `doc/DESIGN.md`, Bahasa Indonesia, responsif untuk komputer kantor dan telepon genggam.
- Validasi & pengujian: Zod untuk validasi formulir/API dan Vitest untuk pengujian otomatis.
- Basis data: Microsoft SQL Server di server yang disetujui perusahaan.
- Akses data: Prisma ORM (`onDelete: NoAction, onUpdate: NoAction`) untuk tabel relasional dan migrasi. Query SQL khusus untuk kolom spasial geography atau geometry, dengan pertukaran data peta memakai GeoJSON (serta WKT on-demand).
- Peta: MapLibre GL JS.
- Excel & PDF: ExcelJS untuk impor dan ekspor Excel; `pdfkit` untuk ekspor PDF laporan di backend; halaman cetak HTML `@media print` untuk kwitansi.
- Offline PWA: IndexedDB (`idb`) untuk draf formulir dan antrean kirim beserta foto.
- Berkas: penyimpanan berkas di server perusahaan, metadata berkas di SQL Server, diakses melalui API terproteksi RBAC.
- Keamanan: HTTPS wajib, akun perorangan, `bcryptjs`, sesi server (`user_sessions`) dengan idle timeout dan lockout login gagal, RBAC diperiksa di server, audit log, pencadangan terjadwal.
- Mobile: PWA adalah platform utama. Flutter hanya aplikasi Android pendamping petugas lapangan bila wawancara membuktikan kebutuhan offline yang kuat. Tidak ada native Windows dan tidak ada Rust pada lingkup ini.
- SCADA: adapter atau impor read-only. Sistem tidak mengendalikan pompa atau peralatan proses.

## 6. Prioritas dan fase
Fase 0 fondasi dan keamanan. Fase 1 data induk pelanggan dan dashboard kerangka awal. Fase 2 L2T2 dan L2T3 (+ metrik dashboard). Fase 3 limbah pihak ketiga dan kwitansi (+ metrik dashboard). Fase 4A survei pelanggan baru. Fase 4B keluhan pelanggan (+ metrik dashboard). Fase 5A aset dan SCADA (+ metrik dashboard). Fase 5B peta pipa dan manhole. Fase 6 laporan, impor, migrasi, UAT, pelatihan, dan serah terima. Rincian kode FR ada pada `doc/TASKS.md`.

## 7. Ukuran berhasil
- Seluruh FR prioritas Wajib lulus UAT.
- Data lama yang disepakati termigrasi dan terverifikasi jumlah serta total pentingnya.
- Kwitansi dan laporan tercetak sesuai format resmi setelah format diterima.
- Data SCADA masuk tanpa penyalinan manual ke laporan, melalui cara yang disepakati pengelola SCADA.
- Peta terhubung atau tertaut ke WebGIS PTM sesuai izin pengelolanya.
- Pencadangan berjalan dan pemulihan teruji.
- Panduan pengguna dan dokumentasi serah terima tersedia.

## 8. Hal yang belum diputuskan
Tarif dan pajak, periode penyedotan berkala, batas waktu keluhan, format kwitansi dan laporan, kolom final formulir survei, parameter SCADA, cara integrasi SIMAS dan WebGIS PTM dan mWater, jumlah pengguna, tempat pemasangan, dan penanggung jawab pemeliharaan. Daftar lengkap dan pemetaan revisinya ada pada VALIDASI-WAWANCARA.md.
