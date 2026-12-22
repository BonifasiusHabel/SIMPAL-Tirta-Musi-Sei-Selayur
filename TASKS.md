# TASKS.md - Backlog Eksekusi Sistem Informasi IPAL

Total 64 FR. Kerjakan per fase. Setiap tugas selesai bila fungsi, validasi, hak akses server, audit log, tampilan responsif, keadaan kosong dan galat, serta test case terkait lulus. Nilai tarif, periode, batas waktu, format resmi, dan parameter SCADA memakai konfigurasi menunggu validasi, tidak dikarang di kode.


## Fase 0 - Fondasi, keamanan, dan lingkungan

- [ ] FR-UMUM-01 (Wajib) Pengguna masuk dengan nama pengguna dan kata sandi perorangan, dan keluar dari sistem. Definisi selesai: Akun tidak terdaftar dan kata sandi salah ditolak; pengguna yang sudah keluar tidak dapat membuka halaman internal.
- [ ] FR-UMUM-02 (Wajib) Menu dan tombol tampil sesuai peran pengguna yang sedang masuk. Definisi selesai: Pengguna tidak melihat dan tidak dapat membuka fungsi di luar hak akses perannya, termasuk melalui alamat halaman langsung.
- [ ] FR-UMUM-03 (Wajib) Setiap daftar data menyediakan pencarian kata kunci, penyaringan, pengurutan, dan pembagian halaman. Definisi selesai: Petugas dapat menemukan data berdasarkan kata kunci dan saringan status serta periode tanpa memuat seluruh data sekaligus.
- [ ] FR-UMUM-04 (Wajib) Formulir memvalidasi isian wajib, format tanggal, format angka, dan pilihan dari data referensi. Definisi selesai: Data tidak lengkap atau berformat salah ditolak dengan pesan kesalahan berbahasa Indonesia yang menyebut kolom bermasalah.
- [ ] FR-UMUM-05 (Penting) Penghapusan data operasional dilakukan dengan penonaktifan atau pembatalan beralasan, bukan penghapusan permanen. Definisi selesai: Data yang dibatalkan tetap dapat ditelusuri beserta alasan dan pelakunya pada audit log.
- [ ] FR-ADM-01 (Wajib) Admin membuat, mengubah, menonaktifkan akun pengguna, dan menetapkan peran setiap akun. Definisi selesai: Akun nonaktif tidak dapat masuk dan perubahan peran langsung berlaku pada akses berikutnya.
- [ ] FR-ADM-02 (Wajib) Admin mengelola data referensi, seperti kategori keluhan, jenis limbah, armada, dan wilayah layanan. Definisi selesai: Data referensi baru langsung dapat dipilih pada formulir terkait.
- [ ] FR-ADM-03 (Wajib) Sistem mencatat audit log untuk masuk sistem, penambahan, perubahan, pembatalan data, dan ekspor data pribadi. Definisi selesai: Audit log menampilkan pelaku, waktu, data yang diubah, serta nilai sebelum dan sesudah perubahan.
- [ ] FR-ADM-05 (Wajib) Pengguna dapat mengganti kata sandinya sendiri dan admin dapat mengatur ulang kata sandi pengguna. Definisi selesai: Kata sandi lama tidak berlaku lagi setelah diganti atau diatur ulang.

## Fase 1 - Dashboard dan data induk pelanggan

