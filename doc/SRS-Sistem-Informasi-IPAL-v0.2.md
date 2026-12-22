# SPESIFIKASI KEBUTUHAN PERANGKAT LUNAK (SRS)
## Sistem Informasi IPAL — Perumda Tirta Musi Palembang

**Bagian Instalasi Pengolahan Air Limbah (IPAL)**  
*Pengelolaan Aset dan SCADA, Jaringan Pipa dan Manhole, Layanan Lumpur Tinja, Limbah Pihak Ketiga, Survei Pelanggan Baru, serta Keluhan Pelanggan*

- **Versi:** 0.2 (disinkronkan dengan revisi teknis 33 tabel & 92 endpoint)
- **Status:** Draf lengkap untuk validasi wawancara, stack terkunci, siap dieksekusi agent AI
- **Tanggal:** Palembang, 22 Desember 2026
- **Penyusun:** Kelompok Magang
- **Nama anggota kelompok:** (diisi setelah dikonfirmasi)
- **Pembimbing magang:** (diisi setelah dikonfirmasi)
- **Pembimbing lapangan:** (diisi setelah dikonfirmasi)

---

## Riwayat Revisi dan Status Dokumen

Dokumen ini adalah revisi SRS v0.1 tanggal 21 Desember 2026. Versi 0.2 mengunci keputusan stack dan platform, melengkapi arsitektur teknis, rancangan basis data SQL Server, kontrak API, backlog eksekusi agent AI, dan rencana pengujian. Isi kebutuhan tetap dibedakan antara fakta dokumen dan asumsi rancangan. Wawancara narasumber IPAL direncanakan minggu depan dan jadwal pastinya belum ditetapkan pada 22 Desember 2026, sehingga tarif, nama pejabat, jumlah pengguna, periode layanan, batas waktu keluhan, format resmi, dan parameter SCADA belum diisi dan wajib divalidasi sebelum kebutuhan dinyatakan final.

| Versi | Tanggal | Penulis | Keterangan perubahan |
|---|---|---|---|
| 0.1 | 21 Desember 2026 | Kelompok Magang | Draf awal berbasis dokumen sumber dan asumsi rancangan. Seluruh lingkup diasumsikan selesai dalam masa magang 1 bulan. Menunggu validasi wawancara narasumber Bagian IPAL. |
| 0.2 | 22 Desember 2026 | Kelompok Magang | Stack dikunci pada TypeScript, Next.js PWA dan backend API, Microsoft SQL Server, dan Prisma ORM. Ditambah arsitektur, kamus data rinci 32 tabel, kontrak API, backlog fase, test case, dan paket file eksekusi agent AI. Asumsi tetap menunggu validasi wawancara. |
| 0.2 (MD sync) | 22 Desember 2026 | Kelompok Magang | Versi Markdown (sumber kebenaran utama; `.docx`/`.pdf` digenerate ulang pada tonggak rilis) disinkronkan dengan perbaikan teknis: 33 tabel (`user_sessions`, `NEWSEQUENTIALID()`, pengetatan panjang `nvarchar`, penghapusan indeks redundan SCADA), 92 endpoint API + kontrak `openapi.yaml` rinci (cookie `ipal_session`, respons bertipe), `pdfkit` untuk PDF laporan backend, arsitektur backup/restore berbasis job infrastruktur, dan strategi sinkronisasi offline PWA. |

### Konvensi penandaan sumber kebutuhan

- [FAKTA DOKUMEN] berarti pernyataan berasal dari dokumen enam area sistem Bagian Air Limbah yang diterima kelompok pada diskusi hari pertama magang, 21 Desember 2026.
- [ASUMSI RANCANGAN] berarti usulan rancangan kelompok yang belum dikonfirmasi narasumber dan dikumpulkan pada Lampiran A.
- Keputusan stack pada Bab 3 adalah keputusan kerja kelompok pada 22 Desember 2026, bukan fakta dokumen perusahaan. Pengecualian hanya bila perusahaan mewajibkan stack pemeliharaan tertentu.
- Dokumen ini tidak mencantumkan tarif, pajak, nama pejabat, jumlah pengguna, periode penyedotan, batas waktu keluhan, dan parameter teknis SCADA sebagai fakta karena data tersebut belum tersedia.

## Daftar Isi

1 Pendahuluan

2 Gambaran Umum Sistem

3 Arsitektur dan Keputusan Teknologi

4 Aktor dan Hak Akses

5 Kebutuhan Fungsional

6 Kebutuhan Data dan Kamus Data

7 Kebutuhan Antarmuka dan Integrasi

8 Kebutuhan Nonfungsional

9 Aturan Bisnis

10 Alur Proses Utama

11 Kebutuhan Laporan dan Kwitansi

12 Migrasi Data

13 Pengujian dan Penerimaan Pengguna (UAT)

14 Jadwal, Pelatihan, dan Serah Terima

15 Risiko dan Mitigasi

Lampiran A Daftar Hal yang Harus Divalidasi lewat Wawancara

Lampiran B Daftar Dokumen dan Data yang Diminta

Lampiran C Pemetaan Referensi Dokumen Sumber

Lampiran D Lembar Persetujuan

## 1 Pendahuluan

### 1.1 Tujuan dokumen

Dokumen SRS ini menetapkan kebutuhan Sistem Informasi IPAL Perumda Tirta Musi sebagai acuan bersama antara kelompok magang dan Bagian IPAL dalam merancang, membangun, menguji, dan menerima sistem. Dokumen ini juga menjadi acuan eksekusi agent AI per fase, bersama PRD, AGENTS, DATABASE, DESIGN, API, TASKS, dan TEST-PLAN-UAT pada paket lengkap.

### 1.2 Tujuan sistem

Sistem Informasi IPAL bertujuan menyatukan pengelolaan enam area layanan Bagian Air Limbah yang saat ini tersebar pada beberapa aplikasi dan berkas Excel ke dalam satu PWA internal dengan basis data SQL Server terpusat. Dengan penyatuan tersebut, data pelanggan tidak lagi hanya tersimpan pada komputer pribadi, hak akses pengguna dapat dikendalikan, laporan dapat dihasilkan tanpa rekap manual, dan data SCADA tidak lagi dipindahkan secara manual ke laporan. [FAKTA DOKUMEN untuk kondisi saat ini; ASUMSI RANCANGAN untuk bentuk solusi]

### 1.3 Ruang lingkup

Lingkup sistem mencakup enam area layanan berikut. [FAKTA DOKUMEN]

- Manajemen aset dan SCADA. Program SIMAS untuk aset. SCADA IPAL dan stasiun pompa sudah berjalan. Data SCADA masih dipindahkan manual ke laporan.
- Jaringan pipa dan manhole. WebGIS PTM memuat gambar jaringan pipa dan manhole. Data manhole masih dalam proses pembaruan.
- Layanan lumpur tinja L2T2 dan L2T3. Aplikasi Excel dengan basis data Excel. Data pelanggan tersimpan pada komputer pribadi dan terdapat isu keamanan data.
- Limbah swasta dan pihak ketiga. Formulir Excel untuk pencatatan pembuangan, kwitansi, dan laporan per bulan. Pencatatan dan rekap laporan dilakukan manual pada berkas terpisah.
- Survei pelanggan baru. Formulir Excel dan aplikasi mobile mWater untuk survei tangki septik. Data survei tersebar pada dua tempat dan belum terhubung ke data pelanggan.
- Keluhan pelanggan dan customer service. Formulir Excel. Pencatatan keluhan dan tindak lanjutnya belum terpusat.

Di atas enam area tersebut, sistem menyediakan dashboard operasional, data induk pelanggan, laporan dan ekspor, pengelolaan pengguna dan hak akses, audit log, pemberitahuan, impor data lama, serta pencadangan data. [ASUMSI RANCANGAN]

### 1.4 Di luar ruang lingkup

- Penggantian perangkat keras SCADA, sensor, dan jaringan pipa fisik.
- Penggantian Program SIMAS dan WebGIS PTM sebagai sistem sumber. Sistem ini berintegrasi dengan keduanya, bukan menggantikannya.
- Layanan publik yang dapat diakses masyarakat tanpa akun. Sistem ini adalah aplikasi internal petugas.
- Proses pembayaran daring oleh pelanggan dan integrasi kanal pembayaran pihak ketiga.
- Native Windows, Rust, dan pengendalian pompa atau peralatan proses melalui aplikasi ini.
- Pengadaan lisensi, server, dan jaringan perusahaan di luar kebutuhan pemasangan yang disepakati.

### 1.5 Definisi, singkatan, dan istilah

| Istilah | Pengertian |
|---|---|
| IPAL | Instalasi Pengolahan Air Limbah, unit pengolahan air limbah Perumda Tirta Musi. |
| SRS | Software Requirements Specification, spesifikasi kebutuhan perangkat lunak. |
| PWA | Progressive Web App, aplikasi web yang dapat dipasang pada Windows dan telepon genggam dan membuka layar penuh. |
| SIMAS | Program yang saat ini dipakai untuk manajemen aset. Kepanjangan resmi dan pemilik sistem divalidasi pada wawancara. |
| SCADA | Supervisory Control and Data Acquisition, sistem pemantauan dan pengendalian peralatan IPAL dan stasiun pompa. Pada sistem ini data SCADA dibaca saja. |
| WebGIS PTM | Aplikasi peta berbasis web milik Perumda Tirta Musi yang memuat jaringan pipa dan manhole air limbah. |
| Manhole (MH) | Lubang akses pada jaringan pipa air limbah untuk pemeriksaan dan pemeliharaan. |
| L2T2 dan L2T3 | Istilah layanan lumpur tinja dan penjadwalannya pada dokumen sumber. Kepanjangan, perbedaan, dan syaratnya divalidasi pada wawancara. |
| mWater | Aplikasi mobile yang saat ini dipakai untuk survei tangki septik calon pelanggan. |
| Kwitansi | Bukti penerimaan pembayaran pembuangan limbah pihak ketiga yang diterbitkan petugas. |
| RBAC | Role based access control, hak akses berdasarkan peran pengguna dan diperiksa di server. |
| UAT | User Acceptance Test, pengujian penerimaan oleh pengguna sebelum sistem dinyatakan diterima. |
| Audit log | Catatan riwayat aktivitas pengguna, termasuk penambahan, perubahan, pembatalan, dan ekspor data. |
| FR, NFR, BR | Kode kebutuhan fungsional, kebutuhan nonfungsional, dan aturan bisnis pada dokumen ini. |

