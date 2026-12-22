# DESIGN.md - Rancangan Tampilan PWA Sistem Informasi IPAL

Status [ASUMSI RANCANGAN], divalidasi bersama petugas dan pembimbing.

## Prinsip
- Bahasa Indonesia dengan istilah kerja petugas IPAL. Label L2T2 dan L2T3 ditampilkan apa adanya sampai pengertian resminya dikonfirmasi, lalu diberi keterangan singkat pada tampilan.
- PWA responsif adalah platform utama untuk Windows, komputer kantor, dan telepon genggam. Tidak ada native Windows.
- Judul halaman besar dan jelas, angka dashboard lebih dominan daripada label pendukung, kartu disesuaikan isi teksnya.
- Teks hitam pada latar terang, kontras cukup, tombol utama mudah dijangkau pada layar kecil.
- Setiap daftar memiliki pencarian, saringan status dan periode, pengurutan, pembagian halaman, keadaan kosong, dan keadaan galat.
- Formulir memvalidasi isian dan pesan kesalahan menyebut kolom yang harus diperbaiki.
- Data pribadi tersamar bagi peran tanpa hak pada daftar, rincian, peta, dan ekspor.

## Struktur navigasi
Menu tampil sesuai peran: Dashboard, Pelanggan, Layanan Lumpur Tinja, Limbah Pihak Ketiga, Survei, Keluhan, Aset dan SCADA, Peta Pipa dan Manhole, Laporan, Pengguna, Data Referensi, Audit Log, dan Pengaturan. Pada telepon genggam, menu utama menjadi navigasi bawah atau menu geser, dan tugas lapangan tampil paling atas untuk petugas dan surveyor.

## Halaman utama
| Halaman | Isi utama | Peran utama |
|---|---|---|
| Masuk | Nama pengguna, kata sandi, pesan galat jelas | Semua |
| Dashboard | Angka penyedotan, jadwal hari ini, keluhan terbuka, pembuangan pihak ketiga, ringkasan SCADA, grafik tren | Semua sesuai hak |
| Pelanggan | Daftar, pencarian, rincian, riwayat survei, layanan, keluhan, penanda data tersamar | CS, Pengawas, Admin |
| Layanan Lumpur Tinja | Pengajuan, verifikasi, jadwal, tugas petugas, foto bukti, konfirmasi, pengingat berkala | CS, Pengawas, Petugas |
| Limbah Pihak Ketiga | Perusahaan, kendaraan, pencatatan pembuangan, hitung bayar dari konfigurasi resmi, kwitansi, rekap | Operator, Pengawas, Admin |
| Survei | Daftar tugas, formulir mobile, koordinat, foto, draf, pemeriksaan pengawas | Surveyor, Pengawas |
| Keluhan | Tiket, kategori, prioritas, penugasan, riwayat tindakan, konfirmasi tutup | CS, Petugas, Pengawas |
| Aset dan SCADA | Daftar aset SIMAS, gangguan, pemeliharaan, bacaan SCADA terakhir, peringatan data, catatan harian | Operator, Pengawas |
| Peta | MapLibre, lapisan pipa, manhole, pelanggan dan keluhan sesuai hak, pencarian kode dan wilayah | Semua sesuai hak |
| Laporan | Saringan periode, pratinjau, ekspor Excel dan PDF, keterangan pencetak | Pengawas, Pimpinan, Admin |
| Pengguna dan Referensi | Akun, peran, kategori, armada, wilayah, jenis limbah, konfigurasi tarif menunggu validasi | Admin |
| Audit dan Cadangan | Audit log, status pencadangan, pemulihan lingkungan uji | Admin, Pengawas lihat |

## Komponen
Komponen shadcn/ui dan Tailwind CSS: tabel data, formulir, dialog konfirmasi pembatalan beralasan, lencana status, kartu angka dashboard, grafik tren, pemilih tanggal, unggah foto dengan pratinjau, penampil peta, dan pemberitahuan dalam aplikasi. Status memakai warna yang konsisten dan tetap terbaca tanpa mengandalkan warna saja, yaitu selalu disertai teks status.

## PWA dan lapangan
PWA dapat dipasang pada Windows dan telepon genggam, membuka layar penuh, dan menyimpan draf formulir serta antrean kirim sederhana saat koneksi terputus. Foto bukti, foto survei, dan koordinat GPS memakai izin kamera dan lokasi perangkat. Bila wawancara membuktikan petugas sering offline lama, aplikasi Android pendamping Flutter dibuat terbatas untuk tugas lapangan, memakai API yang sama.

## Aksesibilitas dan cetak
Ukuran sentuh cukup besar, fokus keyboard terlihat, label formulir terhubung ke kolomnya, dan pesan galat tidak hanya berupa warna. Kwitansi dan laporan memiliki templat cetak terpisah. Format, kop, dan ukuran kertas mengikuti dokumen resmi perusahaan setelah diterima, sebelum itu templat ditandai contoh menunggu validasi.