- [ ] FR-DASH-01 (Wajib) Dashboard menampilkan jumlah penyedotan selesai dan belum selesai pada periode terpilih. Definisi selesai: Angka dashboard sama dengan jumlah data layanan lumpur tinja pada periode dan status yang sama.
- [ ] FR-DASH-02 (Wajib) Dashboard menampilkan jadwal penyedotan hari ini dan jadwal terdekat berikutnya. Definisi selesai: Jadwal yang tampil sama dengan data penjadwalan dan dapat dibuka menuju rincian tugas.
- [ ] FR-DASH-03 (Wajib) Dashboard menampilkan jumlah keluhan terbuka menurut kategori dan prioritas. Definisi selesai: Angka keluhan sama dengan data tiket yang berstatus belum selesai.
- [ ] FR-DASH-04 (Penting) Dashboard menampilkan jumlah dan volume pembuangan limbah pihak ketiga serta penerimaan kwitansi pada periode terpilih. Definisi selesai: Angka sama dengan rekap modul limbah pihak ketiga pada periode yang sama.
- [ ] FR-DASH-06 (Pelengkap) Dashboard menyediakan grafik tren per periode untuk layanan, keluhan, dan pembuangan pihak ketiga. Definisi selesai: Grafik berubah mengikuti saringan periode dan datanya dapat ditelusuri ke daftar rincian.
- [ ] FR-PLG-01 (Wajib) Petugas berhak dapat menambah, mengubah, dan menonaktifkan data pelanggan dan calon pelanggan. Definisi selesai: Perubahan tersimpan, tampil pada pencarian, dan tercatat pada audit log.
- [ ] FR-PLG-02 (Wajib) Data pelanggan memuat identitas, alamat, koordinat lokasi, status berlangganan, dan jenis layanan. Definisi selesai: Kolom wajib tidak dapat dikosongkan dan koordinat dapat ditampilkan pada peta.
- [ ] FR-PLG-03 (Penting) Sistem memeriksa kemiripan data untuk mencegah pelanggan ganda berdasarkan identitas, nomor telepon, dan alamat. Definisi selesai: Saat data mirip ditemukan, sistem menampilkan peringatan dan daftar data yang mirip sebelum penyimpanan dilanjutkan.
- [ ] FR-PLG-04 (Wajib) Nomor identitas dan nomor telepon hanya tampil bagi peran berhak dan disamarkan bagi peran lain. Definisi selesai: Pengguna tanpa hak hanya melihat data tersamar pada daftar, rincian, dan hasil ekspor.
- [ ] FR-PLG-05 (Penting) Halaman rincian pelanggan menampilkan riwayat survei, layanan lumpur tinja, dan keluhan pelanggan tersebut. Definisi selesai: Riwayat yang tampil sama dengan data pada modul survei, layanan, dan keluhan.
- [ ] FR-PLG-06 (Penting) Calon pelanggan hasil survei dapat diubah statusnya menjadi pelanggan tanpa mengisi ulang data. Definisi selesai: Data calon pelanggan berpindah status dan riwayat surveinya tetap terhubung.
- [ ] FR-UMUM-06 (Penting) Sistem menampilkan pemberitahuan di dalam aplikasi untuk tugas baru, perubahan status, dan jadwal yang mendekati tenggat. Definisi selesai: Pengguna terkait menerima pemberitahuan dan dapat membukanya menuju data yang bersangkutan.

## Fase 2 - Layanan lumpur tinja L2T2 dan L2T3

- [ ] FR-L2T-01 (Wajib) Customer service mencatat pengajuan penyedotan yang terhubung ke data induk pelanggan. Definisi selesai: Pengajuan tersimpan dengan nomor pengajuan dan status awal yang jelas.
- [ ] FR-L2T-02 (Wajib) Pengawas memverifikasi pengajuan dan dapat menyetujui, menolak, atau meminta survei terlebih dahulu. Definisi selesai: Keputusan verifikasi beserta catatan tersimpan dan status pengajuan berubah mengikuti keputusan.
- [ ] FR-L2T-03 (Wajib) Pengawas menjadwalkan penyedotan dengan menetapkan tanggal, armada, dan petugas pelaksana. Definisi selesai: Sistem menolak jadwal yang bentrok untuk armada atau petugas yang sama pada waktu yang sama.
- [ ] FR-L2T-04 (Wajib) Petugas lapangan melihat daftar tugasnya, memperbarui status pekerjaan, dan mengunggah foto bukti penyedotan. Definisi selesai: Status dan foto bukti tersimpan dan tampil pada rincian layanan serta riwayat pelanggan.
- [ ] FR-L2T-05 (Penting) Pengawas mengonfirmasi hasil penyedotan sebelum layanan dinyatakan selesai. Definisi selesai: Layanan hanya berstatus selesai setelah konfirmasi pengawas, dan penolakan konfirmasi mengembalikan status beserta alasannya.
- [ ] FR-L2T-06 (Penting) Sistem menghitung jadwal penyedotan berkala berikutnya dan mengingatkan petugas sebelum tenggat. Definisi selesai: Pelanggan yang mendekati jadwal berkala tampil pada daftar pengingat sesuai aturan periode yang ditetapkan narasumber.
- [ ] FR-L2T-07 (Wajib) Sistem membedakan layanan L2T2 dan L2T3 sesuai pengertian resmi yang dikonfirmasi narasumber. Definisi selesai: Setiap pengajuan tercatat jenis layanannya dan laporan dapat dipisahkan menurut jenis tersebut.
- [ ] FR-L2T-08 (Penting) Petugas dapat mencatat pembatalan atau penjadwalan ulang beserta alasannya. Definisi selesai: Riwayat perubahan jadwal dan alasan pembatalan dapat ditelusuri pada rincian layanan.