### 1.6 Referensi dokumen sumber dan pemetaan penempatannya

Referensi yang dipakai hanya dokumen sumber internal berikut. Pemetaan penempatan lengkap ada pada Lampiran C.

- Dokumen sumber 1: lampiran sistem informasi Bagian Air Limbah Perumda Tirta Musi yang diterima pada diskusi hari pertama magang, 21 Desember 2026. Dipakai pada Bab 1.3, Bab 2.2, dan pengantar modul Bab 5 sebagai [FAKTA DOKUMEN].
- Dokumen sumber 2: rencana sistem IPAL dan keputusan stack kelompok pada 21 sampai 22 Desember 2026. Dipakai pada Bab 2, Bab 3, dan Bab 14 sebagai [ASUMSI RANCANGAN] dan keputusan kerja.
- Dokumen lain seperti formulir Excel aktif, format kwitansi resmi, format laporan, serta keluaran SIMAS, SCADA, WebGIS PTM, dan mWater belum diterima dan diminta melalui Lampiran B.

### 1.7 Prioritas kebutuhan

Setiap kebutuhan fungsional diberi prioritas Wajib, Penting, atau Pelengkap. Wajib berarti harus tersedia agar sistem dinyatakan selesai. Penting berarti sangat dibutuhkan operasional dan hanya boleh ditunda dengan persetujuan tertulis pembimbing. Pelengkap berarti menambah kenyamanan dan boleh dijadwalkan setelah masa magang. Karena kelompok diasumsikan menyelesaikan seluruh lingkup dengan sempurna dalam 1 bulan, seluruh kebutuhan Wajib dan Penting masuk jadwal Bab 14. [ASUMSI RANCANGAN]

## 2 Gambaran Umum Sistem

### 2.1 Perspektif produk

Sistem Informasi IPAL adalah PWA internal yang diakses petugas melalui peramban pada komputer kantor dan telepon genggam petugas lapangan. Sistem memakai satu basis data Microsoft SQL Server terpusat, backend API Next.js, akun per pengguna, hak akses berbasis peran, audit log, dan pencadangan berkala. Tampilan responsif agar formulir lapangan, seperti survei dan bukti penyedotan, nyaman diisi dari telepon genggam. [ASUMSI RANCANGAN]

Sistem bertukar data dengan SIMAS untuk aset, SCADA untuk data operasional IPAL dan stasiun pompa, WebGIS PTM untuk peta jaringan pipa dan manhole, mWater untuk data survei lama, serta berkas Excel untuk impor data lama dan ekspor laporan. Cara teknis pertukaran data menunggu konfirmasi pengelola masing-masing sistem sumber. [FAKTA DOKUMEN untuk keberadaan sistem sumber; ASUMSI RANCANGAN untuk cara integrasi]

### 2.2 Kondisi saat ini

| No | Area layanan | Sistem saat ini | Masalah yang tercatat |
|---|---|---|---|
| 1 | Manajemen aset dan SCADA | Program SIMAS untuk aset. SCADA IPAL dan stasiun pompa sudah berjalan. | Data SCADA masih dipindahkan manual ke laporan. |
| 2 | Jaringan pipa dan manhole | WebGIS PTM memuat gambar jaringan pipa dan manhole. | Data manhole masih dalam proses pembaruan. |
| 3 | Layanan lumpur tinja L2T2 dan L2T3 | Aplikasi Excel dengan basis data Excel. | Data pelanggan tersimpan pada komputer pribadi dan terdapat isu keamanan data. |
| 4 | Limbah swasta dan pihak ketiga | Formulir Excel untuk pencatatan pembuangan, kwitansi, dan laporan per bulan. | Pencatatan dan rekap laporan dilakukan manual pada berkas terpisah. |
| 5 | Survei pelanggan baru | Formulir Excel dan aplikasi mobile mWater untuk survei tangki septik. | Data survei tersebar pada dua tempat dan belum terhubung ke data pelanggan. |
| 6 | Keluhan pelanggan dan customer service | Formulir Excel. | Pencatatan keluhan dan tindak lanjutnya belum terpusat. |

Seluruh isi tabel di atas adalah [FAKTA DOKUMEN]. Masalah turunan yang disimpulkan kelompok adalah data tersebar, laporan direkap manual, hak akses belum terpusat, dan riwayat perubahan data tidak tercatat. [ASUMSI RANCANGAN]

### 2.3 Fungsi utama sistem

- Dashboard operasional untuk jadwal dan status penyedotan, keluhan terbuka, pembuangan pihak ketiga, dan ringkasan SCADA. [ASUMSI RANCANGAN]
- Data induk pelanggan dan calon pelanggan yang dipakai bersama seluruh modul, dengan data pribadi hanya bagi peran berhak. [ASUMSI RANCANGAN]
- Layanan lumpur tinja dari pengajuan sampai penyedotan selesai, termasuk penjadwalan dan pengingat berkala. [ASUMSI RANCANGAN]
- Pembuangan limbah pihak ketiga sampai kwitansi dan laporan per bulan. [FAKTA DOKUMEN untuk kebutuhan kwitansi dan laporan]
- Survei pelanggan baru ramah telepon genggam, termasuk impor mWater lama. [ASUMSI RANCANGAN]
- Tiket keluhan pelanggan dari pencatatan sampai penyelesaian. [ASUMSI RANCANGAN]
- Pemantauan aset dan laporan operasional otomatis dari SIMAS dan SCADA. [ASUMSI RANCANGAN]
- Peta jaringan pipa dan manhole terhubung WebGIS PTM, termasuk pembaruan manhole. [ASUMSI RANCANGAN]
- Laporan dan ekspor Excel serta PDF, pengguna dan RBAC, audit log, dan pencadangan. [ASUMSI RANCANGAN]

### 2.4 Karakteristik pengguna

Pengguna adalah petugas internal Bagian IPAL dan pihak terkait di Perumda Tirta Musi. Sebagian bekerja di kantor dengan komputer, sedangkan surveyor dan petugas layanan lumpur tinja bekerja di lapangan dengan telepon genggam. Tingkat kemahiran teknologi pengguna divalidasi pada wawancara, sehingga antarmuka berbahasa Indonesia, istilah mengikuti istilah kerja petugas, dan pelatihan diberikan sebelum serah terima. [ASUMSI RANCANGAN]

### 2.5 Asumsi dan ketergantungan

- Kelompok menyelesaikan seluruh lingkup dengan sempurna dalam masa magang 1 bulan mulai 21 Desember 2026. [ASUMSI RANCANGAN sesuai arahan kelompok]
- Wawancara narasumber dilaksanakan minggu depan. Jadwal pasti, contoh formulir Excel aktif, format kwitansi dan laporan resmi, serta akses baca atau ekspor SIMAS, SCADA, WebGIS PTM, dan mWater diperoleh dari narasumber. [ASUMSI RANCANGAN]
- Perusahaan menetapkan daftar pengguna, peran, dan hak akses data pelanggan sebelum modul selesai. [ASUMSI RANCANGAN]
- Perusahaan menyediakan lingkungan pemasangan yang disetujui, termasuk server aplikasi, SQL Server, penyimpanan berkas, HTTPS, dan penanggung jawab pemeliharaan setelah magang. [ASUMSI RANCANGAN]
- Petugas pendamping tiap area tersedia untuk wawancara dan UAT. [ASUMSI RANCANGAN]
- Migrasi data pelanggan hanya dilakukan pada lingkungan yang disetujui pembimbing. [ASUMSI RANCANGAN]

### 2.6 Batasan rancangan

- Sistem hanya dapat diakses pengguna internal berakun. Tidak ada pendaftaran mandiri publik. [ASUMSI RANCANGAN]
- Integrasi menyesuaikan kemampuan sistem sumber. Bila API tidak tersedia, pertukaran melalui impor dan ekspor berkas terjadwal atau manual yang terdokumentasi. [ASUMSI RANCANGAN]
- Sistem tidak mengubah data sistem sumber kecuali disepakati tertulis, terutama aset SIMAS dan jaringan WebGIS PTM. [ASUMSI RANCANGAN]
- Data SCADA bersifat read-only. Sistem tidak mengendalikan pompa, katup, atau peralatan proses.

## 3 Arsitektur dan Keputusan Teknologi

Keputusan berikut dikunci kelompok pada 22 Desember 2026 untuk kasus IPAL ini, dengan batasan PWA, SQL Server, waktu satu bulan, dan eksekusi agent AI.

| Lapisan | Keputusan | Alasan ringkas |
|---|---|---|
| Platform utama | PWA responsif untuk komputer kantor, Windows, dan telepon genggam | Satu aplikasi, tanpa instalasi dan pembaruan di tiap PC, cocok untuk formulir, tabel, laporan, dan peta. |
| Bahasa dan framework | TypeScript dan Next.js untuk PWA serta backend API | Satu bahasa, ekosistem komponen dan pustaka bisnis matang, produktif untuk agent AI. |
| Tampilan | Tailwind CSS dan shadcn/ui | Komponen tabel, formulir, dialog, dan dashboard konsisten dan cepat dibangun. |
| Basis data | Microsoft SQL Server | Mengikuti kebiasaan sistem Tirta Musi dan memudahkan pemeliharaan perusahaan. |
| Akses data | Prisma ORM, query SQL khusus untuk spasial | Prisma menangani tabel relasional dan migrasi. Kolom geography diakses query khusus dengan GeoJSON atau WKT. |
| Peta | MapLibre GL JS | Menampilkan pipa, manhole, pelanggan, dan keluhan sebagai lapisan sesuai hak akses. |
| Excel dan laporan | ExcelJS, `pdfkit` untuk PDF laporan backend, dan templat cetak HTML `@media print` untuk kwitansi | Impor/ekspor Excel dan PDF laporan dibuat di backend tanpa Puppeteer; kwitansi dicetak via `@media print` mengikuti format resmi setelah diterima. |
| Berkas | Penyimpanan berkas server perusahaan, metadata di SQL Server | Foto survei dan bukti tidak tersebar di perangkat pribadi. |
| Mobile pendamping | Flutter hanya bila native Android terbukti perlu | Untuk offline lama, banyak foto, GPS, dan kamera intensif. Memakai API yang sama dan SQLite lokal. |
| Tidak dipakai | Rust dan native Windows | Menambah bahasa dan pemeliharaan tanpa manfaat terasa untuk lingkup ini. |
| Keamanan | HTTPS wajib, RBAC server, audit log, pencadangan terjadwal | Melindungi data pelanggan dan riwayat operasional. |
| SCADA | Adapter atau impor read-only | Data masuk laporan tanpa penyalinan manual, tanpa risiko pengendalian peralatan. |

