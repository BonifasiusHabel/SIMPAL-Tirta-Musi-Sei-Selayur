# DESIGN.md - Rancangan Tampilan PWA Sistem Informasi IPAL

Status [ASUMSI RANCANGAN], divalidasi bersama petugas dan pembimbing.

## Prinsip
- Bahasa Indonesia dengan istilah kerja petugas IPAL. Label L2T2 dan L2T3 ditampilkan apa adanya sampai pengertian resminya dikonfirmasi, lalu diberi keterangan singkat pada tampilan.
- PWA responsif adalah platform utama untuk Windows, komputer kantor, dan telepon genggam. Tidak ada native Windows.
- Judul halaman besar dan jelas, angka dashboard lebih dominan daripada label pendukung, kartu disesuaikan isi teksnya.
- Teks gelap pada latar terang, kontras memenuhi WCAG AA (minimal 4,5:1), tombol utama mudah dijangkau pada layar kecil.
- Setiap daftar memiliki pencarian, saringan status dan periode, pengurutan, pembagian halaman, keadaan kosong, dan keadaan galat.
- Formulir memvalidasi isian dan pesan kesalahan menyebut kolom yang harus diperbaiki.
- Data pribadi tersamar bagi peran tanpa hak pada daftar, rincian, peta, dan ekspor.

## Design tokens & palet warna standar
Agar antarmuka konsisten di seluruh fase pembangunan oleh agent AI, gunakan token Tailwind/CSS berikut:
- **Latar utama:** `#F8FAFC` (`slate-50`), kartu `#FFFFFF` (`white`), batas tipis `#E2E8F0` (`slate-200`).
- **Teks utama:** `#0F172A` (`slate-900`), teks sekunder `#475569` (`slate-600`).
- **Warna primer (identitas air/Tirta Musi):** `#0369A1` (`sky-700`), hover `#075985` (`sky-800`), aksen lembut `#E0F2FE` (`sky-100`).
- **Tipografi:** Font sans-serif sistem/Inter; judul halaman `text-2xl font-semibold`, angka KPI dashboard `text-3xl font-bold tabular-nums`, label/tabel `text-sm`.

## Standar lencana status (selalu disertai teks, bukan warna saja)
| Kelompok status | Contoh nilai status | Gaya Tailwind |
|---|---|---|
| Netral / Draf | `DRAF`, `BARU`, `MENUNGGU`, `BELUM_DIPERIKSA`, `BELUM_DIPERBARUI` | `bg-slate-100 text-slate-700 border-slate-300` |
| Informasi / Proses | `TERVERIFIKASI`, `TERJADWAL`, `BERANGKAT`, `BERLANGSUNG`, `DIPROSES`, `DITUGASKAN`, `DIPERIKSA`, `TERCATAT` | `bg-sky-100 text-sky-800 border-sky-300` |
| Peringatan / Menunggu konfirmasi | `MENUNGGU_VALIDASI`, `SELESAI_MENUNGGU_KONFIRMASI`, `MENUNGGU_KONFIRMASI`, `PERLU_SURVEI`, `PERLU_PERBAIKAN`, `TERLAMBAT`, `JADWAL_ULANG`, `BELUM_BAYAR`, `PERAWATAN` | `bg-amber-100 text-amber-800 border-amber-300` |
| Sukses / Aktif | `SELESAI`, `DITERIMA`, `DISETUJUI`, `AKTIF`, `LUNAS`, `BAIK`, `NORMAL`, `SUDAH_DIPERBARUI`, `BERHASIL` | `bg-emerald-100 text-emerald-800 border-emerald-300` |
| Bahaya / Batal / Gangguan | `BATAL`, `DITOLAK`, `DARURAT`, `TINGGI`, `GANGGUAN`, `RUSAK`, `DI_LUAR_BATAS`, `HILANG`, `GAGAL`, `DIBUKA_KEMBALI` | `bg-rose-100 text-rose-800 border-rose-300` |

## Struktur navigasi
Menu tampil sesuai peran: Dashboard, Pelanggan, Layanan Lumpur Tinja, Limbah Pihak Ketiga, Survei, Keluhan, Aset dan SCADA, Peta Pipa dan Manhole, Laporan, Pengguna, Data Referensi, Audit Log, dan Pengaturan.
- **Desktop (≥1024px):** Sidebar kiri tetap + header atas (nama pengguna, peran, lonceng notifikasi, tombol keluar).
- **Mobile (<1024px):** Navigasi bawah (maksimal 4–5 menu inti peran) + tombol laci menu geser untuk menu lain. Untuk `PETUGAS_L2T` dan `SURVEYOR`, daftar tugas lapangan tampil paling atas.