## Fase 3 - Limbah pihak ketiga dan kwitansi

- [ ] FR-LPK-01 (Wajib) Operator mencatat pembuangan limbah yang memuat perusahaan, kendaraan, asal limbah, jenis limbah, dan kapasitas atau volume. Definisi selesai: Catatan pembuangan tersimpan dengan nomor transaksi dan waktu pencatatan.
- [ ] FR-LPK-02 (Wajib) Sistem menghitung jumlah bayar dari tarif dasar dan pajak yang berlaku menurut ketentuan perusahaan. Definisi selesai: Hasil hitung sama dengan perhitungan manual memakai tarif resmi yang ditetapkan narasumber; tarif tidak diubah petugas pencatat.
- [ ] FR-LPK-03 (Wajib) Sistem menerbitkan dan mencetak kwitansi bernomor urut untuk setiap pembuangan yang dibayar. Definisi selesai: Nomor kwitansi tidak ganda, isi kwitansi sama dengan data transaksi, dan cetak ulang ditandai sebagai salinan.
- [ ] FR-LPK-04 (Penting) Pembatalan transaksi dan kwitansi wajib disertai alasan dan persetujuan pengawas. Definisi selesai: Transaksi batal tidak masuk rekap penerimaan dan riwayat pembatalannya tercatat pada audit log.
- [ ] FR-LPK-05 (Wajib) Sistem menyediakan rekap penerimaan harian dan laporan per bulan menurut perusahaan dan jenis limbah. Definisi selesai: Total rekap sama dengan jumlah transaksi sah pada periode yang sama.
- [ ] FR-LPK-06 (Penting) Data perusahaan pihak ketiga dan kendaraannya dikelola sebagai data referensi. Definisi selesai: Perusahaan dan kendaraan yang sudah terdaftar dapat dipilih tanpa mengetik ulang.

## Fase 4 - Survei dan keluhan