### 3.1 Arsitektur logis

Petugas kantor dan lapangan membuka PWA melalui HTTPS. PWA memanggil backend API Next.js. API memeriksa sesi dan peran, menjalankan aturan bisnis, mencatat audit log, lalu membaca dan menulis SQL Server melalui Prisma atau query SQL khusus spasial. Berkas foto dan dokumen disimpan pada penyimpanan berkas server perusahaan. Impor Excel, mWater, SIMAS, SCADA, dan WebGIS PTM masuk melalui modul impor dengan pratinjau dan laporan kesalahan baris. Aplikasi Android pendamping Flutter, bila dibuat, memakai API yang sama dan tidak terhubung langsung ke SQL Server.

| Komponen | Tanggung jawab | Batasan |
|---|---|---|
| PWA Next.js | Tampilan, formulir, dashboard, peta, laporan, draf dan antrean kirim sederhana | Tidak menyimpan rahasia server dan tidak mengakses SQL Server langsung. |
| Backend API Next.js | Autentikasi, RBAC, aturan bisnis, audit log, impor, ekspor, laporan | Semua hak akses diperiksa di server. |
| SQL Server | Data operasional, konfigurasi, audit log, metadata berkas | Dipakai melalui Prisma dan query SQL khusus spasial. |
| Penyimpanan berkas | Foto bukti, foto survei, dokumen impor dan ekspor | Ikut dicadangkan dan aksesnya melalui API berhak. |
| Adapter atau impor SCADA | Membaca bacaan SCADA dan menandai kualitas data | Read-only, tidak mengendalikan peralatan. |
| Flutter pendamping | Tugas lapangan offline bila terbukti perlu | Terbatas pada tugas lapangan, bukan seluruh modul admin. |

### 3.2 Lingkungan dan pemasangan

Lingkungan pengembangan dan uji memakai data contoh fiktif. Lingkungan produksi dipasang pada server perusahaan atau lingkungan lain yang disetujui tertulis, dengan HTTPS, akun basis data khusus aplikasi, pencadangan SQL Server dan berkas terjadwal, serta pemulihan yang diuji sebelum serah terima. Alamat, nama server, dan penanggung jawab pemeliharaan diisi setelah keputusan perusahaan pada Lampiran A. [ASUMSI RANCANGAN]

## 4 Aktor dan Hak Akses

Sistem mengenal tujuh peran berikut. Nama peran dan pembagian tugas adalah [ASUMSI RANCANGAN] yang divalidasi pada wawancara.

| Kode | Peran | Tanggung jawab utama |
|---|---|---|
| ADMIN | Admin Sistem | Mengelola akun, peran, hak akses, data referensi, konfigurasi, pencadangan, dan pemulihan. |
| OPERATOR | Operator IPAL | Memantau aset dan data SCADA, mencatat gangguan dan pemeliharaan, mencatat pembuangan pihak ketiga bila ditugaskan, dan menyusun laporan operasional. |
| PETUGAS_L2T | Petugas Layanan Lumpur Tinja | Melihat jadwal penyedotan, melaksanakan penyedotan, memperbarui status, dan mengunggah foto bukti. |
| SURVEYOR | Surveyor | Melakukan survei calon pelanggan dan tangki septik di lapangan melalui PWA atau aplikasi pendamping. |
| CS | Customer Service | Mencatat pengajuan layanan dan keluhan, memantau tindak lanjut, dan mengelola data pelanggan sesuai hak. |
| PENGAWAS | Pengawas | Memverifikasi pengajuan, menyetujui jadwal, mengonfirmasi hasil pekerjaan, memeriksa survei dan laporan. |
| PIMPINAN | Pimpinan atau Pembaca Laporan | Melihat dashboard dan laporan tanpa mengubah data operasional. |

Matriks hak akses ringkas berikut menjadi acuan awal. Ya berarti berhak penuh, Terbatas berarti hanya data tugasnya sendiri, Lihat berarti hanya melihat, Lihat ringkas berarti ringkasan tanpa data pribadi rinci, dan tanda hubung berarti tidak berhak. [ASUMSI RANCANGAN]

| Fungsi | Admin | Operator | Petugas | Surveyor | CS | Pengawas | Pimpinan |
|---|---|---|---|---|---|---|---|
| Dashboard operasional | Ya | Ya | Terbatas | Terbatas | Ya | Ya | Ya |
| Data induk pelanggan | Ya | Lihat | Terbatas | Terbatas | Ya | Ya | Lihat ringkas |
| Data pribadi pelanggan | Ya | - | Terbatas | Terbatas | Ya | Ya | - |
| Layanan lumpur tinja | Ya | Lihat | Terbatas | - | Ya | Ya | Lihat ringkas |
| Limbah pihak ketiga dan kwitansi | Ya | Ya | - | - | Lihat | Ya | Lihat ringkas |
| Survei pelanggan baru | Ya | Lihat | - | Terbatas | Lihat | Ya | Lihat ringkas |
| Keluhan pelanggan | Ya | Lihat | Terbatas | - | Ya | Ya | Lihat ringkas |
| Aset dan SCADA | Ya | Ya | - | - | - | Ya | Lihat ringkas |
| Peta pipa dan manhole | Ya | Ya | Lihat | Lihat | Lihat | Ya | Lihat |
| Laporan dan ekspor | Ya | Ya | - | - | Terbatas | Ya | Ya |
| Pengguna dan hak akses | Ya | - | - | - | - | - | - |
| Audit log dan pencadangan | Ya | - | - | - | - | Lihat | - |

Data pribadi pelanggan, seperti nomor identitas, nomor telepon, dan alamat rinci, hanya tampil bagi peran berhak dan setiap akses serta ekspornya tercatat pada audit log. Hak akses diperiksa di server, termasuk saat pengguna membuka alamat halaman atau endpoint langsung. [ASUMSI RANCANGAN]

## 5 Kebutuhan Fungsional

Bab ini memuat 64 kebutuhan fungsional berkode FR per modul, dilengkapi prioritas dan kriteria penerimaan yang dapat diuji. Seluruh kebutuhan adalah [ASUMSI RANCANGAN] yang diturunkan dari enam area layanan dokumen sumber, kecuali dinyatakan lain pada pengantar modul.

### 5.1 Modul Umum

Kebutuhan dasar masuk sistem, hak akses tampilan, pencarian, validasi, pembatalan beralasan, dan pemberitahuan.

| Kode | Kebutuhan | Prioritas | Kriteria penerimaan |
|---|---|---|---|
| FR-UMUM-01 | Pengguna masuk dengan nama pengguna dan kata sandi perorangan, dan keluar dari sistem. | Wajib | Akun tidak terdaftar dan kata sandi salah ditolak; pengguna yang sudah keluar tidak dapat membuka halaman internal. |
| FR-UMUM-02 | Menu dan tombol tampil sesuai peran pengguna yang sedang masuk. | Wajib | Pengguna tidak melihat dan tidak dapat membuka fungsi di luar hak akses perannya, termasuk melalui alamat halaman langsung. |
| FR-UMUM-03 | Setiap daftar data menyediakan pencarian kata kunci, penyaringan, pengurutan, dan pembagian halaman. | Wajib | Petugas dapat menemukan data berdasarkan kata kunci dan saringan status serta periode tanpa memuat seluruh data sekaligus. |
| FR-UMUM-04 | Formulir memvalidasi isian wajib, format tanggal, format angka, dan pilihan dari data referensi. | Wajib | Data tidak lengkap atau berformat salah ditolak dengan pesan kesalahan berbahasa Indonesia yang menyebut kolom bermasalah. |
| FR-UMUM-05 | Penghapusan data operasional dilakukan dengan penonaktifan atau pembatalan beralasan, bukan penghapusan permanen. | Penting | Data yang dibatalkan tetap dapat ditelusuri beserta alasan dan pelakunya pada audit log. |
| FR-UMUM-06 | Sistem menampilkan pemberitahuan di dalam aplikasi untuk tugas baru, perubahan status, dan jadwal yang mendekati tenggat. | Penting | Pengguna terkait menerima pemberitahuan dan dapat membukanya menuju data yang bersangkutan. |

### 5.2 Modul Dashboard

Ringkasan operasional yang angkanya berasal dari data modul, bukan angka contoh tetap.

| Kode | Kebutuhan | Prioritas | Kriteria penerimaan |
|---|---|---|---|
| FR-DASH-01 | Dashboard menampilkan jumlah penyedotan selesai dan belum selesai pada periode terpilih. | Wajib | Angka dashboard sama dengan jumlah data layanan lumpur tinja pada periode dan status yang sama. |
| FR-DASH-02 | Dashboard menampilkan jadwal penyedotan hari ini dan jadwal terdekat berikutnya. | Wajib | Jadwal yang tampil sama dengan data penjadwalan dan dapat dibuka menuju rincian tugas. |
| FR-DASH-03 | Dashboard menampilkan jumlah keluhan terbuka menurut kategori dan prioritas. | Wajib | Angka keluhan sama dengan data tiket yang berstatus belum selesai. |
| FR-DASH-04 | Dashboard menampilkan jumlah dan volume pembuangan limbah pihak ketiga serta penerimaan kwitansi pada periode terpilih. | Penting | Angka sama dengan rekap modul limbah pihak ketiga pada periode yang sama. |
| FR-DASH-05 | Dashboard menampilkan ringkasan data SCADA terakhir dan status gangguan aset yang masih terbuka. | Penting | Nilai ringkasan sama dengan data SCADA terakhir yang masuk dan waktu datanya tampil jelas. |
| FR-DASH-06 | Dashboard menyediakan grafik tren per periode untuk layanan, keluhan, dan pembuangan pihak ketiga. | Pelengkap | Grafik berubah mengikuti saringan periode dan datanya dapat ditelusuri ke daftar rincian. |

