# VALIDASI-WAWANCARA.md - Checklist Validasi Narasumber IPAL

Wawancara direncanakan minggu depan, jadwal pasti belum ditetapkan pada 22 Desember 2026. Isi kolom jawaban dan keputusan saat wawancara, lalu revisi file pada kolom pemetaan sebelum aturan final dikunci.

| Kode | Hal yang divalidasi | Bagian SRS | Narasumber disarankan | Jawaban dan keputusan | File yang direvisi |
|---|---|---|---|---|---|
| A-01 | Siapa pembimbing, penanggung jawab sistem, dan pengambil keputusan kebutuhan di Bagian IPAL? | Bab 2 dan 13 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-02 | Berapa jumlah pengguna tiap peran dan di lokasi mana saja sistem akan dipakai? | Bab 3 dan 7 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-03 | Apakah nama peran pada Bab 3 sesuai struktur tugas sebenarnya, dan siapa berhak melihat data pribadi pelanggan? | Bab 3 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-04 | Di mana sistem dipasang, siapa mengelola server dan basis data, dan siapa memelihara sistem setelah magang? | Bab 2, 7, dan 13 | Pengelola teknologi informasi |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-05 | Berapa lama data dan audit log wajib disimpan menurut ketentuan perusahaan? | Bab 5 dan 7 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-06 | Apa kepanjangan dan perbedaan layanan L2T2 dan L2T3, serta syarat pelanggan masing-masing? | FR-L2T-07 | Petugas layanan lumpur tinja |  | SRS Bab 4.4 dan 9.1, DATABASE service_requests dan desludging_schedules, API layanan, TASKS Fase 2 |
| A-07 | Bagaimana alur pengajuan penyedotan sebenarnya, dari pelanggan meminta sampai pekerjaan selesai? | Bab 9.1 | Customer service dan pengawas |  | SRS Bab 4.4 dan 9.1, DATABASE service_requests dan desludging_schedules, API layanan, TASKS Fase 2 |
| A-08 | Berapa periode penyedotan berkala dan kapan pengingat perlu dikirim? | FR-L2T-06 dan BR-05 | Pengawas layanan |  | SRS Bab 4.4 dan 9.1, DATABASE service_requests dan desludging_schedules, API layanan, TASKS Fase 2 |
| A-09 | Berapa jumlah armada dan petugas, serta bagaimana aturan pembagian jadwalnya? | FR-L2T-03 | Pengawas layanan |  | SRS Bab 4.4 dan 9.1, DATABASE service_requests dan desludging_schedules, API layanan, TASKS Fase 2 |
| A-10 | Data apa saja yang wajib dicatat pada formulir Excel L2T2 dan L2T3 yang berjalan? | Bab 5 | Petugas layanan lumpur tinja |  | SRS Bab 4.4 dan 9.1, DATABASE service_requests dan desludging_schedules, API layanan, TASKS Fase 2 |
| A-11 | Apakah penyedotan dikenai biaya kepada pelanggan, dan bagaimana pencatatan pembayarannya? | Bab 4.4 dan 10 | Pengawas layanan |  | SRS Bab 4.4 dan 9.1, DATABASE service_requests dan desludging_schedules, API layanan, TASKS Fase 2 |
| A-12 | Berapa tarif dasar pembuangan limbah, dasar perhitungannya, dan pajak yang berlaku? | FR-LPK-02 dan BR-06 | Operator dan bagian keuangan |  | SRS Bab 4.5 dan 10, PRD, DATABASE tariff_configs dan receipts, API limbah pihak ketiga, DESIGN kwitansi, TASKS Fase 3, TEST TC terkait FR-LPK |
| A-13 | Bagaimana format resmi kwitansi, ukuran kertas, dan aturan penomoran serta pembatalannya? | FR-LPK-03 dan Bab 10 | Operator dan bagian keuangan |  | SRS Bab 4.5 dan 10, PRD, DATABASE tariff_configs dan receipts, API limbah pihak ketiga, DESIGN kwitansi, TASKS Fase 3, TEST TC terkait FR-LPK |
| A-14 | Jenis limbah apa saja yang diterima dan adakah syarat atau penolakan pembuangan? | FR-LPK-01 | Operator IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-15 | Bagaimana tata cara pembayaran dan penyetoran penerimaan pembuangan limbah? | Bab 9.2 | Operator dan bagian keuangan |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-16 | Data rumah dan tangki septik apa saja yang wajib dicatat pada survei calon pelanggan? | FR-SRV-01 dan Bab 5 | Surveyor |  | SRS Bab 4.6 dan 5, DATABASE customer_surveys, API survei, DESIGN survei, TASKS Fase 4 |
| A-17 | Bagaimana cara memperoleh ekspor data mWater dan siapa pemilik akunnya? | FR-SRV-05 dan Bab 6 | Surveyor dan pengelola mWater |  | SRS Bab 4.6 dan 5, DATABASE customer_surveys, API survei, DESIGN survei, TASKS Fase 4 |
| A-18 | Apa syarat calon pelanggan dinyatakan layak dan menjadi pelanggan? | BR-08 | Pengawas survei |  | SRS Bab 4.6 dan 5, DATABASE customer_surveys, API survei, DESIGN survei, TASKS Fase 4 |
| A-19 | Kategori keluhan apa saja yang selama ini masuk dan melalui kanal apa saja? | FR-KLH-01 | Customer service |  | SRS Bab 4.7, DATABASE complaints, API keluhan, TASKS Fase 4, TEST TC terkait FR-KLH |
| A-20 | Berapa batas waktu penyelesaian keluhan menurut kategori atau prioritasnya? | FR-KLH-05 | Customer service dan pengawas |  | SRS Bab 4.7, DATABASE complaints, API keluhan, TASKS Fase 4, TEST TC terkait FR-KLH |
| A-21 | Apa kepanjangan SIMAS, siapa pengelolanya, dan bagaimana cara memperoleh data aset darinya? | FR-AST-01 dan Bab 6 | Operator dan pengelola SIMAS |  | SRS Bab 4.8 dan 6, DATABASE assets dan scada, API aset dan SCADA, TASKS Fase 5, TEST TC terkait FR-AST |
| A-22 | Parameter SCADA apa saja yang dicatat, satuannya, selang waktunya, dan batas wajarnya? | FR-AST-03 sampai FR-AST-05 | Operator dan pengelola SCADA |  | SRS Bab 4.8 dan 6, DATABASE assets dan scada, API aset dan SCADA, TASKS Fase 5, TEST TC terkait FR-AST |
| A-23 | Bagaimana format laporan operasional harian dan bulanan yang selama ini dibuat dari data SCADA? | FR-AST-04 dan Bab 10 | Operator IPAL |  | SRS Bab 4.8 dan 6, DATABASE assets dan scada, API aset dan SCADA, TASKS Fase 5, TEST TC terkait FR-AST |
| A-24 | Siapa pengelola WebGIS PTM dan bagaimana cara sistem ini menautkan peta serta memperbarui data manhole? | Bab 4.9 dan 6 | Pengelola WebGIS PTM |  | SRS Bab 4.9 dan 6, DATABASE pipe_segments dan manholes, API peta, DESIGN peta, TASKS Fase 5 |
| A-25 | Data manhole apa saja yang sedang diperbarui dan bagaimana mengetahui pembaruan sudah selesai? | FR-PETA-03 | Petugas jaringan |  | SRS Bab 4.9 dan 6, DATABASE pipe_segments dan manholes, API peta, DESIGN peta, TASKS Fase 5 |
| A-26 | Laporan apa saja yang wajib dihasilkan, untuk siapa, dan dengan format apa? | Bab 10 | Pengawas dan pimpinan |  | SRS Bab 10 dan 11, API laporan dan impor, TASKS Fase 6, TEST TC terkait FR-LAP |
| A-27 | Data lama apa saja yang wajib dimigrasikan dan berapa volume serta rentang tahunnya? | Bab 11 | Petugas tiap area layanan |  | SRS Bab 10 dan 11, API laporan dan impor, TASKS Fase 6, TEST TC terkait FR-LAP |
| A-28 | Siapa petugas pendamping pengujian penerimaan untuk tiap modul pada minggu keempat? | Bab 12 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-29 | Kapan pelatihan pengguna dapat dilaksanakan dan siapa pesertanya? | Bab 13 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-30 | Apakah ada kebutuhan di luar enam area layanan yang wajib masuk lingkup magang ini? | Bab 1.3 dan 1.4 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |

## Dokumen yang diminta saat wawancara
- Formulir dan berkas Excel aktif L2T2 dan L2T3, limbah pihak ketiga, survei, dan keluhan.
- Contoh kwitansi resmi, ketentuan tarif dan pajak, contoh laporan harian, mingguan, bulanan, dan laporan operasional SCADA.
- Ekspor atau akses baca SIMAS, SCADA, WebGIS PTM, dan mWater.
- Daftar pengguna, peran, hak akses data pelanggan, struktur Bagian IPAL, dan petugas pendamping tiap area.
- Ketentuan tempat pemasangan, pengelola server dan basis data, serta penanggung jawab pemeliharaan setelah magang.

Dokumen berisi data pribadi pelanggan diserahkan, disimpan, dan dipakai mengikuti arahan pembimbing. Jangan menyalinnya ke perangkat pribadi atau layanan cloud tanpa izin.