- [ ] FR-SRV-01 (Wajib) Surveyor mengisi formulir survei calon pelanggan dari telepon genggam, termasuk data rumah dan tangki septik. Definisi selesai: Formulir dapat diisi dan disimpan dari peramban telepon genggam tanpa tampilan terpotong.
- [ ] FR-SRV-02 (Wajib) Formulir survei mencatat koordinat lokasi dan foto kondisi tangki septik serta lingkungan rumah. Definisi selesai: Koordinat dan foto tersimpan dan tampil pada rincian hasil survei.
- [ ] FR-SRV-03 (Wajib) Hasil survei mencatat kesediaan berlangganan dan status tindak lanjut calon pelanggan. Definisi selesai: Calon pelanggan yang bersedia dapat dilanjutkan menjadi pelanggan melalui FR-PLG-06.
- [ ] FR-SRV-04 (Penting) Pengawas memeriksa hasil survei dan menetapkan tindak lanjut, termasuk penugasan survei ulang. Definisi selesai: Keputusan pemeriksaan dan penugasan survei ulang tercatat beserta pelakunya.
- [ ] FR-SRV-05 (Penting) Data survei lama dari mWater dapat diimpor dan dipetakan ke formulir survei sistem. Definisi selesai: Data hasil impor tampil pada daftar survei dan jumlahnya sama dengan jumlah data sumber yang sah.
- [ ] FR-SRV-06 (Pelengkap) Surveyor dapat menyimpan draf survei dan melanjutkannya sebelum dikirim. Definisi selesai: Draf yang belum dikirim tidak tampil sebagai hasil survei final bagi pengawas.
- [ ] FR-KLH-01 (Wajib) Customer service mencatat keluhan yang terhubung ke data pelanggan, termasuk kanal masuk, kategori, dan isi keluhan. Definisi selesai: Keluhan tersimpan dengan nomor tiket dan status awal terbuka.
- [ ] FR-KLH-02 (Wajib) Keluhan diberi prioritas dan ditugaskan kepada petugas atau unit penanggung jawab. Definisi selesai: Petugas yang ditugaskan menerima pemberitahuan dan melihat tiket pada daftar tugasnya.
- [ ] FR-KLH-03 (Wajib) Petugas memperbarui status penanganan, mencatat tindakan, dan mengunggah foto penyelesaian. Definisi selesai: Riwayat status dan tindakan tampil berurutan pada rincian tiket.
- [ ] FR-KLH-04 (Penting) Keluhan hanya ditutup setelah penyelesaian dikonfirmasi customer service atau pengawas. Definisi selesai: Tiket yang belum dikonfirmasi tidak dapat berstatus selesai, dan pembukaan kembali tiket tercatat alasannya.
- [ ] FR-KLH-05 (Penting) Sistem menghitung waktu penyelesaian setiap tiket dan menandai tiket yang melewati batas waktu layanan. Definisi selesai: Tiket melewati batas tampil pada dashboard dan laporan sesuai batas waktu yang ditetapkan narasumber.
- [ ] FR-KLH-06 (Pelengkap) Kategori keluhan dikelola sebagai data referensi yang dapat disesuaikan admin. Definisi selesai: Kategori baru langsung dapat dipilih pada pencatatan keluhan berikutnya.

## Fase 5 - Aset, SCADA, peta, dan manhole