### 5.3 Modul Data Induk Pelanggan

Satu sumber data pelanggan bagi seluruh modul, menggantikan data pelanggan pada komputer pribadi. [FAKTA DOKUMEN untuk kondisi saat ini; ASUMSI RANCANGAN untuk solusi]

| Kode | Kebutuhan | Prioritas | Kriteria penerimaan |
|---|---|---|---|
| FR-PLG-01 | Petugas berhak dapat menambah, mengubah, dan menonaktifkan data pelanggan dan calon pelanggan. | Wajib | Perubahan tersimpan, tampil pada pencarian, dan tercatat pada audit log. |
| FR-PLG-02 | Data pelanggan memuat identitas, alamat, koordinat lokasi, status berlangganan, dan jenis layanan. | Wajib | Kolom wajib tidak dapat dikosongkan dan koordinat dapat ditampilkan pada peta. |
| FR-PLG-03 | Sistem memeriksa kemiripan data untuk mencegah pelanggan ganda berdasarkan identitas, nomor telepon, dan alamat. | Penting | Saat data mirip ditemukan, sistem menampilkan peringatan dan daftar data yang mirip sebelum penyimpanan dilanjutkan. |
| FR-PLG-04 | Nomor identitas dan nomor telepon hanya tampil bagi peran berhak dan disamarkan bagi peran lain. | Wajib | Pengguna tanpa hak hanya melihat data tersamar pada daftar, rincian, dan hasil ekspor. |
| FR-PLG-05 | Halaman rincian pelanggan menampilkan riwayat survei, layanan lumpur tinja, dan keluhan pelanggan tersebut. | Penting | Riwayat yang tampil sama dengan data pada modul survei, layanan, dan keluhan. |
| FR-PLG-06 | Calon pelanggan hasil survei dapat diubah statusnya menjadi pelanggan tanpa mengisi ulang data. | Penting | Data calon pelanggan berpindah status dan riwayat surveinya tetap terhubung. |

### 5.4 Modul Layanan Lumpur Tinja L2T2/L2T3

Menggantikan aplikasi dan basis data Excel layanan lumpur tinja dan penjadwalan. [FAKTA DOKUMEN]

| Kode | Kebutuhan | Prioritas | Kriteria penerimaan |
|---|---|---|---|
| FR-L2T-01 | Customer service mencatat pengajuan penyedotan yang terhubung ke data induk pelanggan. | Wajib | Pengajuan tersimpan dengan nomor pengajuan dan status awal yang jelas. |
| FR-L2T-02 | Pengawas memverifikasi pengajuan dan dapat menyetujui, menolak, atau meminta survei terlebih dahulu. | Wajib | Keputusan verifikasi beserta catatan tersimpan dan status pengajuan berubah mengikuti keputusan. |
| FR-L2T-03 | Pengawas menjadwalkan penyedotan dengan menetapkan tanggal, armada, dan petugas pelaksana. | Wajib | Sistem menolak jadwal yang bentrok untuk armada atau petugas yang sama pada waktu yang sama. |
| FR-L2T-04 | Petugas lapangan melihat daftar tugasnya, memperbarui status pekerjaan, dan mengunggah foto bukti penyedotan. | Wajib | Status dan foto bukti tersimpan dan tampil pada rincian layanan serta riwayat pelanggan. |
| FR-L2T-05 | Pengawas mengonfirmasi hasil penyedotan sebelum layanan dinyatakan selesai. | Penting | Layanan hanya berstatus selesai setelah konfirmasi pengawas, dan penolakan konfirmasi mengembalikan status beserta alasannya. |
| FR-L2T-06 | Sistem menghitung jadwal penyedotan berkala berikutnya dan mengingatkan petugas sebelum tenggat. | Penting | Pelanggan yang mendekati jadwal berkala tampil pada daftar pengingat sesuai aturan periode yang ditetapkan narasumber. |
| FR-L2T-07 | Sistem membedakan layanan L2T2 dan L2T3 sesuai pengertian resmi yang dikonfirmasi narasumber. | Wajib | Setiap pengajuan tercatat jenis layanannya dan laporan dapat dipisahkan menurut jenis tersebut. |
| FR-L2T-08 | Petugas dapat mencatat pembatalan atau penjadwalan ulang beserta alasannya. | Penting | Riwayat perubahan jadwal dan alasan pembatalan dapat ditelusuri pada rincian layanan. |

### 5.5 Modul Limbah Pihak Ketiga

Menggantikan formulir Excel pencatatan pembuangan, kwitansi, dan laporan per bulan. [FAKTA DOKUMEN]

| Kode | Kebutuhan | Prioritas | Kriteria penerimaan |
|---|---|---|---|
| FR-LPK-01 | Operator mencatat pembuangan limbah yang memuat perusahaan, kendaraan, asal limbah, jenis limbah, dan kapasitas atau volume. | Wajib | Catatan pembuangan tersimpan dengan nomor transaksi dan waktu pencatatan. |
| FR-LPK-02 | Sistem menghitung jumlah bayar dari tarif dasar dan pajak yang berlaku menurut ketentuan perusahaan. | Wajib | Hasil hitung sama dengan perhitungan manual memakai tarif resmi yang ditetapkan narasumber; tarif tidak diubah petugas pencatat. |
| FR-LPK-03 | Sistem menerbitkan dan mencetak kwitansi bernomor urut untuk setiap pembuangan yang dibayar. | Wajib | Nomor kwitansi tidak ganda, isi kwitansi sama dengan data transaksi, dan cetak ulang ditandai sebagai salinan. |
| FR-LPK-04 | Pembatalan transaksi dan kwitansi wajib disertai alasan dan persetujuan pengawas. | Penting | Transaksi batal tidak masuk rekap penerimaan dan riwayat pembatalannya tercatat pada audit log. |
| FR-LPK-05 | Sistem menyediakan rekap penerimaan harian dan laporan per bulan menurut perusahaan dan jenis limbah. | Wajib | Total rekap sama dengan jumlah transaksi sah pada periode yang sama. |
| FR-LPK-06 | Data perusahaan pihak ketiga dan kendaraannya dikelola sebagai data referensi. | Penting | Perusahaan dan kendaraan yang sudah terdaftar dapat dipilih tanpa mengetik ulang. |

### 5.6 Modul Survei Pelanggan Baru

Menggantikan formulir Excel survei dan menampung data mWater survei tangki septik. [FAKTA DOKUMEN]

| Kode | Kebutuhan | Prioritas | Kriteria penerimaan |
|---|---|---|---|
| FR-SRV-01 | Surveyor mengisi formulir survei calon pelanggan dari telepon genggam, termasuk data rumah dan tangki septik. | Wajib | Formulir dapat diisi dan disimpan dari peramban telepon genggam tanpa tampilan terpotong. |
| FR-SRV-02 | Formulir survei mencatat koordinat lokasi dan foto kondisi tangki septik serta lingkungan rumah. | Wajib | Koordinat dan foto tersimpan dan tampil pada rincian hasil survei. |
| FR-SRV-03 | Hasil survei mencatat kesediaan berlangganan dan status tindak lanjut calon pelanggan. | Wajib | Calon pelanggan yang bersedia dapat dilanjutkan menjadi pelanggan melalui FR-PLG-06. |
| FR-SRV-04 | Pengawas memeriksa hasil survei dan menetapkan tindak lanjut, termasuk penugasan survei ulang. | Penting | Keputusan pemeriksaan dan penugasan survei ulang tercatat beserta pelakunya. |
| FR-SRV-05 | Data survei lama dari mWater dapat diimpor dan dipetakan ke formulir survei sistem. | Penting | Data hasil impor tampil pada daftar survei dan jumlahnya sama dengan jumlah data sumber yang sah. |
| FR-SRV-06 | Surveyor dapat menyimpan draf survei dan melanjutkannya sebelum dikirim. | Pelengkap | Draf yang belum dikirim tidak tampil sebagai hasil survei final bagi pengawas. |

### 5.7 Modul Keluhan Pelanggan

Menggantikan formulir Excel penanganan keluhan dan customer service. [FAKTA DOKUMEN]

| Kode | Kebutuhan | Prioritas | Kriteria penerimaan |
|---|---|---|---|
| FR-KLH-01 | Customer service mencatat keluhan yang terhubung ke data pelanggan, termasuk kanal masuk, kategori, dan isi keluhan. | Wajib | Keluhan tersimpan dengan nomor tiket dan status awal terbuka. |
| FR-KLH-02 | Keluhan diberi prioritas dan ditugaskan kepada petugas atau unit penanggung jawab. | Wajib | Petugas yang ditugaskan menerima pemberitahuan dan melihat tiket pada daftar tugasnya. |
| FR-KLH-03 | Petugas memperbarui status penanganan, mencatat tindakan, dan mengunggah foto penyelesaian. | Wajib | Riwayat status dan tindakan tampil berurutan pada rincian tiket. |
| FR-KLH-04 | Keluhan hanya ditutup setelah penyelesaian dikonfirmasi customer service atau pengawas. | Penting | Tiket yang belum dikonfirmasi tidak dapat berstatus selesai, dan pembukaan kembali tiket tercatat alasannya. |
| FR-KLH-05 | Sistem menghitung waktu penyelesaian setiap tiket dan menandai tiket yang melewati batas waktu layanan. | Penting | Tiket melewati batas tampil pada dashboard dan laporan sesuai batas waktu yang ditetapkan narasumber. |
| FR-KLH-06 | Kategori keluhan dikelola sebagai data referensi yang dapat disesuaikan admin. | Pelengkap | Kategori baru langsung dapat dipilih pada pencatatan keluhan berikutnya. |

### 5.8 Modul Aset dan SCADA

