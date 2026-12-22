# AGENTS.md - Aturan Agent AI Sistem Informasi IPAL

Dokumen ini wajib dibaca sebelum agent AI mengubah kode, skema, atau dokumen proyek ini.

## Sumber kebenaran
Urutan sumber kebenaran: hasil validasi wawancara yang sudah disetujui, SRS v0.2, PRD.md, DATABASE.md, API.md, DESIGN.md, lalu TASKS.md. Bila ada pertentangan, agent berhenti dan melaporkan pertentangannya, bukan memilih sendiri.

## Stack terkunci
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

Agent tidak mengganti stack, tidak menambah Rust, tidak membuat native Windows, dan tidak memindahkan basis data ke layanan cloud tanpa persetujuan tertulis pembimbing.

## Aturan data dan keamanan
- Jangan mengarang tarif, pajak, periode L2T2 atau L2T3, batas waktu keluhan, nama pejabat, jumlah pengguna, atau parameter SCADA. Nilai tersebut berasal dari konfigurasi dan dokumen resmi setelah validasi.
- Jangan memakai data pribadi pelanggan asli pada seed, pengujian, tangkapan layar, log, atau repositori. Gunakan DATA CONTOH fiktif.
- Nomor identitas, nomor telepon, dan alamat rinci hanya tampil bagi peran berhak, tersamar bagi peran lain, dan akses serta ekspornya tercatat pada audit log.
- Kata sandi disimpan tersandi dengan algoritma hashing kata sandi yang diakui. Rahasia hanya dari variabel lingkungan, tidak pernah ditulis di kode atau dokumen.
- Hak akses diperiksa di server pada setiap endpoint. Menyembunyikan tombol di tampilan tidak cukup.
- Data operasional tidak dihapus permanen. Gunakan penonaktifan atau pembatalan beralasan, tercatat pada audit log.
- Nilai uang disimpan sebagai bilangan bulat rupiah atau desimal tetap, tidak memakai bilangan pecahan mengambang untuk perhitungan uang.
- Adapter SCADA bersifat read-only. Agent tidak membuat fungsi pengendalian pompa, katup, atau peralatan proses.
- Aplikasi PWA dan aplikasi Android pendamping tidak terhubung langsung ke SQL Server. Semua akses melalui backend API.

## Aturan pengerjaan
- Kerjakan satu fase TASKS.md dalam satu sesi. Sebutkan kode FR yang dikerjakan pada laporan hasil.
- Sebelum coding, periksa skema Prisma, DATABASE.md, dan kontrak API yang terkait. Ubah ketiganya bersama bila ada perubahan kontrak.
- Migrasi basis data harus dapat dijalankan ulang pada lingkungan uji dan tidak menghapus data tanpa persetujuan.
- Setiap modul selesai bila fungsi, validasi formulir, hak akses, audit log, keadaan kosong, keadaan galat, dan test case terkait selesai.
- Tampilan Bahasa Indonesia, istilah mengikuti istilah kerja petugas IPAL, responsif, dan dapat dipakai dari telepon genggam.
- Laporan dan kwitansi mengikuti format resmi setelah diterima. Sebelum itu, tandai templat sebagai contoh menunggu validasi.
- Agent tidak menjalankan git add, git commit, atau git push kecuali diminta eksplisit oleh pemilik repositori.

## Gerbang berhenti
Agent wajib berhenti dan meminta keputusan manusia bila menemukan hal berikut: tarif atau pajak belum resmi, format kwitansi belum diterima, akses SIMAS atau SCADA atau WebGIS PTM atau mWater belum jelas, data pribadi asli diminta masuk lingkungan uji, tempat pemasangan belum disetujui, atau kebutuhan baru di luar enam area layanan.

## Laporan hasil setiap fase
Laporan berisi kode FR selesai, berkas yang diubah, migrasi yang dibuat, pengujian yang dijalankan dan hasilnya, asumsi yang masih terbuka, serta langkah berikutnya. Jangan menyatakan selesai bila pengujian belum dijalankan.