## Halaman utama
| Halaman | Isi utama | Peran utama |
|---|---|---|
| Masuk | Nama pengguna, kata sandi, pesan galat jelas (termasuk info akun terkunci sementara) | Semua |
| Dashboard | Angka penyedotan, jadwal hari ini, keluhan terbuka, pembuangan pihak ketiga, ringkasan SCADA, grafik tren (dibangun bertahap per modul) | Semua sesuai hak |
| Pelanggan | Daftar, pencarian, rincian, riwayat survei, layanan, keluhan, penanda data tersamar | CS, Pengawas, Admin |
| Layanan Lumpur Tinja | Pengajuan, verifikasi, jadwal, tugas petugas, foto bukti, konfirmasi, pengingat berkala | CS, Pengawas, Petugas |
| Limbah Pihak Ketiga | Perusahaan, kendaraan, pencatatan pembuangan, hitung bayar dari konfigurasi resmi, kwitansi, rekap | Operator, Pengawas, Admin |
| Survei | Daftar tugas, formulir mobile, koordinat, foto, draf offline, pemeriksaan pengawas | Surveyor, Pengawas |
| Keluhan | Tiket, kategori, prioritas, penugasan, riwayat tindakan, konfirmasi tutup | CS, Petugas, Pengawas |
| Aset dan SCADA | Daftar aset SIMAS, gangguan, pemeliharaan, titik ukur & bacaan SCADA terakhir, peringatan data, catatan harian | Operator, Pengawas |
| Peta | MapLibre, lapisan pipa, manhole, pelanggan dan keluhan sesuai hak, pencarian kode dan wilayah | Semua sesuai hak |
| Laporan | Saringan periode, pratinjau, ekspor Excel dan PDF, keterangan pencetak | Pengawas, Pimpinan, Admin |
| Pengguna dan Referensi | Akun, peran, kategori, armada, wilayah, jenis limbah, konfigurasi tarif menunggu validasi, pengaturan sistem | Admin |
| Audit dan Cadangan | Audit log, pemantauan & antrean job pencadangan/uji pemulihan infrastruktur | Admin, Pengawas lihat |

## Komponen
Komponen shadcn/ui dan Tailwind CSS: tabel data, formulir (terintegrasi validasi Zod), dialog konfirmasi pembatalan beralasan, lencana status standar, kartu angka dashboard, grafik tren, pemilih tanggal, unggah foto dengan pratinjau (memuat gambar melalui `GET /api/attachments/{id}`), penampil peta MapLibre, dan pemberitahuan dalam aplikasi.

## PWA dan lapangan (strategi offline)
- PWA dapat dipasang pada Windows dan telepon genggam dan membuka layar penuh.
- **Penyimpanan offline memakai IndexedDB (`idb`)**, bukan `localStorage`, agar aman menyimpan draf formulir survei/tugas beserta berkas foto (`Blob`) hingga beberapa puluh megabita. Foto dikompresi di sisi klien (maks. lebar 1600px, JPEG/WebP) sebelum disimpan ke IndexedDB agar kuota penyimpanan ponsel terjaga.
- **Sinkronisasi tahan gagal (*resilient sync*):** Setiap draf lokal memiliki `clientDraftId` (UUID) sebagai kunci idempotensi agar pengiriman ulang parsial tidak menggandakan data di server. Pengiriman antrean dilakukan berurutan (unggah lampiran → kirim/perbarui entitas) dan memeriksa status autentikasi terlebih dahulu; bila sesi berakhir (`401`), sistem menampilkan dialog masuk ulang **tanpa menghapus draf lokal**.
- Antrean kirim menampilkan indikator status yang jelas di header/kartu: **Tersimpan lokal (offline)**, **Mengirim ulang...**, **Perlu masuk ulang**, atau **Gagal kirim (coba lagi)**.
- Foto bukti, foto survei, dan koordinat GPS memakai izin kamera dan lokasi perangkat.
- Bila wawancara membuktikan petugas sering offline lama, aplikasi Android pendamping Flutter dibuat terbatas untuk tugas lapangan memakai API yang sama.

## Aksesibilitas, laporan PDF, dan cetak kwitansi
- Ukuran sentuh minimal `44x44px` pada mobile, fokus keyboard terlihat, label formulir terhubung ke kolomnya, dan pesan galat tidak hanya berupa warna.
- **Laporan Excel & PDF:** Dihasilkan di **backend** melalui `GET /api/reports/{reportType}/export?format=xlsx|pdf` menggunakan **ExcelJS** dan **`pdfkit`** dengan periode, waktu cetak, dan nama pencetak.
- **Kwitansi:** Menggunakan halaman cetak HTML khusus dengan `@media print` yang memuat data dari `GET /api/receipts/{id}/print` (menandai `SALINAN` saat cetak ulang).
- Sebelum format resmi perusahaan diterima, semua templat cetak dan PDF mencantumkan watermark/label `CONTOH - MENUNGGU VALIDASI`.