Aset dikelola SIMAS dan SCADA sudah berjalan, tetapi data SCADA masih dipindahkan manual ke laporan. [FAKTA DOKUMEN] Parameter, satuan, dan batas wajar diperoleh dari operator.

| Kode | Kebutuhan | Prioritas | Kriteria penerimaan |
|---|---|---|---|
| FR-AST-01 | Sistem menampilkan data aset IPAL dan stasiun pompa yang terhubung atau tersinkron dengan SIMAS. | Wajib | Data aset yang tampil sama dengan data SIMAS terakhir yang diterima dan waktu sinkronisasinya tampil jelas. |
| FR-AST-02 | Operator mencatat riwayat gangguan dan pemeliharaan setiap aset. | Wajib | Riwayat gangguan dan pemeliharaan tampil berurutan pada rincian aset. |
| FR-AST-03 | Sistem menerima data SCADA melalui cara yang disepakati dengan pengelola SCADA, tanpa penyalinan manual ke laporan. | Wajib | Data SCADA yang diterima tersimpan beserta waktu datanya dan siap dipakai laporan operasional. |
| FR-AST-04 | Sistem menghasilkan laporan operasional harian dan bulanan dari data SCADA secara otomatis. | Wajib | Laporan yang dihasilkan sama dengan perhitungan dari data SCADA tersimpan dan tidak memerlukan penyalinan manual. |
| FR-AST-05 | Sistem menandai data SCADA yang hilang, terlambat, atau di luar batas wajar menurut ketentuan operator. | Penting | Data bermasalah tampil pada daftar peringatan dan tidak diam-diam masuk laporan sebagai data normal. |
| FR-AST-06 | Operator dapat mencatat catatan operasional harian yang melengkapi data SCADA pada laporan. | Penting | Catatan harian tampil pada laporan tanggal yang sama. |

### 5.9 Modul Peta Pipa dan Manhole

Jaringan sudah digambar pada WebGIS PTM dan data manhole masih diperbarui. [FAKTA DOKUMEN]

| Kode | Kebutuhan | Prioritas | Kriteria penerimaan |
|---|---|---|---|
| FR-PETA-01 | Sistem menampilkan atau menautkan peta jaringan pipa dan manhole dari WebGIS PTM. | Wajib | Petugas dapat membuka peta jaringan dari dalam sistem tanpa masuk ulang apabila cara integrasi memungkinkan. |
| FR-PETA-02 | Petugas dapat mencari pipa dan manhole berdasarkan kode, wilayah, dan status kondisi. | Penting | Hasil pencarian menampilkan data jaringan yang sesuai dan lokasinya pada peta. |
| FR-PETA-03 | Petugas berhak memperbarui data manhole, termasuk kondisi, foto, dan riwayat perbaikan. | Wajib | Pembaruan data manhole tersimpan beserta pelaku dan waktunya, dan status pembaruannya dapat dipantau. |
| FR-PETA-04 | Data pelanggan dan keluhan dapat ditampilkan sebagai lapisan informasi tambahan pada peta sesuai hak akses. | Pelengkap | Lapisan tambahan hanya tampil bagi peran berhak dan data pribadi tetap tersamar. |
| FR-PETA-05 | Sistem mencatat riwayat perubahan data jaringan yang dilakukan melalui sistem ini. | Penting | Setiap perubahan data manhole dapat ditelusuri pada audit log. |

### 5.10 Modul Laporan dan Ekspor

Laporan mengikuti format perusahaan setelah contoh resmi diterima.

| Kode | Kebutuhan | Prioritas | Kriteria penerimaan |
|---|---|---|---|
| FR-LAP-01 | Setiap modul menyediakan laporan harian, mingguan, dan bulanan dengan saringan periode dan status. | Wajib | Isi laporan sama dengan data modul pada saringan yang sama. |
| FR-LAP-02 | Laporan dapat diekspor ke berkas Excel dan PDF dengan kop dan format yang disepakati perusahaan. | Wajib | Berkas hasil ekspor terbuka dengan benar dan isinya sama dengan laporan pada layar. |
| FR-LAP-03 | Ekspor data mengikuti hak akses, sehingga data pribadi tersamar bagi peran tanpa hak. | Wajib | Berkas ekspor pengguna tanpa hak tidak memuat nomor identitas dan nomor telepon utuh. |
| FR-LAP-04 | Setiap laporan mencantumkan periode, waktu pencetakan, dan nama pengguna pencetak. | Penting | Ketiga keterangan tersebut tampil pada laporan layar, PDF, dan hasil cetak. |

### 5.11 Modul Pengguna dan Keamanan

Akun perorangan, data referensi, audit log, pencadangan, dan kata sandi.

| Kode | Kebutuhan | Prioritas | Kriteria penerimaan |
|---|---|---|---|
| FR-ADM-01 | Admin membuat, mengubah, menonaktifkan akun pengguna, dan menetapkan peran setiap akun. | Wajib | Akun nonaktif tidak dapat masuk dan perubahan peran langsung berlaku pada akses berikutnya. |
| FR-ADM-02 | Admin mengelola data referensi, seperti kategori keluhan, jenis limbah, armada, dan wilayah layanan. | Wajib | Data referensi baru langsung dapat dipilih pada formulir terkait. |
| FR-ADM-03 | Sistem mencatat audit log untuk masuk sistem, penambahan, perubahan, pembatalan data, dan ekspor data pribadi. | Wajib | Audit log menampilkan pelaku, waktu, data yang diubah, serta nilai sebelum dan sesudah perubahan. |
| FR-ADM-04 | Admin menjalankan pencadangan basis data dan berkas unggahan, serta memulihkannya pada lingkungan uji. | Wajib | Hasil pencadangan dapat dipulihkan dan data hasil pemulihan sama dengan data saat pencadangan. |
| FR-ADM-05 | Pengguna dapat mengganti kata sandinya sendiri dan admin dapat mengatur ulang kata sandi pengguna. | Wajib | Kata sandi lama tidak berlaku lagi setelah diganti atau diatur ulang. |

## 6 Kebutuhan Data dan Kamus Data

Seluruh modul memakai satu basis data SQL Server terpusat dengan 33 tabel. Data induk pelanggan menghubungkan survei, layanan lumpur tinja, dan keluhan. Perusahaan pihak ketiga menghubungkan pembuangan dan kwitansi. Kamus data berikut adalah [ASUMSI RANCANGAN] dan dirinci ulang setelah formulir serta berkas aktif diterima. Rincian kolom, relasi, indeks, dan DDL ada pada DATABASE.md, prisma/schema.prisma, dan database/schema.sql pada paket lengkap.

| Tabel | Isi utama | Keterangan |
|---|---|---|
| users | id, username, full_name, email, password_hash, role_code, is_active, failed_login_attempts, locked_until, last_login_at | Akun pengguna perorangan, peran, dan keamanan login |
| user_sessions | id, user_id, token_hash, expires_at, last_activity_at, revoked_at, ip_address, user_agent | Sesi aktif server untuk idle timeout dan pencabutan akses instan |
| service_areas | id, code, name, description, is_active, created_at, updated_at | Wilayah layanan referensi |
| vehicle_fleets | id, code, plate_number, vehicle_type, capacity_liter, status, is_active, created_at | Armada penyedotan referensi |
| waste_types | id, code, name, description, is_active, created_at, updated_at | Jenis limbah referensi |
| complaint_categories | id, code, name, default_priority, sla_hours, is_active, created_at, updated_at | Kategori keluhan referensi |
| tariff_configs | id, code, name, service_type, calculation_basis, base_amount, tax_percent, effective_from | Konfigurasi tarif dan pajak, nilai menunggu dokumen resmi |
| system_settings | id, setting_key, setting_value, description, updated_at, updated_by | Pengaturan sistem yang dapat diubah admin |
| customers | id, customer_code, full_name, identity_number, phone_number, address, service_area_id, latitude | Data induk pelanggan dan calon pelanggan |
| customer_surveys | id, survey_code, customer_id, surveyor_id, survey_date, status, house_condition, septic_tank_condition | Hasil survei calon pelanggan dan tangki septik |
| service_requests | id, request_code, customer_id, service_type, requested_at, channel, description, verification_status | Pengajuan layanan lumpur tinja |
| desludging_schedules | id, schedule_code, service_request_id, vehicle_fleet_id, scheduled_start, scheduled_end, status, started_at | Jadwal dan pelaksanaan penyedotan |
| schedule_officers | id, desludging_schedule_id, user_id, assignment_role, created_at | Petugas pelaksana pada jadwal penyedotan |
| third_party_companies | id, company_code, name, contact_person, phone_number, address, is_active, created_at | Perusahaan swasta dan pihak ketiga |
| company_vehicles | id, third_party_company_id, plate_number, vehicle_type, capacity_liter, is_active, created_at, updated_at | Kendaraan perusahaan pihak ketiga |
| waste_disposals | id, transaction_code, third_party_company_id, company_vehicle_id, waste_type_id, waste_origin, volume_liter, tariff_config_id | Transaksi pembuangan limbah pihak ketiga |
| receipts | id, receipt_number, waste_disposal_id, issued_by, issued_at, total_amount, status, cancel_reason | Kwitansi pembuangan limbah |
| complaints | id, ticket_code, customer_id, complaint_category_id, channel, priority, title, description | Tiket keluhan pelanggan |
| complaint_actions | id, complaint_id, actor_id, action_type, description, status_before, status_after, created_at | Riwayat tindakan keluhan |
| assets | id, asset_code, name, asset_type, location_name, status, source_system, source_reference | Data aset IPAL dan stasiun pompa dari SIMAS |
| asset_maintenance_logs | id, asset_id, log_type, occurred_at, description, action_taken, status, reported_by | Riwayat gangguan dan pemeliharaan aset |
| scada_points | id, point_code, asset_id, parameter_name, unit, min_normal_value, max_normal_value, source_reference | Titik ukur SCADA, parameter menunggu operator |
| scada_readings | id, scada_point_id, reading_at, value, quality_flag, source_system, received_at, raw_reference | Bacaan SCADA read-only dari adapter atau impor |
| operational_notes | id, note_date, asset_id, title, description, created_by, created_at, updated_at | Catatan operasional harian operator |
| pipe_segments | id, pipe_code, service_area_id, material, diameter_mm, length_meter, condition_status, geometry_geojson, geometry | Segmen jaringan pipa dari WebGIS PTM |
| manholes | id, manhole_code, service_area_id, pipe_segment_id, latitude, longitude, location, condition_status | Data manhole jaringan air limbah |
| manhole_updates | id, manhole_id, actor_id, condition_before, condition_after, description, created_at | Riwayat pembaruan dan perbaikan manhole |
| attachments | id, entity_type, entity_id, file_name, storage_path, mime_type, file_size_bytes, uploaded_by | Metadata berkas unggahan foto dan dokumen |
| notifications | id, user_id, title, message, entity_type, entity_id, is_read, created_at | Pemberitahuan di dalam aplikasi |
| audit_logs | id, actor_id, action, entity_type, entity_id, old_values, new_values, ip_address | Audit log tidak dapat diubah pengguna biasa |
| import_batches | id, source_system, entity_type, file_name, status, total_rows, success_rows, failed_rows | Batch impor Excel, mWater, SIMAS, SCADA, WebGIS |
| import_errors | id, import_batch_id, row_number, field_name, error_message, raw_data, created_at | Kesalahan baris impor |
| backup_logs | id, backup_type, status, storage_path, started_at, completed_at, notes, created_by | Catatan pencadangan dan pemulihan |