- [ ] FR-AST-01 (Wajib) Sistem menampilkan data aset IPAL dan stasiun pompa yang terhubung atau tersinkron dengan SIMAS. Definisi selesai: Data aset yang tampil sama dengan data SIMAS terakhir yang diterima dan waktu sinkronisasinya tampil jelas.
- [ ] FR-AST-02 (Wajib) Operator mencatat riwayat gangguan dan pemeliharaan setiap aset. Definisi selesai: Riwayat gangguan dan pemeliharaan tampil berurutan pada rincian aset.
- [ ] FR-AST-03 (Wajib) Sistem menerima data SCADA melalui cara yang disepakati dengan pengelola SCADA, tanpa penyalinan manual ke laporan. Definisi selesai: Data SCADA yang diterima tersimpan beserta waktu datanya dan siap dipakai laporan operasional.
- [ ] FR-AST-04 (Wajib) Sistem menghasilkan laporan operasional harian dan bulanan dari data SCADA secara otomatis. Definisi selesai: Laporan yang dihasilkan sama dengan perhitungan dari data SCADA tersimpan dan tidak memerlukan penyalinan manual.
- [ ] FR-AST-05 (Penting) Sistem menandai data SCADA yang hilang, terlambat, atau di luar batas wajar menurut ketentuan operator. Definisi selesai: Data bermasalah tampil pada daftar peringatan dan tidak diam-diam masuk laporan sebagai data normal.
- [ ] FR-AST-06 (Penting) Operator dapat mencatat catatan operasional harian yang melengkapi data SCADA pada laporan. Definisi selesai: Catatan harian tampil pada laporan tanggal yang sama.
- [ ] FR-PETA-01 (Wajib) Sistem menampilkan atau menautkan peta jaringan pipa dan manhole dari WebGIS PTM. Definisi selesai: Petugas dapat membuka peta jaringan dari dalam sistem tanpa masuk ulang apabila cara integrasi memungkinkan.
- [ ] FR-PETA-02 (Penting) Petugas dapat mencari pipa dan manhole berdasarkan kode, wilayah, dan status kondisi. Definisi selesai: Hasil pencarian menampilkan data jaringan yang sesuai dan lokasinya pada peta.
- [ ] FR-PETA-03 (Wajib) Petugas berhak memperbarui data manhole, termasuk kondisi, foto, dan riwayat perbaikan. Definisi selesai: Pembaruan data manhole tersimpan beserta pelaku dan waktunya, dan status pembaruannya dapat dipantau.
- [ ] FR-PETA-04 (Pelengkap) Data pelanggan dan keluhan dapat ditampilkan sebagai lapisan informasi tambahan pada peta sesuai hak akses. Definisi selesai: Lapisan tambahan hanya tampil bagi peran berhak dan data pribadi tetap tersamar.
- [ ] FR-PETA-05 (Penting) Sistem mencatat riwayat perubahan data jaringan yang dilakukan melalui sistem ini. Definisi selesai: Setiap perubahan data manhole dapat ditelusuri pada audit log.
- [ ] FR-DASH-05 (Penting) Dashboard menampilkan ringkasan data SCADA terakhir dan status gangguan aset yang masih terbuka. Definisi selesai: Nilai ringkasan sama dengan data SCADA terakhir yang masuk dan waktu datanya tampil jelas.

## Fase 6 - Laporan, impor, migrasi, UAT, dan serah terima

- [ ] FR-LAP-01 (Wajib) Setiap modul menyediakan laporan harian, mingguan, dan bulanan dengan saringan periode dan status. Definisi selesai: Isi laporan sama dengan data modul pada saringan yang sama.
- [ ] FR-LAP-02 (Wajib) Laporan dapat diekspor ke berkas Excel dan PDF dengan kop dan format yang disepakati perusahaan. Definisi selesai: Berkas hasil ekspor terbuka dengan benar dan isinya sama dengan laporan pada layar.
- [ ] FR-LAP-03 (Wajib) Ekspor data mengikuti hak akses, sehingga data pribadi tersamar bagi peran tanpa hak. Definisi selesai: Berkas ekspor pengguna tanpa hak tidak memuat nomor identitas dan nomor telepon utuh.
- [ ] FR-LAP-04 (Penting) Setiap laporan mencantumkan periode, waktu pencetakan, dan nama pengguna pencetak. Definisi selesai: Ketiga keterangan tersebut tampil pada laporan layar, PDF, dan hasil cetak.
- [ ] FR-ADM-04 (Wajib) Admin menjalankan pencadangan basis data dan berkas unggahan, serta memulihkannya pada lingkungan uji. Definisi selesai: Hasil pencadangan dapat dipulihkan dan data hasil pemulihan sama dengan data saat pencadangan.

## Tugas pendukung lintas fase
- [ ] Siapkan lingkungan pengembangan dan uji dengan SQL Server, variabel lingkungan dari .env.example, dan seed DATA CONTOH.
- [ ] Siapkan migrasi Prisma dan DDL SQL Server yang selaras dengan DATABASE.md.
- [ ] Siapkan impor Excel, mWater, SIMAS, SCADA, dan WebGIS PTM dengan pratinjau dan laporan kesalahan baris.
- [ ] Siapkan pencadangan basis data dan berkas, lalu uji pemulihan pada lingkungan uji.
- [ ] Siapkan panduan pengguna per peran, dokumentasi teknis, pelatihan, dan berita acara serah terima.
- [ ] Setelah wawancara, revisi SRS, PRD, DATABASE, API, DESIGN, konfigurasi, dan test case sesuai VALIDASI-WAWANCARA.md.
