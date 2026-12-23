# DESIGN.md - Rancangan Tampilan & Sistem Desain PWA SIMPAL

Status [ASUMSI RANCANGAN], divalidasi bersama petugas dan pembimbing.
Sumber token master & panduan visual rinci: **`design-system/simpal-tirta-musi/MASTER.md`** (`tokens.css`, `tokens.json`) serta skill workspace `.agents/skills/ui-ux-pro-max`, `.agents/skills/ui-styling`, dan `.agents/skills/awesome-shadcn-simpal`.

## Arah Visual: Executive Water-Utility Command Center
SIMPAL **tidak boleh** tampil seperti templat formulir putih polos di atas latar abu-abu datar. Seluruh halaman wajib menerapkan hierarki visual operasional modern khas utilitas air **Perumda Tirta Musi**:
- **Kontras permukaan berlapis:** Sidebar desktop bernuansa **Deep Navy (`#0B192C`)** yang tegas memisahkan navigasi dari ruang kerja terang (`#F1F5F9`) berisi kartu putih (`#FFFFFF`) beralur elevasi halus (`rounded-xl`, `border-slate-200/90`).
- **Tipografi dimuat nyata via `next/font/google` di `src/app/layout.tsx`** (dilarang jatuh ke font bawaan OS tanpa pemuatan font):
  - **Heading (`--font-heading`):** `Plus Jakarta Sans` (`font-bold tracking-tight`)
  - **Body (`--font-sans`):** `Inter` (`text-sm leading-relaxed`)
  - **Angka KPI, Kode Dokumen, Rupiah, Koordinat & SCADA (`--font-mono`):** `JetBrains Mono` (`font-mono tabular-nums`)
- **Ikonografi konsisten:** Hanya menggunakan SVG dari `lucide-react` (`strokeWidth={1.75}`), **dilarang** memakai emoji sebagai ikon antarmuka.
- **Bahasa & istilah:** Bahasa Indonesia sesuai istilah kerja petugas IPAL; label L2T2 dan L2T3 ditampilkan apa adanya sampai pengertian resminya dikonfirmasi.

## Design Tokens & Palet Warna Standar
Selaras penuh dengan `design-system/simpal-tirta-musi/tokens.css`:
- **Sidebar / Brand Hero:** `#0B192C` (*Brand Navy*), aktif/hover `#132A46`, indikator aktif `sky-400`.
- **Warna Primer (Tirta Musi Blue):** `#0369A1` (`sky-700`), hover `#075985` (`sky-800`), permukaan lembut `#E0F2FE` (`sky-100`).
- **Warna Sekunder (Aquatic Teal):** `#0F766E` (`teal-700`) untuk aksen SCADA normal & utilitas operasional.
- **Ruang Kerja & Kartu:** Kanvas `#F1F5F9` (`slate-100`), kartu `#FFFFFF`, permukaan halus `#F8FAFC` (`slate-50`), batas `#E2E8F0` (`slate-200`).
- **Teks:** Utama `#0F172A` (`slate-900`, kontras >15:1), sekunder `#475569` (`slate-600`, kontras >6,5:1).

## Standar Lencana Status (Selalu Disertai Teks, Bukan Warna Saja)
| Kelompok status | Contoh nilai status | Gaya Tailwind |
|---|---|---|
| Netral / Draf | `DRAF`, `BARU`, `MENUNGGU`, `BELUM_DIPERIKSA`, `BELUM_DIPERBARUI` | `bg-slate-100 text-slate-700 border-slate-300` |
| Informasi / Proses | `TERVERIFIKASI`, `TERJADWAL`, `BERANGKAT`, `BERLANGSUNG`, `DIPROSES`, `DITUGASKAN`, `DIPERIKSA`, `TERCATAT`, `DIANTREKAN` | `bg-sky-100 text-sky-800 border-sky-300` |
| Peringatan / Menunggu konfirmasi | `MENUNGGU_VALIDASI`, `SELESAI_MENUNGGU_KONFIRMASI`, `MENUNGGU_KONFIRMASI`, `PERLU_SURVEI`, `PERLU_PERBAIKAN`, `TERLAMBAT`, `JADWAL_ULANG`, `BELUM_BAYAR`, `PERAWATAN` | `bg-amber-100 text-amber-800 border-amber-300` |
| Sukses / Aktif | `SELESAI`, `DITERIMA`, `DISETUJUI`, `AKTIF`, `LUNAS`, `BAIK`, `NORMAL`, `SUDAH_DIPERBARUI`, `BERHASIL` | `bg-emerald-100 text-emerald-800 border-emerald-300` |
| Bahaya / Batal / Gangguan | `BATAL`, `DITOLAK`, `DARURAT`, `TINGGI`, `GANGGUAN`, `RUSAK`, `DI_LUAR_BATAS`, `HILANG`, `GAGAL`, `DIBUKA_KEMBALI` | `bg-rose-100 text-rose-800 border-rose-300` |