### 6.1 Aturan kualitas dan pengelolaan data

- Setiap entitas utama memiliki kode atau nomor unik buatan sistem dan tidak dipakai ulang. [ASUMSI RANCANGAN]
- Nilai uang disimpan bilangan bulat rupiah atau desimal tetap, tidak memakai pecahan mengambang untuk perhitungan uang. Format tampilan Indonesia, contoh Rp2.450.000. [ASUMSI RANCANGAN]
- Tanggal dan waktu ditampilkan dalam zona waktu Indonesia bagian barat dan format tanggal Indonesia. [ASUMSI RANCANGAN]
- Foto bukti dan survei disimpan sebagai berkas di server perusahaan, metadata di SQL Server, dan ikut dicadangkan. [ASUMSI RANCANGAN]
- Soft delete dan pembatalan beralasan menggantikan hapus permanen data operasional. Audit log tidak dapat diubah pengguna biasa.
- Koordinat sederhana disimpan sebagai `latitude` dan `longitude` bertipe `decimal(10,7)` (akurasi sub-meter). Garis pipa dan lokasi spasial memakai `geography` SQL Server dengan pertukaran GeoJSON (serta WKT *on-demand* via `.STAsText()`) melalui query khusus.
- Masa simpan data pribadi dan audit log mengikuti ketentuan perusahaan dan divalidasi pada wawancara. [ASUMSI RANCANGAN]

## 7 Kebutuhan Antarmuka dan Integrasi

### 7.1 Antarmuka pengguna

Antarmuka Bahasa Indonesia dengan istilah kerja petugas IPAL, responsif untuk komputer dan telepon genggam, judul dan angka penting menonjol, tombol utama mudah dijangkau, dan pesan kesalahan menyebut kolom yang diperbaiki. Rincian halaman dan komponen ada pada DESIGN.md. [ASUMSI RANCANGAN]

### 7.2 Integrasi sistem yang sudah berjalan

| Sistem sumber | Data dipertukarkan | Arah | Cara yang diusulkan |
|---|---|---|---|
| SIMAS | Data aset IPAL dan stasiun pompa | Masuk | API bila tersedia, selain itu impor berkas berkala dengan pratinjau dan laporan kesalahan. |
| SCADA | Data operasional dan waktu data | Masuk read-only | Adapter, API, atau ekspor berkala dari pengelola SCADA, tanpa penyalinan manual dan tanpa pengendalian peralatan. |
| WebGIS PTM | Peta pipa, manhole, pembaruan kondisi | Dua arah terbatas | Penautan peta dan pertukaran GeoJSON, WKT, atau berkas sesuai izin pengelola. |
| mWater | Data survei tangki septik lama | Masuk | Impor berkas ekspor dengan pemetaan kolom. |
| Excel | Data lama dan hasil laporan | Dua arah | Impor bertemplat dengan laporan kesalahan baris, ekspor laporan Excel dan PDF. |

Seluruh cara integrasi adalah [ASUMSI RANCANGAN]. Kelompok tidak mengasumsikan API tersedia sebelum dikonfirmasi pengelolanya. Bila integrasi langsung tidak memungkinkan dalam masa magang, pertukaran berkas terjadwal atau manual terdokumentasi menjadi jalan pengganti atas keputusan pembimbing.

### 7.3 Kontrak API

Backend API Next.js melayani PWA dan aplikasi pendamping. Daftar 92 endpoint, peran, kode FR, format respons, pagination, skema payload, dan galat ada pada `doc/API.md` dan `openapi.yaml`. Klien tidak terhubung langsung ke SQL Server.

### 7.4 Perangkat

- Peramban modern pada komputer dan telepon genggam, PWA dapat dipasang tanpa aplikasi Windows khusus. [ASUMSI RANCANGAN]
- Kamera dan lokasi telepon untuk foto dan koordinat, dengan izin pengguna perangkat. [ASUMSI RANCANGAN]
- Kwitansi dan laporan dicetak pada pencetak kantor. Ukuran kertas mengikuti format resmi narasumber. [ASUMSI RANCANGAN]

## 8 Kebutuhan Nonfungsional

Seluruh kebutuhan berikut adalah [ASUMSI RANCANGAN]. Target angka yang membutuhkan jumlah pengguna dan volume data divalidasi pada wawancara.

| Kode | Aspek | Kebutuhan |
|---|---|---|
| NFR-01 | Keamanan akun | Kata sandi disimpan tersandi, percobaan masuk yang gagal berulang dibatasi, dan sesi pengguna berakhir otomatis setelah tidak aktif dalam jangka waktu yang disepakati. |
| NFR-02 | Hak akses | Setiap fungsi dan data diperiksa hak aksesnya di sisi server, bukan hanya disembunyikan pada tampilan. |
| NFR-03 | Privasi data pribadi | Nomor identitas, nomor telepon, dan alamat rinci hanya tampil bagi peran berhak, tersamar pada tampilan dan ekspor peran lain, dan aksesnya tercatat pada audit log. |
| NFR-04 | Audit log | Penambahan, perubahan, pembatalan data, perubahan hak akses, dan ekspor data pribadi tercatat beserta pelaku dan waktunya, dan tidak dapat diubah pengguna biasa. |
| NFR-05 | Kinerja | Halaman daftar dan dashboard terbuka dalam waktu yang wajar pada jaringan kantor, dan pencarian data tetap cepat ketika data bertambah melalui pembagian halaman dan pengindeksan. |
| NFR-06 | Ketersediaan | Sistem tersedia selama jam operasional layanan. Waktu pemeliharaan diumumkan sebelumnya kepada pengguna. |
| NFR-07 | Pencadangan | Basis data dan berkas unggahan dicadangkan berkala secara otomatis, dan pemulihan dari cadangan diuji sebelum serah terima. |
| NFR-08 | Kompatibilitas mobile | Formulir lapangan dapat diisi dari peramban telepon genggam, termasuk unggah foto dan pengambilan koordinat lokasi. |
| NFR-09 | Keterpakaian | Istilah antarmuka memakai Bahasa Indonesia dan istilah kerja petugas, dengan pesan kesalahan yang jelas dan panduan pengguna tertulis. |
| NFR-10 | Kemudahan pemeliharaan | Kode sumber, struktur basis data, dan tata cara pemasangan didokumentasikan agar dapat dilanjutkan pengelola setelah masa magang. |
| NFR-11 | Keandalan data | Transaksi yang gagal di tengah jalan tidak meninggalkan data setengah tersimpan, terutama pada penerbitan kwitansi dan perubahan status layanan. |
| NFR-12 | Kapasitas | Sistem menampung pertumbuhan data pelanggan, layanan, keluhan, dan data SCADA sesuai volume yang dikonfirmasi narasumber tanpa perubahan rancangan besar. |

Tambahan keputusan teknologi: HTTPS wajib pada semua akses, rahasia hanya dari variabel lingkungan, dan adapter SCADA read-only. Pencadangan basis data dan berkas diuji pemulihannya sebelum serah terima.

## 9 Aturan Bisnis

Aturan berikut adalah [ASUMSI RANCANGAN] yang wajib dikonfirmasi narasumber, terutama tarif, periode penyedotan berkala, dan batas waktu keluhan.

| Kode | Aturan bisnis |
|---|---|
| BR-01 | Satu pelanggan hanya memiliki satu data induk. Pengajuan layanan, survei, dan keluhan wajib terhubung ke data induk tersebut. |
| BR-02 | Penyedotan hanya dijadwalkan setelah pengajuan terverifikasi. Pengajuan yang ditolak wajib disertai alasan. |
| BR-03 | Armada dan petugas yang sama tidak dapat dijadwalkan pada dua pekerjaan yang waktunya bertabrakan. |
| BR-04 | Layanan lumpur tinja dinyatakan selesai hanya setelah petugas mengunggah bukti pekerjaan dan pengawas mengonfirmasi hasilnya. |
| BR-05 | Jadwal penyedotan berkala berikutnya dihitung dari tanggal penyedotan terakhir menurut periode yang ditetapkan perusahaan. |
| BR-06 | Jumlah bayar pembuangan pihak ketiga dihitung sistem dari tarif resmi dan pajak yang berlaku. Petugas pencatat tidak mengubah tarif pada transaksi. |
| BR-07 | Nomor kwitansi berurutan, tidak ganda, dan kwitansi yang dibatalkan tetap tercatat beserta alasannya. |
| BR-08 | Calon pelanggan menjadi pelanggan setelah hasil survei diperiksa dan tindak lanjutnya disetujui pengawas. |
| BR-09 | Keluhan ditutup hanya setelah penyelesaian dikonfirmasi. Keluhan yang dibuka kembali melanjutkan riwayat tiket yang sama. |
| BR-10 | Data SCADA yang hilang atau di luar batas wajar ditandai dan tidak dianggap data normal pada laporan operasional. |
| BR-11 | Perubahan data manhole wajib mencatat kondisi, pelaku, dan waktu perubahan. |
| BR-12 | Data operasional tidak dihapus permanen. Pembatalan dan penonaktifan wajib beralasan dan tercatat pada audit log. |

