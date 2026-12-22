# VALIDASI-WAWANCARA.md - Checklist Validasi Narasumber IPAL

Wawancara direncanakan minggu depan, jadwal pasti belum ditetapkan pada 22 Desember 2026. Isi kolom jawaban dan keputusan saat wawancara, lalu revisi file pada kolom pemetaan sebelum aturan final dikunci. Nomor bab pada kolom **Bagian SRS** mengacu pada penomoran `doc/SRS-Sistem-Informasi-IPAL-v0.2.md`.

| Kode | Hal yang divalidasi | Bagian SRS | Narasumber disarankan | Jawaban dan keputusan | File yang direvisi |
|---|---|---|---|---|---|
| A-01 | Siapa pembimbing, penanggung jawab sistem, dan pengambil keputusan kebutuhan di Bagian IPAL? | Bab 2 dan 14 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-02 | Berapa jumlah pengguna tiap peran dan di lokasi mana saja sistem akan dipakai? | Bab 4 dan 8 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-03 | Apakah nama peran pada Bab 4 sesuai struktur tugas sebenarnya, dan siapa berhak melihat data pribadi pelanggan? | Bab 4 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-04 | Di mana sistem dipasang, siapa mengelola server dan basis data, dan siapa memelihara sistem setelah magang? | Bab 3.2, 8, dan 14 | Pengelola teknologi informasi |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-05 | Berapa lama data dan audit log wajib disimpan menurut ketentuan perusahaan? | Bab 6.1 dan 8 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |
| A-06 | Apa kepanjangan dan perbedaan layanan L2T2 dan L2T3, serta syarat pelanggan masing-masing? | FR-L2T-07 (Bab 5.4) | Petugas layanan lumpur tinja |  | SRS Bab 5.4 dan 10.1, DATABASE service_requests dan desludging_schedules, API layanan, TASKS Fase 2 |
| A-07 | Bagaimana alur pengajuan penyedotan sebenarnya, dari pelanggan meminta sampai pekerjaan selesai? | Bab 10.1 | Customer service dan pengawas |  | SRS Bab 5.4 dan 10.1, DATABASE service_requests dan desludging_schedules, API layanan, TASKS Fase 2 |
| A-08 | Berapa periode penyedotan berkala dan kapan pengingat perlu dikirim? | FR-L2T-06 dan BR-05 | Pengawas layanan |  | SRS Bab 5.4 dan 10.1, DATABASE service_requests dan desludging_schedules, API layanan, TASKS Fase 2 |
| A-09 | Berapa jumlah armada dan petugas, serta bagaimana aturan pembagian jadwalnya? | FR-L2T-03 (Bab 5.4) | Pengawas layanan |  | SRS Bab 5.4 dan 10.1, DATABASE service_requests dan desludging_schedules, API layanan, TASKS Fase 2 |
| A-10 | Data apa saja yang wajib dicatat pada formulir Excel L2T2 dan L2T3 yang berjalan? | Bab 6 | Petugas layanan lumpur tinja |  | SRS Bab 5.4 dan 6, DATABASE service_requests dan desludging_schedules, API layanan, TASKS Fase 2 |
| A-11 | Apakah penyedotan dikenai biaya kepada pelanggan, dan bagaimana pencatatan pembayarannya? | Bab 5.4 dan 11 | Pengawas layanan |  | SRS Bab 5.4 dan 11, DATABASE service_requests dan desludging_schedules, API layanan, TASKS Fase 2 |
| A-12 | Berapa tarif dasar pembuangan limbah, dasar perhitungannya, dan pajak yang berlaku? | FR-LPK-02 dan BR-06 | Operator dan bagian keuangan |  | SRS Bab 5.5 dan 11, PRD, DATABASE tariff_configs dan receipts, API limbah pihak ketiga, DESIGN kwitansi, TASKS Fase 3, TEST TC terkait FR-LPK |
| A-13 | Bagaimana format resmi kwitansi, ukuran kertas, dan aturan penomoran serta pembatalannya? | FR-LPK-03 dan Bab 11 | Operator dan bagian keuangan |  | SRS Bab 5.5 dan 11, PRD, DATABASE tariff_configs dan receipts, API limbah pihak ketiga, DESIGN kwitansi, TASKS Fase 3, TEST TC terkait FR-LPK |
| A-14 | Jenis limbah apa saja yang diterima dan adakah syarat atau penolakan pembuangan? | FR-LPK-01 (Bab 5.5) | Operator IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS Fase 3, TEST-PLAN-UAT |
| A-15 | Bagaimana tata cara pembayaran dan penyetoran penerimaan pembuangan limbah? | Bab 10.2 | Operator dan bagian keuangan |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS Fase 3, TEST-PLAN-UAT |
| A-16 | Data rumah dan tangki septik apa saja yang wajib dicatat pada survei calon pelanggan? | FR-SRV-01 dan Bab 6 | Surveyor |  | SRS Bab 5.6 dan 6, DATABASE customer_surveys, API survei, DESIGN survei, TASKS Fase 4A |
| A-17 | Bagaimana cara memperoleh ekspor data mWater dan siapa pemilik akunnya? | FR-SRV-05 dan Bab 7.2 | Surveyor dan pengelola mWater |  | SRS Bab 5.6 dan 7.2, DATABASE customer_surveys, API survei, DESIGN survei, TASKS Fase 4A |
| A-18 | Apa syarat calon pelanggan dinyatakan layak dan menjadi pelanggan? | BR-08 (Bab 9) | Pengawas survei |  | SRS Bab 5.6 dan 9, DATABASE customer_surveys, API survei, DESIGN survei, TASKS Fase 4A |
| A-19 | Kategori keluhan apa saja yang selama ini masuk dan melalui kanal apa saja? | FR-KLH-01 (Bab 5.7) | Customer service |  | SRS Bab 5.7, DATABASE complaints, API keluhan, TASKS Fase 4B, TEST TC terkait FR-KLH |
| A-20 | Berapa batas waktu penyelesaian keluhan menurut kategori atau prioritasnya? | FR-KLH-05 (Bab 5.7) | Customer service dan pengawas |  | SRS Bab 5.7, DATABASE complaints, API keluhan, TASKS Fase 4B, TEST TC terkait FR-KLH |
| A-21 | Apa kepanjangan SIMAS, siapa pengelolanya, dan bagaimana cara memperoleh data aset darinya? | FR-AST-01 dan Bab 7.2 | Operator dan pengelola SIMAS |  | SRS Bab 5.8 dan 7.2, DATABASE assets dan scada, API aset dan SCADA, TASKS Fase 5A, TEST TC terkait FR-AST |
| A-22 | Parameter SCADA apa saja yang dicatat, satuannya, selang waktunya, dan batas wajarnya? | FR-AST-03 sampai FR-AST-05 | Operator dan pengelola SCADA |  | SRS Bab 5.8 dan 7.2, DATABASE assets dan scada, API aset dan SCADA, TASKS Fase 5A, TEST TC terkait FR-AST |
| A-23 | Bagaimana format laporan operasional harian dan bulanan yang selama ini dibuat dari data SCADA? | FR-AST-04 dan Bab 11 | Operator IPAL |  | SRS Bab 5.8 dan 11, DATABASE assets dan scada, API aset dan SCADA, TASKS Fase 5A, TEST TC terkait FR-AST |
| A-24 | Siapa pengelola WebGIS PTM dan bagaimana cara sistem ini menautkan peta serta memperbarui data manhole? | Bab 5.9 dan 7.2 | Pengelola WebGIS PTM |  | SRS Bab 5.9 dan 7.2, DATABASE pipe_segments dan manholes, API peta, DESIGN peta, TASKS Fase 5B |
| A-25 | Data manhole apa saja yang sedang diperbarui dan bagaimana mengetahui pembaruan sudah selesai? | FR-PETA-03 (Bab 5.9) | Petugas jaringan |  | SRS Bab 5.9 dan 7.2, DATABASE pipe_segments dan manholes, API peta, DESIGN peta, TASKS Fase 5B |
| A-26 | Laporan apa saja yang wajib dihasilkan, untuk siapa, dan dengan format apa? | Bab 11 | Pengawas dan pimpinan |  | SRS Bab 11 dan 12, API laporan dan impor, TASKS Fase 6, TEST TC terkait FR-LAP |
| A-27 | Data lama apa saja yang wajib dimigrasikan dan berapa volume serta rentang tahunnya? | Bab 12 | Petugas tiap area layanan |  | SRS Bab 11 dan 12, API laporan dan impor, TASKS Fase 6, TEST TC terkait FR-LAP |
| A-28 | Siapa petugas pendamping pengujian penerimaan untuk tiap modul pada minggu keempat? | Bab 13 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS Fase 6, TEST-PLAN-UAT |
| A-29 | Kapan pelatihan pengguna dapat dilaksanakan dan siapa pesertanya? | Bab 14 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS Fase 6, TEST-PLAN-UAT |
| A-30 | Apakah ada kebutuhan di luar enam area layanan yang wajib masuk lingkup magang ini? | Bab 1.3 dan 1.4 | Pimpinan Bagian IPAL |  | SRS bab terkait, PRD, AGENTS bila aturan berubah, TASKS fase terkait, TEST-PLAN-UAT |

## Dokumen yang diminta saat wawancara
- Formulir dan berkas Excel aktif L2T2 dan L2T3, limbah pihak ketiga, survei, dan keluhan.
- Contoh kwitansi resmi, ketentuan tarif dan pajak, contoh laporan harian, mingguan, bulanan, dan laporan operasional SCADA.
- Ekspor atau akses baca SIMAS, SCADA, WebGIS PTM, dan mWater.
- Daftar pengguna, peran, hak akses data pelanggan, struktur Bagian IPAL, dan petugas pendamping tiap area.
- Ketentuan tempat pemasangan, pengelola server dan basis data, serta penanggung jawab pemeliharaan setelah magang.

Dokumen berisi data pribadi pelanggan diserahkan, disimpan, dan dipakai mengikuti arahan pembimbing. Jangan menyalinnya ke perangkat pribadi atau layanan cloud tanpa izin.