## Pola Tata Letak Utama
1. **Halaman Masuk (`/login`) — Split-Screen Editorial:**
   - Desktop (`lg:grid-cols-12`): 7 kolom kiri panel brand Perumda Tirta Musi bergradien air gelap (`from-[#081629] via-[#0C2947] to-[#0369A1]`) dengan pola SVG kontur/grid halus, judul besar, dan 3 sorotan sistem (6 area terpadu, RBAC & audit log, SCADA read-only). 5 kolom kanan kartu formulir masuk yang bersih dan tegas.
   - Mobile: Banner brand ringkas di atas kartu masuk.
2. **App Shell Internal (`src/app/(app)/layout.tsx`):**
   - **Desktop (`≥1024px`):** Sidebar kiri tetap `#0B192C` (`w-64`, menu terkelompok sesuai peran) + header atas lengket (`h-16 bg-white/95 backdrop-blur border-b`) memuat *breadcrumb*, nama pengguna, lencana peran, lonceng notifikasi berangka, dan menu akun.
   - **Mobile (`<1024px`):** Header ringkas + laci menu geser (`Sheet`) + navigasi bawah tetap (4–5 menu inti peran, target sentuh ≥44×44px). Untuk `PETUGAS_L2T` dan `SURVEYOR`, daftar tugas lapangan tampil paling atas.
3. **Anatomi Setiap Halaman Modul:**
   - **Header Halaman:** Breadcrumb + Judul `Plus Jakarta Sans` + subjudul singkat + tombol aksi utama di kanan.
   - **Strip KPI / Ringkasan:** 3–4 kartu angka monospasi (`font-mono tabular-nums`) berikon latar lembut (`bg-sky-50 text-sky-700`).
   - **Permukaan Data Utama:** `DataTable` (`@tanstack/react-table` + shadcn `Table`) dengan toolbar pencarian, saringan status & periode, *skeleton loader*, *empty state* berikon + tombol CTA, dan *error state* dengan tombol muat ulang.

## Halaman Utama
| Halaman | Isi utama | Peran utama |
|---|---|---|
| Masuk (`/login`) | Split-screen editorial, nama pengguna, kata sandi, galat & status akun terkunci | Semua |
| Dashboard (`/dashboard`) | Bento KPI penyedotan, jadwal hari ini, keluhan terbuka, limbah pihak ketiga, ringkasan SCADA, grafik tren Recharts | Semua sesuai hak |
| Pelanggan (`/pelanggan`) | Daftar, pencarian, deteksi duplikat, rincian 3 tab riwayat, penanda data tersamar | CS, Pengawas, Admin |
| Layanan Lumpur Tinja (`/layanan-lumpur-tinja`) | Pengajuan, verifikasi, jadwal anti-bentrok, tugas petugas, foto bukti, konfirmasi, pengingat berkala | CS, Pengawas, Petugas |
| Limbah Pihak Ketiga (`/limbah-pihak-ketiga`) | Perusahaan, kendaraan, pembuangan, hitung bayar `BigInt` dari tarif resmi, kwitansi cetak, rekap | Operator, Pengawas, Admin |
| Survei (`/survei`) | Daftar tugas, formulir mobile-first, GPS, foto kamera, draf offline IndexedDB, pemeriksaan pengawas | Surveyor, Pengawas |
| Keluhan (`/keluhan`) | Tiket, kategori, prioritas, penugasan, timeline tindakan, foto penyelesaian, konfirmasi tutup | CS, Petugas, Pengawas |
| Aset dan SCADA (`/aset-scada`) | Aset SIMAS, gangguan/pemeliharaan, titik ukur & bacaan SCADA, grafik Recharts, peringatan, catatan harian | Operator, Pengawas |
| Peta (`/peta`) | MapLibre penuh layar, panel lapisan solid (tanpa glass berat di atas peta), pencarian pipa/manhole, drawer pembaruan | Semua sesuai hak |
| Laporan (`/laporan`) | Saringan periode, pratinjau tabel, ekspor Excel (ExcelJS) dan PDF (`pdfkit`), keterangan pencetak | Pengawas, Pimpinan, Admin |
| Pengguna & Referensi (`/pengguna`, `/referensi`, `/pengaturan`) | Akun, peran, kategori, armada, wilayah, jenis limbah, konfigurasi tarif, pengaturan sistem | Admin |
| Audit & Cadangan (`/audit-log`, `/cadangan`) | Timeline audit log, status antrean & riwayat job pencadangan/pemulihan (`backup_logs`) | Admin, Pengawas lihat |

