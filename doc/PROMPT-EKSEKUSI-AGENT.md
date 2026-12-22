# PROMPT-EKSEKUSI-AGENT.md - Prompt Siap Pakai per Fase

Ganti teks dalam kurung siku sebelum prompt dikirim ke agent AI. Agent wajib membaca AGENTS.md terlebih dahulu.

## Prompt pembuka semua fase
```text
Baca README.md, AGENTS.md, PRD.md, SRS v0.2, DATABASE.md, DESIGN.md, API.md, dan TASKS.md pada paket SRS IPAL. Kerjakan hanya [FASE] dengan kode FR [DAFTAR KODE FR]. Stack terkunci TypeScript, Next.js PWA dan backend API, Tailwind CSS, shadcn/ui, Microsoft SQL Server, Prisma ORM, query SQL khusus spasial GeoJSON atau WKT, MapLibre, dan ExcelJS. Tanpa Rust dan tanpa native Windows. Jangan mengarang tarif, pajak, periode penyedotan, batas waktu keluhan, format kwitansi, atau parameter SCADA. Gunakan seed DATA CONTOH fiktif. Hak akses diperiksa di server, data pribadi tersamar, pembatalan beralasan, dan audit log wajib. Selesaikan fungsi, validasi, tampilan responsif, keadaan kosong dan galat, migrasi bila perlu, serta test case terkait. Berhenti dan laporkan bila menemukan gerbang berhenti pada AGENTS.md. Akhiri dengan laporan kode FR selesai, berkas diubah, pengujian dijalankan dan hasilnya, asumsi terbuka, dan langkah berikutnya.
```

## Fase 0 Fondasi
```text
Kerjakan Fase 0 TASKS.md. Siapkan proyek Next.js TypeScript, PWA, Tailwind CSS, shadcn/ui, Prisma ke SQL Server, autentikasi, RBAC tujuh peran, layout menu sesuai peran, data referensi, audit log, seed DATA CONTOH, dan pengujian FR-UMUM serta FR-ADM terkait. Rahasia hanya dari variabel lingkungan.
```

## Fase 1 Dashboard dan pelanggan
```text
Kerjakan Fase 1 TASKS.md. Bangun data induk pelanggan dengan penyamaran data pribadi, pemeriksaan duplikat, riwayat, konversi calon pelanggan, dashboard, jadwal hari ini, dan pemberitahuan. Angka dashboard harus berasal dari data modul, bukan angka contoh yang ditulis tetap.
```

## Fase 2 L2T2 dan L2T3
```text
Kerjakan Fase 2 TASKS.md. Bangun pengajuan, verifikasi, penjadwalan armada dan petugas dengan penolakan bentrok, tugas lapangan, foto bukti, konfirmasi pengawas, pembatalan atau jadwal ulang beralasan, dan pengingat berkala berbasis konfigurasi periode yang menunggu validasi.
```

## Fase 3 Limbah pihak ketiga
```text
Kerjakan Fase 3 TASKS.md. Bangun perusahaan, kendaraan, pencatatan pembuangan, perhitungan dari tariff_configs, kwitansi bernomor urut, cetak ulang sebagai salinan, pembatalan berpersetujuan, dan rekap. Bila tarif resmi belum ada, tampilkan status menunggu validasi dan jangan mengarang nilai.
```

## Fase 4 Survei dan keluhan
```text
Kerjakan Fase 4 TASKS.md. Bangun formulir survei mobile, draf, koordinat, foto, pemeriksaan pengawas, impor mWater dengan laporan kesalahan, tiket keluhan, penugasan, riwayat tindakan, konfirmasi tutup, buka kembali, dan penanda melewati batas waktu berbasis konfigurasi.
```

## Fase 5 Aset, SCADA, dan peta
```text
Kerjakan Fase 5 TASKS.md. Bangun aset dari impor atau sinkron SIMAS, gangguan dan pemeliharaan, impor bacaan SCADA read-only, peringatan data hilang atau di luar batas, catatan operasional, laporan SCADA otomatis, peta MapLibre, pencarian pipa dan manhole, pembaruan manhole, dan lapisan pelanggan serta keluhan sesuai hak. Jangan membuat pengendalian pompa.
```

## Fase 6 Laporan, migrasi, dan UAT
```text
Kerjakan Fase 6 TASKS.md. Bangun laporan dan ekspor Excel serta PDF, impor Excel dengan pratinjau dan kesalahan baris, migrasi data contoh tersamar, pencadangan dan uji pemulihan, perbaikan temuan UAT, panduan pengguna, dan dokumentasi serah terima. Jalankan seluruh test case TEST-PLAN-UAT.md yang relevan dan laporkan hasilnya apa adanya.
```

## Prompt revisi setelah wawancara
```text
Baca VALIDASI-WAWANCARA.md yang sudah diisi. Revisi SRS, PRD, DATABASE.md, schema.prisma, schema.sql, DESIGN.md, API.md, openapi.yaml, TASKS.md, dan TEST-PLAN-UAT.md sesuai keputusan wawancara. Tandai perubahan pada riwayat revisi. Nilai tarif, periode, batas waktu, format, dan parameter hanya diisi dari dokumen resmi atau jawaban narasumber yang tercatat. Laporkan setiap file yang berubah dan asumsi yang masih terbuka.
```