## 10 Alur Proses Utama

Alur berikut adalah [ASUMSI RANCANGAN] dan divalidasi bersama petugas pelaksana.

### 10.1 Layanan lumpur tinja

| Langkah | Pelaku | Kegiatan |
|---|---|---|
| 1 | Customer service | Mencatat pengajuan dan menghubungkannya ke data induk pelanggan. |
| 2 | Pengawas | Memverifikasi, menyetujui, menolak, atau meminta survei. |
| 3 | Pengawas | Menetapkan jadwal, armada, dan petugas. |
| 4 | Petugas lapangan | Melaksanakan penyedotan, memperbarui status, mengunggah foto bukti. |
| 5 | Pengawas | Mengonfirmasi hasil sehingga layanan selesai. |
| 6 | Sistem | Menghitung jadwal berkala berikutnya setelah periode resmi divalidasi dan menampilkan pengingat. |

### 10.2 Pembuangan limbah pihak ketiga

| Langkah | Pelaku | Kegiatan |
|---|---|---|
| 1 | Operator | Mencatat perusahaan, kendaraan, asal, jenis, dan volume limbah. |
| 2 | Sistem | Menghitung jumlah bayar dari konfigurasi tarif dan pajak resmi. |
| 3 | Operator | Menerima pembayaran sesuai tata cara perusahaan dan menerbitkan kwitansi bernomor urut. |
| 4 | Sistem | Memasukkan transaksi sah ke rekap harian dan laporan bulanan. |

### 10.3 Survei calon pelanggan

| Langkah | Pelaku | Kegiatan |
|---|---|---|
| 1 | Pengawas | Menugaskan wilayah atau calon pelanggan kepada surveyor. |
| 2 | Surveyor | Mengisi formulir rumah dan tangki septik beserta koordinat dan foto. |
| 3 | Pengawas | Memeriksa hasil dan menetapkan tindak lanjut. |
| 4 | Customer service | Mengubah calon pelanggan yang bersedia dan disetujui menjadi pelanggan. |

### 10.4 Penanganan keluhan

| Langkah | Pelaku | Kegiatan |
|---|---|---|
| 1 | Customer service | Mencatat keluhan, kategori, prioritas, dan kanal masuk sebagai tiket. |
| 2 | Pengawas atau CS | Menugaskan tiket kepada petugas atau unit. |
| 3 | Petugas | Menangani, mencatat tindakan, mengunggah foto penyelesaian. |
| 4 | CS atau pengawas | Mengonfirmasi penyelesaian dan menutup tiket. |

### 10.5 Laporan aset dan SCADA

| Langkah | Pelaku | Kegiatan |
|---|---|---|
| 1 | Sistem | Menerima data aset SIMAS dan bacaan SCADA read-only beserta waktu data. |
| 2 | Sistem | Menandai data hilang, terlambat, atau di luar batas wajar. |
| 3 | Operator | Memeriksa peringatan, mencatat gangguan, pemeliharaan, dan catatan harian. |
| 4 | Sistem | Menyusun laporan harian dan bulanan tanpa penyalinan manual. |

### 10.6 Pembaruan manhole

| Langkah | Pelaku | Kegiatan |
|---|---|---|
| 1 | Petugas | Mencari manhole pada peta dan memeriksa kondisi lapangan. |
| 2 | Petugas | Memperbarui kondisi, foto, dan riwayat perbaikan. |
| 3 | Pengawas | Memantau status pembaruan sampai data dinyatakan mutakhir. |

## 11 Kebutuhan Laporan dan Kwitansi

Format mengikuti administrasi perusahaan. [FAKTA DOKUMEN untuk kwitansi dan laporan bulanan limbah pihak ketiga; ASUMSI RANCANGAN untuk daftar lain] Contoh resmi diminta pada Lampiran B. Sebelum format diterima, templat ditandai contoh menunggu validasi dan nilai tarif tidak dikarang.

| Laporan atau dokumen | Periode | Isi utama |
|---|---|---|
| Jadwal dan realisasi penyedotan | Harian dan bulanan | Pengajuan, jadwal, armada, petugas, status, konfirmasi, dipisah L2T2 dan L2T3. |
| Pengingat penyedotan berkala | Berkala | Pelanggan mendekati atau melewati jadwal berikutnya menurut periode resmi. |
| Penerimaan limbah pihak ketiga | Harian dan bulanan | Pembuangan menurut perusahaan dan jenis limbah, jumlah bayar, total penerimaan. |
| Kwitansi pembuangan limbah | Per transaksi | Nomor kwitansi, perusahaan, kendaraan, jenis dan volume, jumlah bayar, petugas penerbit. Cetak ulang ditandai salinan. |
| Hasil survei calon pelanggan | Mingguan dan bulanan | Jumlah survei, kesediaan berlangganan, tindak lanjut menurut wilayah. |
| Penanganan keluhan | Mingguan dan bulanan | Tiket menurut kategori dan status, waktu penyelesaian, tiket melewati batas resmi. |
| Operasional IPAL dan stasiun pompa | Harian dan bulanan | Ringkasan SCADA, gangguan, pemeliharaan, catatan operasional. |
| Pembaruan manhole | Bulanan | Manhole sudah dan belum diperbarui beserta kondisinya. |

Setiap laporan mencantumkan periode, waktu pencetakan, dan nama pencetak. Ekspor mengikuti hak akses dan data pribadi tersamar bagi peran tanpa hak.

## 12 Migrasi Data

- Inventarisasi berkas Excel aktif, mWater, SIMAS, SCADA, dan WebGIS PTM, termasuk pemilik dan pembaruan terakhir. [ASUMSI RANCANGAN]
- Pembersihan nama dan alamat, penggabungan pelanggan ganda, penandaan data tidak lengkap.
- Pemetaan kolom lama ke kamus data Bab 6 dan uji impor memakai data contoh tersamar.
- Impor pelanggan dan calon pelanggan lebih dahulu, lalu layanan, pembuangan, survei, keluhan, aset, dan manhole.
- Verifikasi jumlah baris dan total nilai penting bersama petugas.
- Migrasi final minggu keempat setelah UAT. Berkas lama menjadi arsip baca saja sesuai ketentuan perusahaan.
- Data pelanggan hanya dimigrasikan pada lingkungan disetujui pembimbing dan tidak disalin ke perangkat pribadi tanpa izin.

## 13 Pengujian dan Penerimaan Pengguna (UAT)

Pengujian berlapis berdasarkan 88 test case pada TEST-PLAN-UAT.md, yaitu 64 FR, 12 NFR, dan 12 BR. [ASUMSI RANCANGAN]

- Pengujian fungsi berdasarkan kriteria penerimaan tiap FR.
- Pengujian hak akses dan penyamaran data pribadi, termasuk alamat langsung.
- Pengujian hitung bayar dan nomor kwitansi memakai tarif resmi dan contoh transaksi narasumber.
- Pengujian integrasi dan impor memakai keluaran sebenarnya atau contoh tersamar.
- Pengujian telepon genggam untuk survei, tugas penyedotan, foto, dan GPS.
- Pengujian pencadangan dan pemulihan pada lingkungan uji.
- UAT bersama petugas tiap area memakai skenario nyata pada minggu keempat. Temuan dicatat, diperbaiki, dan diuji ulang.

Sistem diterima apabila FR prioritas Wajib memenuhi kriteria, data yang disepakati termigrasi dan terverifikasi, laporan dan kwitansi sesuai format resmi, data SCADA tidak disalin manual, peta terhubung sesuai izin WebGIS PTM, pencadangan dan pemulihan teruji, serta panduan dan dokumentasi serah terima tersedia.

## 14 Jadwal, Pelatihan, dan Serah Terima

Jadwal mengikuti asumsi seluruh lingkup selesai dalam masa magang 1 bulan mulai 21 Desember 2026. Wawancara minggu depan menjadi gerbang penguncian asumsi. [ASUMSI RANCANGAN]

| Tahap | Pekerjaan utama | Hasil tahap |
|---|---|---|
| Minggu 1, analisis dan perancangan | Wawancara narasumber, inventaris berkas dan format, penguncian kebutuhan, fondasi proyek, basis data, tampilan, lingkungan pengembangan. | SRS hasil validasi, fondasi PWA dan API, skema SQL Server. |
| Minggu 2, pembangunan inti | Login dan RBAC, dashboard, data induk, L2T2 dan L2T3, limbah pihak ketiga dan kwitansi, awal impor. | Modul inti dapat didemonstrasikan. |
| Minggu 3, penyelesaian dan integrasi | Survei, keluhan, peta dan manhole, aset dan laporan SCADA, laporan dan ekspor. | Seluruh modul selesai dan terintegrasi. |
| Minggu 4, UAT dan serah terima | UAT petugas, perbaikan, migrasi final, pemasangan lingkungan disetujui, pelatihan, dokumentasi. | Sistem terpasang, pengguna terlatih, dokumen lengkap. |

### 14.1 Pelatihan pengguna

Pelatihan per peran memakai data contoh tersamar dan panduan Bahasa Indonesia. Admin menerima pelatihan akun, referensi, konfigurasi, pencadangan, dan pemulihan. [ASUMSI RANCANGAN]

### 14.2 Serah terima

Serah terima meliputi sistem terpasang pada lingkungan disetujui, akun admin awal kepada penanggung jawab yang ditunjuk, kode sumber, skema basis data, dokumentasi teknis, panduan pengguna, hasil UAT, dan berita acara. Penanggung jawab pemeliharaan ditetapkan perusahaan sebelum serah terima. [ASUMSI RANCANGAN]