## Pustaka & Komponen UI Standar
- **Primitif:** shadcn/ui (Radix UI + Tailwind CSS): `Button`, `Input`, `Label`, `Card`, `Badge`, `Alert`, `Dialog`, `Sheet`, `Tabs`, `Select`, `Popover`, `Table`, `Skeleton`, `Tooltip`, `DropdownMenu`, `Separator`.
- **Tabel Data:** `@tanstack/react-table` + komponen reusable `DataTable` dengan *server-side pagination/sorting/filtering*.
- **Grafik & Tren:** `recharts` (responsif, tooltip jelas, warna ramah buta warna, label teks selalu tampil).
- **Notifikasi Umpan Balik:** `sonner` (*toast* sukses/peringatan/galat).
- **Riwayat & Konfirmasi:** Komponen *timeline* vertikal untuk riwayat keluhan/manhole/audit, dan dialog konfirmasi pembatalan beralasan (wajib alasan ≥5 karakter).
- **Media:** Unggah foto dengan pratinjau yang memuat gambar **hanya** melalui `GET /api/attachments/{id}`.

## PWA dan Lapangan (Strategi Offline)
- PWA dapat dipasang pada Windows dan telepon genggam dalam tampilan layar penuh.
- **Penyimpanan offline memakai IndexedDB (`idb`)**, bukan `localStorage`, untuk menyimpan draf formulir survei/tugas beserta foto (`Blob`).
- Setiap draf membawa **`clientDraftId` (UUID)** yang dikirim sebagai kunci idempoten agar *retry* setelah gangguan koneksi atau sesi habis (`401` → login ulang) tidak menggandakan data di server.
- Antrean kirim menampilkan lencana status jelas: **Tersimpan lokal (offline)**, **Mengirim ulang...**, atau **Gagal kirim (coba lagi)** (termasuk penanda perlu masuk ulang bila `401`).
- Bila wawancara membuktikan petugas sering offline lama, aplikasi Android pendamping Flutter dibuat terbatas untuk tugas lapangan memakai API yang sama.

## Aksesibilitas, Laporan PDF, dan Cetak Kwitansi
- Target sentuh minimal `44×44px` pada mobile, `cursor-pointer` pada semua elemen klik, fokus keyboard (`focus-visible:ring-2`) selalu terlihat, `prefers-reduced-motion` dihormati, tanpa scroll horizontal pada lebar `375px`/`390px`.
- **Laporan Excel & PDF:** Dihasilkan di backend melalui `GET /api/reports/{reportType}/export?format=xlsx|pdf` menggunakan **ExcelJS** dan **`pdfkit`** dengan periode, waktu cetak (WIB), dan nama pencetak.
- **Kwitansi:** Halaman cetak HTML khusus `@media print` dari `GET /api/receipts/{id}/print` (stempel `SALINAN` saat cetak ulang).
- Sebelum format resmi perusahaan diterima, semua templat cetak dan PDF mencantumkan label `CONTOH - MENUNGGU VALIDASI`.
