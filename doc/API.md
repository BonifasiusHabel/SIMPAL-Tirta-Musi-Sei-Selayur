# API.md - Kontrak Backend API Sistem Informasi IPAL

Backend API Next.js TypeScript di atas HTTPS. PWA dan aplikasi Android pendamping Flutter, bila dibuat, memakai API yang sama. Tidak ada akses langsung ke SQL Server dari klien. [ASUMSI RANCANGAN]

## Aturan umum
- Autentikasi sesi aman atau token yang diterbitkan server setelah masuk. Setiap endpoint memeriksa peran di server.
- Daftar data memakai parameter page, pageSize, search, sort, status, dateFrom, dan dateTo. Respons daftar berisi data, page, pageSize, totalItems, dan totalPages.
- Respons berhasil berisi data. Respons galat berisi code, message berbahasa Indonesia, dan details kolom bila ada.
- Kode status: 200 berhasil, 201 dibuat, 400 isian salah, 401 belum masuk, 403 tidak berhak, 404 tidak ditemukan, 409 bentrok jadwal atau data ganda, 422 aturan bisnis dilanggar, 500 galat server.
- Data pribadi tersamar pada respons bagi peran tanpa hak. Ekspor data pribadi tercatat pada audit log.
- Pembatalan memakai endpoint tindakan beralasan, bukan DELETE permanen.
- Unggah berkas memakai multipart form data, dibatasi jenis dan ukuran berkas, disimpan di storage server perusahaan.
- Impor memakai pratinjau, validasi baris, laporan kesalahan, lalu konfirmasi impor.
- Endpoint SCADA bersifat read-only untuk data bacaan. Tidak ada endpoint pengendalian pompa atau peralatan.