## 15 Risiko dan Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Akses SIMAS, SCADA, WebGIS PTM, atau mWater terlambat. | Integrasi dan laporan otomatis tertunda. | Minta akses saat wawancara, siapkan impor berkas terjadwal atau manual terdokumentasi. |
| Format kwitansi, laporan, tarif, dan pajak belum diterima. | Hitungan dan cetakan tidak sesuai ketentuan. | Minta dokumen resmi, jadikan tarif konfigurasi admin, tandai templat contoh. |
| Data Excel lama tidak seragam dan ganda. | Migrasi menghasilkan pelanggan ganda atau tidak lengkap. | Pembersihan, pemeriksaan duplikat, verifikasi bersama petugas. |
| Data pribadi tersebar saat pembangunan. | Pelanggaran privasi dan keamanan. | Data contoh tersamar, akses terbatas, audit log, lingkungan disetujui. |
| Petugas lapangan kesulitan formulir mobile. | Data terlambat dan kembali manual. | Formulir sederhana, uji lapangan, pelatihan per peran, PWA draf dan antrean kirim. |
| Sinyal lapangan lemah lama. | Foto dan survei terlambat terkirim. | Nilai kebutuhan Flutter pendamping offline berdasarkan bukti wawancara. |
| Lingkungan pemasangan dan pemelihara belum ditetapkan. | Sistem selesai tetapi tidak berkelanjutan. | Minta keputusan perusahaan sejak wawancara dan catat pada berita acara. |
| Lingkup enam area besar untuk satu bulan. | Kebutuhan Penting berisiko tertunda. | Kunci kebutuhan, kerjakan per fase dan prioritas FR, laporkan kemajuan mingguan. |
| Agent AI mengarang aturan belum divalidasi. | Sistem terlihat jadi tetapi salah aturan. | AGENTS.md, konfigurasi menunggu validasi, gerbang berhenti, test case berkode. |

## Lampiran A Daftar Hal yang Harus Divalidasi lewat Wawancara

Setiap butir ditanyakan kepada narasumber disarankan. Jawaban dan keputusan dicatat pada VALIDASI-WAWANCARA.md, lalu file terkait direvisi.

| Kode | Hal yang divalidasi | Bagian SRS | Narasumber | Keputusan |
|---|---|---|---|---|
| A-01 | Siapa pembimbing, penanggung jawab sistem, dan pengambil keputusan kebutuhan di Bagian IPAL? | Bab 2 dan 14 | Pimpinan Bagian IPAL |  |
| A-02 | Berapa jumlah pengguna tiap peran dan di lokasi mana saja sistem akan dipakai? | Bab 4 dan 8 | Pimpinan Bagian IPAL |  |
| A-03 | Apakah nama peran pada Bab 4 sesuai struktur tugas sebenarnya, dan siapa berhak melihat data pribadi pelanggan? | Bab 4 | Pimpinan Bagian IPAL |  |
| A-04 | Di mana sistem dipasang, siapa mengelola server dan basis data, dan siapa memelihara sistem setelah magang? | Bab 3.2, 8, dan 14 | Pengelola teknologi informasi |  |
| A-05 | Berapa lama data dan audit log wajib disimpan menurut ketentuan perusahaan? | Bab 6.1 dan 8 | Pimpinan Bagian IPAL |  |
| A-06 | Apa kepanjangan dan perbedaan layanan L2T2 dan L2T3, serta syarat pelanggan masing-masing? | FR-L2T-07 (Bab 5.4) | Petugas layanan lumpur tinja |  |
| A-07 | Bagaimana alur pengajuan penyedotan sebenarnya, dari pelanggan meminta sampai pekerjaan selesai? | Bab 10.1 | Customer service dan pengawas |  |
| A-08 | Berapa periode penyedotan berkala dan kapan pengingat perlu dikirim? | FR-L2T-06 dan BR-05 | Pengawas layanan |  |
| A-09 | Berapa jumlah armada dan petugas, serta bagaimana aturan pembagian jadwalnya? | FR-L2T-03 (Bab 5.4) | Pengawas layanan |  |
| A-10 | Data apa saja yang wajib dicatat pada formulir Excel L2T2 dan L2T3 yang berjalan? | Bab 6 | Petugas layanan lumpur tinja |  |
| A-11 | Apakah penyedotan dikenai biaya kepada pelanggan, dan bagaimana pencatatan pembayarannya? | Bab 5.4 dan 11 | Pengawas layanan |  |
| A-12 | Berapa tarif dasar pembuangan limbah, dasar perhitungannya, dan pajak yang berlaku? | FR-LPK-02 dan BR-06 | Operator dan bagian keuangan |  |
| A-13 | Bagaimana format resmi kwitansi, ukuran kertas, dan aturan penomoran serta pembatalannya? | FR-LPK-03 dan Bab 11 | Operator dan bagian keuangan |  |
| A-14 | Jenis limbah apa saja yang diterima dan adakah syarat atau penolakan pembuangan? | FR-LPK-01 (Bab 5.5) | Operator IPAL |  |
| A-15 | Bagaimana tata cara pembayaran dan penyetoran penerimaan pembuangan limbah? | Bab 10.2 | Operator dan bagian keuangan |  |
| A-16 | Data rumah dan tangki septik apa saja yang wajib dicatat pada survei calon pelanggan? | FR-SRV-01 dan Bab 6 | Surveyor |  |
| A-17 | Bagaimana cara memperoleh ekspor data mWater dan siapa pemilik akunnya? | FR-SRV-05 dan Bab 7.2 | Surveyor dan pengelola mWater |  |
| A-18 | Apa syarat calon pelanggan dinyatakan layak dan menjadi pelanggan? | BR-08 (Bab 9) | Pengawas survei |  |
| A-19 | Kategori keluhan apa saja yang selama ini masuk dan melalui kanal apa saja? | FR-KLH-01 (Bab 5.7) | Customer service |  |
| A-20 | Berapa batas waktu penyelesaian keluhan menurut kategori atau prioritasnya? | FR-KLH-05 (Bab 5.7) | Customer service dan pengawas |  |
| A-21 | Apa kepanjangan SIMAS, siapa pengelolanya, dan bagaimana cara memperoleh data aset darinya? | FR-AST-01 dan Bab 7.2 | Operator dan pengelola SIMAS |  |
| A-22 | Parameter SCADA apa saja yang dicatat, satuannya, selang waktunya, dan batas wajarnya? | FR-AST-03 sampai FR-AST-05 | Operator dan pengelola SCADA |  |
| A-23 | Bagaimana format laporan operasional harian dan bulanan yang selama ini dibuat dari data SCADA? | FR-AST-04 dan Bab 11 | Operator IPAL |  |
| A-24 | Siapa pengelola WebGIS PTM dan bagaimana cara sistem ini menautkan peta serta memperbarui data manhole? | Bab 5.9 dan 7.2 | Pengelola WebGIS PTM |  |
| A-25 | Data manhole apa saja yang sedang diperbarui dan bagaimana mengetahui pembaruan sudah selesai? | FR-PETA-03 (Bab 5.9) | Petugas jaringan |  |
| A-26 | Laporan apa saja yang wajib dihasilkan, untuk siapa, dan dengan format apa? | Bab 11 | Pengawas dan pimpinan |  |
| A-27 | Data lama apa saja yang wajib dimigrasikan dan berapa volume serta rentang tahunnya? | Bab 12 | Petugas tiap area layanan |  |
| A-28 | Siapa petugas pendamping pengujian penerimaan untuk tiap modul pada minggu keempat? | Bab 13 | Pimpinan Bagian IPAL |  |
| A-29 | Kapan pelatihan pengguna dapat dilaksanakan dan siapa pesertanya? | Bab 14 | Pimpinan Bagian IPAL |  |
| A-30 | Apakah ada kebutuhan di luar enam area layanan yang wajib masuk lingkup magang ini? | Bab 1.3 dan 1.4 | Pimpinan Bagian IPAL |  |

## Lampiran B Daftar Dokumen dan Data yang Diminta

- Formulir dan berkas Excel aktif L2T2 dan L2T3, limbah pihak ketiga, survei, dan keluhan.
- Contoh kwitansi resmi, ketentuan tarif dan pajak pembuangan limbah pihak ketiga.
- Contoh laporan harian, mingguan, bulanan, dan laporan operasional SCADA.
- Ekspor atau akses baca SIMAS, SCADA, WebGIS PTM, dan mWater.
- Daftar pengguna, peran, hak akses data pelanggan, struktur Bagian IPAL, dan petugas pendamping.
- Ketentuan tempat pemasangan, pengelola server dan basis data, HTTPS, pencadangan, dan pemeliharaan setelah magang.

Data pribadi pelanggan diserahkan dan disimpan mengikuti arahan pembimbing.

## Lampiran C Pemetaan Referensi Dokumen Sumber

| Referensi | Ditempatkan pada | Dipakai untuk |
|---|---|---|
| Dokumen sumber 1, lampiran enam area sistem Bagian Air Limbah, 21 Desember 2026 | Bab 1.3, 1.6, 2.2, 2.3, pengantar modul Bab 5, Bab 11 | Fakta kondisi SIMAS dan SCADA manual, WebGIS PTM dan manhole, Excel L2T2 dan L2T3 di PC, Excel limbah pihak ketiga dan kwitansi, Excel dan mWater survei, Excel keluhan. |
| Dokumen sumber 2, rencana sistem dan keputusan stack kelompok, 21 sampai 22 Desember 2026 | Bab 1.6, 2, 3, 14 | Asumsi solusi satu PWA, stack TypeScript dan Next.js, SQL Server, Prisma, MapLibre, ExcelJS, Flutter pendamping bila perlu, tanpa Rust dan native Windows, jadwal satu bulan. |
| Dokumen resmi perusahaan yang belum diterima | Lampiran A dan B, lalu revisi bab terkait | Tarif, pajak, format kwitansi dan laporan, formulir aktif, parameter SCADA, akses integrasi, pengguna, dan pemasangan. Belum dipakai sebagai fakta pada versi ini. |

## Lampiran D Lembar Persetujuan

Lembar ini diisi dan ditandatangani setelah dokumen hasil validasi wawancara disepakati bersama.

| Pihak | Nama dan jabatan | Tanda tangan dan tanggal |
|---|---|---|
| Perwakilan Bagian IPAL Perumda Tirta Musi |  |  |
| Pembimbing magang |  |  |
| Pembimbing lapangan |  |  |
| Perwakilan kelompok magang |  |  |