## Endpoint (92 endpoint)
| Metode | Path | Fungsi | Peran | FR |
|---|---|---|---|---|
| POST | `/api/auth/login` | Masuk sistem | Semua | FR-UMUM-01 |
| POST | `/api/auth/logout` | Keluar sistem | Semua | FR-UMUM-01 |
| GET | `/api/auth/me` | Profil dan peran pengguna masuk | Semua | FR-UMUM-02 |
| POST | `/api/auth/change-password` | Ganti kata sandi sendiri | Semua | FR-ADM-05 |
| GET | `/api/dashboard/summary` | Ringkasan dashboard per periode | Semua sesuai hak | FR-DASH-01 |
| GET | `/api/dashboard/schedules/today` | Jadwal penyedotan hari ini | Semua sesuai hak | FR-DASH-02 |
| GET | `/api/dashboard/trends` | Grafik tren layanan keluhan pembuangan | Pengawas Pimpinan Admin | FR-DASH-06 |
| GET | `/api/customers` | Daftar pelanggan | CS Pengawas Admin Operator lihat | FR-PLG-01 |
| POST | `/api/customers` | Tambah pelanggan atau calon pelanggan | CS Admin | FR-PLG-01 |
| GET | `/api/customers/{id}` | Rincian dan riwayat pelanggan | Sesuai hak, data pribadi tersamar | FR-PLG-05 |
| PATCH | `/api/customers/{id}` | Ubah pelanggan | CS Admin | FR-PLG-01 |
| POST | `/api/customers/{id}/deactivate` | Nonaktifkan pelanggan beralasan | CS Admin | FR-UMUM-05 |
| POST | `/api/customers/{id}/convert` | Calon pelanggan menjadi pelanggan | CS Pengawas | FR-PLG-06 |
| GET | `/api/customers/duplicates` | Periksa kemiripan pelanggan | CS Admin | FR-PLG-03 |
| GET | `/api/service-requests` | Daftar pengajuan penyedotan | CS Pengawas Petugas terbatas | FR-L2T-01 |
| POST | `/api/service-requests` | Catat pengajuan penyedotan | CS | FR-L2T-01 |
| GET | `/api/service-requests/{id}` | Rincian pengajuan | Sesuai hak | FR-L2T-01 |
| POST | `/api/service-requests/{id}/verify` | Verifikasi pengajuan | Pengawas | FR-L2T-02 |
| GET | `/api/desludging-schedules` | Daftar jadwal penyedotan | Pengawas Petugas CS | FR-L2T-03 |
| POST | `/api/desludging-schedules` | Buat jadwal armada dan petugas | Pengawas | FR-L2T-03 |
| PATCH | `/api/desludging-schedules/{id}/status` | Perbarui status pekerjaan dan bukti | Petugas Pengawas | FR-L2T-04 |
| POST | `/api/desludging-schedules/{id}/confirm` | Konfirmasi hasil penyedotan | Pengawas | FR-L2T-05 |
| POST | `/api/desludging-schedules/{id}/reschedule` | Jadwal ulang atau batal beralasan | Pengawas | FR-L2T-08 |
| GET | `/api/desludging-schedules/reminders` | Pengingat penyedotan berkala | Pengawas CS | FR-L2T-06 |
| GET | `/api/third-party-companies` | Daftar perusahaan pihak ketiga | Operator Pengawas Admin | FR-LPK-06 |
| POST | `/api/third-party-companies` | Tambah perusahaan pihak ketiga | Operator Admin | FR-LPK-06 |
| GET | `/api/third-party-companies/{id}/vehicles` | Daftar kendaraan perusahaan pihak ketiga | Operator Pengawas Admin | FR-LPK-06 |
| POST | `/api/third-party-companies/{id}/vehicles` | Tambah kendaraan perusahaan pihak ketiga | Operator Admin | FR-LPK-06 |
| PATCH | `/api/company-vehicles/{id}` | Ubah atau nonaktifkan kendaraan pihak ketiga | Operator Admin | FR-LPK-06 |
| GET | `/api/tariff-configs` | Daftar konfigurasi tarif dan pajak | Admin Pengawas Operator | FR-LPK-02 |
| POST | `/api/tariff-configs` | Tambah konfigurasi tarif menunggu validasi atau resmi | Admin | FR-LPK-02 |
| PATCH | `/api/tariff-configs/{id}` | Ubah status atau nilai tarif resmi | Admin | FR-LPK-02 |
| GET | `/api/waste-disposals` | Daftar pembuangan limbah | Operator Pengawas Admin | FR-LPK-01 |
| POST | `/api/waste-disposals` | Catat pembuangan dan hitung bayar | Operator | FR-LPK-02 |
| GET | `/api/waste-disposals/{id}` | Rincian pembuangan | Operator Pengawas Admin | FR-LPK-01 |
| POST | `/api/waste-disposals/{id}/cancel` | Batalkan transaksi beralasan | Operator dengan persetujuan Pengawas | FR-LPK-04 |
| POST | `/api/waste-disposals/{id}/receipt` | Terbitkan kwitansi | Operator | FR-LPK-03 |
| GET | `/api/receipts/{id}/print` | Data cetak kwitansi, cetak ulang sebagai salinan | Operator Pengawas Admin | FR-LPK-03 |
| GET | `/api/waste-disposals/recap` | Rekap harian dan bulanan | Operator Pengawas Pimpinan | FR-LPK-05 |
| GET | `/api/surveys` | Daftar survei | Surveyor terbatas Pengawas CS | FR-SRV-01 |
| POST | `/api/surveys` | Buat survei atau draf | Surveyor | FR-SRV-06 |
| GET | `/api/surveys/{id}` | Rincian survei | Sesuai hak | FR-SRV-02 |
| PATCH | `/api/surveys/{id}` | Perbarui survei | Surveyor Pengawas | FR-SRV-01 |
| POST | `/api/surveys/{id}/review` | Periksa survei dan tindak lanjut | Pengawas | FR-SRV-04 |
| POST | `/api/imports/mwater` | Impor data survei mWater | Admin Pengawas | FR-SRV-05 |
| GET | `/api/complaints` | Daftar tiket keluhan | CS Pengawas Petugas terbatas | FR-KLH-01 |
| POST | `/api/complaints` | Catat keluhan | CS | FR-KLH-01 |
| GET | `/api/complaints/{id}` | Rincian dan riwayat keluhan | Sesuai hak | FR-KLH-03 |
| POST | `/api/complaints/{id}/assign` | Tugaskan keluhan | CS Pengawas | FR-KLH-02 |
| POST | `/api/complaints/{id}/actions` | Catat tindakan dan status | Petugas CS Pengawas | FR-KLH-03 |
| POST | `/api/complaints/{id}/close` | Konfirmasi dan tutup keluhan | CS Pengawas | FR-KLH-04 |
| POST | `/api/complaints/{id}/reopen` | Buka kembali keluhan beralasan | CS Pengawas | FR-KLH-04 |
| GET | `/api/assets` | Daftar aset SIMAS | Operator Pengawas Admin | FR-AST-01 |
| GET | `/api/assets/{id}` | Rincian aset dan riwayat | Operator Pengawas Admin | FR-AST-02 |
| POST | `/api/assets/{id}/maintenance-logs` | Catat gangguan atau pemeliharaan | Operator | FR-AST-02 |
| POST | `/api/imports/simas` | Impor atau sinkron aset SIMAS | Admin Operator | FR-AST-01 |
| GET | `/api/scada/points` | Daftar titik ukur dan batas wajar SCADA | Operator Pengawas Admin | FR-AST-05 |
| POST | `/api/scada/points` | Tambah titik ukur SCADA | Operator Admin | FR-AST-05 |
| PATCH | `/api/scada/points/{id}` | Ubah parameter atau batas wajar titik ukur SCADA | Operator Admin | FR-AST-05 |
| GET | `/api/scada/readings/latest` | Bacaan SCADA terakhir | Operator Pengawas Pimpinan ringkas | FR-DASH-05 |
| GET | `/api/scada/readings` | Daftar bacaan SCADA per periode | Operator Pengawas | FR-AST-03 |
| POST | `/api/scada/imports` | Impor bacaan SCADA read-only | Adapter atau Admin | FR-AST-03 |
| GET | `/api/scada/alerts` | Peringatan data SCADA | Operator Pengawas | FR-AST-05 |
| GET | `/api/operational-notes` | Daftar catatan operasional harian | Operator Pengawas Pimpinan | FR-AST-06 |
| POST | `/api/operational-notes` | Catatan operasional harian | Operator | FR-AST-06 |
| GET | `/api/map/layers` | Lapisan peta pipa manhole pelanggan keluhan | Sesuai hak | FR-PETA-01 |
| GET | `/api/pipe-segments` | Daftar dan cari segmen pipa | Sesuai hak | FR-PETA-02 |
| GET | `/api/manholes` | Daftar dan cari manhole | Sesuai hak | FR-PETA-02 |
| GET | `/api/manholes/{id}` | Rincian manhole | Sesuai hak | FR-PETA-03 |
| PATCH | `/api/manholes/{id}` | Perbarui kondisi manhole | Petugas berhak Operator Pengawas | FR-PETA-03 |
| POST | `/api/imports/webgis` | Impor data WebGIS PTM | Admin | FR-PETA-01 |
| GET | `/api/reports/{reportType}` | Laporan per modul dan periode | Sesuai hak | FR-LAP-01 |
| GET | `/api/reports/{reportType}/export` | Ekspor Excel atau PDF | Sesuai hak | FR-LAP-02 |
| POST | `/api/imports/excel` | Impor Excel dengan pratinjau | Admin Pengawas | FR-LAP-01 |
| GET | `/api/imports/{id}/errors` | Laporan kesalahan impor | Admin Pengawas | FR-LAP-01 |
| GET | `/api/users` | Daftar pengguna | Admin | FR-ADM-01 |
| POST | `/api/users` | Buat pengguna | Admin | FR-ADM-01 |
| PATCH | `/api/users/{id}` | Ubah peran dan status pengguna | Admin | FR-ADM-01 |
| POST | `/api/users/{id}/reset-password` | Atur ulang kata sandi | Admin | FR-ADM-05 |
| GET | `/api/reference-data/{type}` | Data referensi | Semua sesuai hak | FR-ADM-02 |
| POST | `/api/reference-data/{type}` | Tambah data referensi | Admin | FR-ADM-02 |
| PATCH | `/api/reference-data/{type}/{id}` | Ubah atau nonaktifkan data referensi | Admin | FR-ADM-02 |
| GET | `/api/system-settings` | Daftar pengaturan sistem | Admin | FR-ADM-02 |
| PATCH | `/api/system-settings/{key}` | Ubah pengaturan sistem | Admin | FR-ADM-02 |
| GET | `/api/audit-logs` | Audit log | Admin Pengawas lihat | FR-ADM-03 |
| GET | `/api/notifications` | Pemberitahuan pengguna | Semua | FR-UMUM-06 |
| PATCH | `/api/notifications/{id}/read` | Tandai pemberitahuan sudah dibaca | Semua | FR-UMUM-06 |
| POST | `/api/attachments` | Unggah foto atau berkas | Sesuai hak entitas | FR-SRV-02 |
| GET | `/api/attachments/{id}` | Unduh atau pratinjau berkas terproteksi RBAC | Sesuai hak entitas | FR-SRV-02 |
| POST | `/api/backups` | Antrekan atau catat job pencadangan infrastruktur | Admin | FR-ADM-04 |
| GET | `/api/backups` | Riwayat pencadangan | Admin | FR-ADM-04 |
| POST | `/api/backups/{id}/restore` | Antrekan uji pemulihan cadangan pada lingkungan uji | Admin | FR-ADM-04 |

## Contoh respons daftar
```json
{"data":[],"page":1,"pageSize":20,"totalItems":0,"totalPages":0}
```

## Contoh respons galat
```json
{"code":"VALIDATION_ERROR","message":"Isian belum lengkap.","details":[{"field":"full_name","message":"Nama wajib diisi."}]}
```
