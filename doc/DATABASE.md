# DATABASE.md - Rancangan Basis Data Sistem Informasi IPAL

Basis data Microsoft SQL Server. Prisma ORM menangani tabel relasional. Kolom spasial geography ditangani query SQL khusus karena Prisma tidak memetakan tipe spasial SQL Server secara langsung. Data peta dipertukarkan sebagai GeoJSON atau WKT. [ASUMSI RANCANGAN]

## Aturan umum
- Kunci utama UUID, pada SQL Server bertipe `uniqueidentifier` dengan default `NEWSEQUENTIALID()` (`@default(dbgenerated("NEWSEQUENTIALID()"))` di Prisma) untuk mencegah fragmentasi *clustered index* pada tabel bervolume tinggi seperti `scada_readings` dan `audit_logs`.
- Panjang kolom teks proporsional: `nvarchar(50)` untuk enum/status/peran/flag/plat, `nvarchar(100)` untuk kode dokumen/username/NIK/telepon/IP/MIME, `nvarchar(255)` untuk nama/email/path berkas, dan `nvarchar(max)` untuk catatan/alamat/JSON panjang.
- Nama tabel dan kolom snake_case. Nama model Prisma PascalCase dengan @@map ke nama tabel.
- Waktu disimpan sebagai datetime2 dan ditampilkan dalam zona waktu Indonesia bagian barat.
- Uang rupiah disimpan bigint atau decimal tetap. Volume memakai decimal(18,4) dan koordinat latitude/longitude memakai decimal(10,7) untuk akurasi tingkat sub-meter.
- Soft delete memakai is_active atau status BATAL beserta alasan. Tidak ada hapus permanen data operasional.
- created_at, updated_at, created_by, dan updated_by dicatat pada tabel operasional utama.
- Audit log pada tabel audit_logs tidak dapat diubah atau dihapus pengguna biasa.
- Nomor dokumen seperti customer_code, request_code, schedule_code, transaction_code, receipt_number, dan ticket_code unik dan tidak dipakai ulang.
- Indeks dibuat pada kolom pencarian, status, tanggal, dan kunci asing yang sering disaring.

## ERD tekstual
```mermaid
erDiagram
    users ||--o{ user_sessions : sesi
    users ||--o{ customers : membuat
    service_areas ||--o{ customers : wilayah
    customers ||--o{ customer_surveys : disurvei
    customers ||--o{ service_requests : mengajukan
    customers ||--o{ complaints : mengeluh
    service_requests ||--o{ desludging_schedules : dijadwalkan
    vehicle_fleets ||--o{ desludging_schedules : armada
    desludging_schedules ||--o{ schedule_officers : petugas
    users ||--o{ schedule_officers : ditugaskan
    third_party_companies ||--o{ company_vehicles : kendaraan
    third_party_companies ||--o{ waste_disposals : membuang
    company_vehicles ||--o{ waste_disposals : mengangkut
    waste_types ||--o{ waste_disposals : jenis
    tariff_configs ||--o{ waste_disposals : tarif
    waste_disposals ||--|| receipts : kwitansi
    complaint_categories ||--o{ complaints : kategori
    complaints ||--o{ complaint_actions : riwayat
    assets ||--o{ asset_maintenance_logs : riwayat
    assets ||--o{ scada_points : titik_ukur
    scada_points ||--o{ scada_readings : bacaan
    assets ||--o{ operational_notes : catatan
    pipe_segments ||--o{ manholes : terhubung
    service_areas ||--o{ manholes : wilayah
    manholes ||--o{ manhole_updates : riwayat
    users ||--o{ notifications : menerima
    users ||--o{ audit_logs : pelaku
    import_batches ||--o{ import_errors : kesalahan
```

## Tabel (33 tabel)


### users
Akun pengguna perorangan dan peran. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| username | string | unik |
| full_name | string |  |
| email | string? | unik bila diisi (filtered unique index WHERE email IS NOT NULL) |
| password_hash | string | tersandi, tidak pernah dikirim ke klien |
| role_code | string | ADMIN/OPERATOR/PETUGAS_L2T/SURVEYOR/CS/PENGAWAS/PIMPINAN |
| is_active | bool | default true |
| failed_login_attempts | int | default 0, untuk pembatasan percobaan masuk gagal (NFR-01) |
| locked_until | datetime? | batas waktu kunci sementara bila gagal masuk berulang |
| last_login_at | datetime? |  |
| created_at | datetime |  |
| updated_at | datetime |  |
| created_by | uuid? | FK users |
| updated_by | uuid? | FK users |

### user_sessions
Sesi aktif pengguna di sisi server untuk idle timeout dan pencabutan akses instan saat akun dinonaktifkan atau peran diubah (NFR-01, FR-ADM-01). [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | FK users |
| token_hash | string | unik, hash token sesi |
| expires_at | datetime | batas kedaluwarsa sesi |
| last_activity_at | datetime | waktu aktivitas terakhir untuk idle timeout |
| revoked_at | datetime? | diisi saat keluar, dinonaktifkan, atau peran berubah |
| ip_address | string? |  |
| user_agent | string? |  |
| created_at | datetime |  |

### service_areas
Wilayah layanan referensi. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| code | string | unik |
| name | string |  |
| description | string? |  |
| is_active | bool |  |
| created_at | datetime |  |
| updated_at | datetime |  |

### vehicle_fleets
Armada penyedotan referensi. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| code | string | unik |
| plate_number | string |  |
| vehicle_type | string? |  |
| capacity_liter | decimal? |  |
| status | string | AKTIF/PERAWATAN/NONAKTIF |
| is_active | bool |  |
| created_at | datetime |  |
| updated_at | datetime |  |

### waste_types
Jenis limbah referensi. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| code | string | unik |
| name | string |  |
| description | string? |  |
| is_active | bool |  |
| created_at | datetime |  |
| updated_at | datetime |  |

### complaint_categories
Kategori keluhan referensi. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| code | string | unik |
| name | string |  |
| default_priority | string | RENDAH/SEDANG/TINGGI/DARURAT |
| sla_hours | int? | menunggu validasi |
| is_active | bool |  |
| created_at | datetime |  |
| updated_at | datetime |  |

### tariff_configs
Konfigurasi tarif dan pajak, nilai menunggu dokumen resmi. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| code | string | unik |
| name | string |  |
| service_type | string | L2T2/L2T3/PIHAK_KETIGA |
| calculation_basis | string? | menunggu validasi |
| base_amount | bigint? | rupiah, kosong sampai tarif resmi diterima |
| tax_percent | decimal? | kosong sampai ketentuan resmi diterima |
| effective_from | date? |  |
| effective_to | date? |  |
| status | string | MENUNGGU_VALIDASI/AKTIF/NONAKTIF |
| source_document | string? | nama dokumen resmi |
| created_at | datetime |  |
| updated_at | datetime |  |
| created_by | uuid? | FK users |

### system_settings
Pengaturan sistem yang dapat diubah admin. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| setting_key | string | unik |
| setting_value | string? |  |
| description | string? |  |
| updated_at | datetime |  |
| updated_by | uuid? | FK users |

### customers
Data induk pelanggan dan calon pelanggan. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| customer_code | string | unik, dibuat sistem |
| full_name | string |  |
| identity_number | string? | data pribadi terbatas |
| phone_number | string? | data pribadi terbatas |
| address | string | alamat rinci terbatas |
| service_area_id | uuid? | FK service_areas |
| latitude | decimal(10,7)? | akurasi sub-meter |
| longitude | decimal(10,7)? | akurasi sub-meter |
| location | geography? | spasial SQL Server, query khusus |
| customer_status | string | CALON/PELANGGAN/NONAKTIF |
| service_type | string? | menunggu validasi |
| septic_tank_info | string? | ringkasan, rincian di survei |
| notes | string? |  |
| is_active | bool | soft delete |
| created_at | datetime |  |
| updated_at | datetime |  |
| created_by | uuid? | FK users |
| updated_by | uuid? | FK users |

### customer_surveys
Hasil survei calon pelanggan dan tangki septik. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| survey_code | string | unik |
| customer_id | uuid? | FK customers |
| surveyor_id | uuid? | FK users |
| survey_date | datetime |  |
| status | string | DRAF/DIKIRIM/DIPERIKSA/DITERIMA/DITOLAK/SURVEI_ULANG |
| house_condition | string? | kolom final menunggu formulir resmi |
| septic_tank_condition | string? | kolom final menunggu formulir resmi |
| septic_tank_capacity_liter | decimal? |  |
| last_desludging_date | date? |  |
| willing_to_subscribe | bool? |  |
| latitude | decimal(10,7)? | akurasi sub-meter |
| longitude | decimal(10,7)? | akurasi sub-meter |
| conclusion | string? |  |
| reviewer_id | uuid? | FK users |
| reviewed_at | datetime? |  |
| review_notes | string? |  |
| source_system | string | SISTEM/MWATER/EXCEL |
| source_reference | string? | id sumber impor |
| created_at | datetime |  |
| updated_at | datetime |  |

### service_requests
Pengajuan layanan lumpur tinja. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| request_code | string | unik |
| customer_id | uuid | FK customers |
| service_type | string | L2T2/L2T3, pengertian menunggu validasi |
| requested_at | datetime |  |
| channel | string? | kanal pengajuan |
| description | string? |  |
| verification_status | string | MENUNGGU/DISETUJUI/DITOLAK/PERLU_SURVEI |
| verified_by | uuid? | FK users |
| verified_at | datetime? |  |
| verification_notes | string? |  |
| status | string | BARU/TERVERIFIKASI/TERJADWAL/BERLANGSUNG/SELESAI/BATAL |
| cancel_reason | string? |  |
| created_at | datetime |  |
| updated_at | datetime |  |
| created_by | uuid? | FK users |

### desludging_schedules
Jadwal dan pelaksanaan penyedotan. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| schedule_code | string | unik |
| service_request_id | uuid | FK service_requests |
| vehicle_fleet_id | uuid? | FK vehicle_fleets |
| scheduled_start | datetime |  |
| scheduled_end | datetime? |  |
| status | string | TERJADWAL/BERANGKAT/BERLANGSUNG/SELESAI_MENUNGGU_KONFIRMASI/SELESAI/BATAL/JADWAL_ULANG |
| started_at | datetime? |  |
| completed_at | datetime? |  |
| volume_liter | decimal? |  |
| officer_notes | string? |  |
| confirmed_by | uuid? | FK users |
| confirmed_at | datetime? |  |
| confirmation_notes | string? |  |
| cancel_reason | string? |  |
| next_due_date | date? | dihitung setelah periode resmi divalidasi |
| created_at | datetime |  |
| updated_at | datetime |  |
| created_by | uuid? | FK users |

### schedule_officers
Petugas pelaksana pada jadwal penyedotan. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| desludging_schedule_id | uuid | FK desludging_schedules |
| user_id | uuid | FK users |
| assignment_role | string? |  |
| created_at | datetime |  |

### third_party_companies
Perusahaan swasta dan pihak ketiga. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| company_code | string | unik |
| name | string |  |
| contact_person | string? |  |
| phone_number | string? | data terbatas |
| address | string? |  |
| is_active | bool |  |
| created_at | datetime |  |
| updated_at | datetime |  |

### company_vehicles
Kendaraan perusahaan pihak ketiga. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| third_party_company_id | uuid | FK third_party_companies |
| plate_number | string |  |
| vehicle_type | string? |  |
| capacity_liter | decimal? |  |
| is_active | bool |  |
| created_at | datetime |  |
| updated_at | datetime |  |

### waste_disposals
Transaksi pembuangan limbah pihak ketiga. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| transaction_code | string | unik |
| third_party_company_id | uuid | FK third_party_companies |
| company_vehicle_id | uuid? | FK company_vehicles |
| waste_type_id | uuid? | FK waste_types |
| waste_origin | string? | asal limbah |
| volume_liter | decimal? |  |
| tariff_config_id | uuid? | FK tariff_configs |
| base_amount | bigint? | snapshot hasil hitung, kosong bila tarif belum resmi |
| tax_amount | bigint? | snapshot |
| total_amount | bigint? | snapshot |
| payment_status | string | BELUM_BAYAR/LUNAS/BATAL |
| status | string | TERCATAT/SELESAI/BATAL |
| disposed_at | datetime |  |
| notes | string? |  |
| cancel_reason | string? |  |
| cancel_approved_by | uuid? | FK users |
| created_at | datetime |  |
| updated_at | datetime |  |
| created_by | uuid? | FK users |

### receipts
Kwitansi pembuangan limbah. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| receipt_number | string | unik berurutan |
| waste_disposal_id | uuid | FK waste_disposals, unik untuk kwitansi AKTIF (filtered unique index WHERE status = 'AKTIF') |
| issued_by | uuid? | FK users |
| issued_at | datetime |  |
| total_amount | bigint? | snapshot |
| status | string | AKTIF/BATAL |
| cancel_reason | string? |  |
| cancel_approved_by | uuid? | FK users |
| reprint_count | int | default 0 |
| created_at | datetime |  |
| updated_at | datetime |  |

### complaints
Tiket keluhan pelanggan. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| ticket_code | string | unik |
| customer_id | uuid? | FK customers |
| complaint_category_id | uuid? | FK complaint_categories |
| channel | string | kanal masuk |
| priority | string | RENDAH/SEDANG/TINGGI/DARURAT |
| title | string |  |
| description | string |  |
| status | string | TERBUKA/DITUGASKAN/DIPROSES/MENUNGGU_KONFIRMASI/SELESAI/DIBUKA_KEMBALI |
| assigned_to | uuid? | FK users |
| assigned_unit | string? |  |
| due_at | datetime? | dari batas waktu resmi |
| resolved_at | datetime? |  |
| closed_at | datetime? |  |
| closed_by | uuid? | FK users |
| reopen_reason | string? |  |
| created_at | datetime |  |
| updated_at | datetime |  |
| created_by | uuid? | FK users |

### complaint_actions
Riwayat tindakan keluhan. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| complaint_id | uuid | FK complaints |
| actor_id | uuid? | FK users |
| action_type | string | CATATAN/STATUS/PENUGASAN/KONFIRMASI |
| description | string |  |
| status_before | string? |  |
| status_after | string? |  |
| created_at | datetime |  |

### assets
Data aset IPAL dan stasiun pompa dari SIMAS. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| asset_code | string | unik |
| name | string |  |
| asset_type | string? |  |
| location_name | string? |  |
| status | string | AKTIF/GANGGUAN/PERAWATAN/NONAKTIF |
| source_system | string | SIMAS/MANUAL |
| source_reference | string? | id SIMAS |
| last_synced_at | datetime? |  |
| notes | string? |  |
| is_active | bool |  |
| created_at | datetime |  |
| updated_at | datetime |  |

### asset_maintenance_logs
Riwayat gangguan dan pemeliharaan aset. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| asset_id | uuid | FK assets |
| log_type | string | GANGGUAN/PEMELIHARAAN/PEMERIKSAAN |
| occurred_at | datetime |  |
| description | string |  |
| action_taken | string? |  |
| status | string | TERBUKA/DIPROSES/SELESAI |
| reported_by | uuid? | FK users |
| resolved_at | datetime? |  |
| created_at | datetime |  |
| updated_at | datetime |  |

### scada_points
Titik ukur SCADA, parameter menunggu operator. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| point_code | string | unik |
| asset_id | uuid? | FK assets |
| parameter_name | string | nama parameter dari operator |
| unit | string? | satuan dari operator |
| min_normal_value | decimal? | batas wajar dari operator |
| max_normal_value | decimal? | batas wajar dari operator |
| source_reference | string? | tag atau id SCADA |
| is_active | bool |  |
| created_at | datetime |  |
| updated_at | datetime |  |

### scada_readings
Bacaan SCADA read-only dari adapter atau impor. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| scada_point_id | uuid | FK scada_points |
| reading_at | datetime | waktu data |
| value | decimal | nilai bacaan |
| quality_flag | string | NORMAL/HILANG/TERLAMBAT/DI_LUAR_BATAS/TIDAK_VALID |
| source_system | string | SCADA/IMPOR/MANUAL_TERDOKUMENTASI |
| received_at | datetime |  |
| raw_reference | string? | referensi berkas atau pesan sumber |
| created_at | datetime |  |

### operational_notes
Catatan operasional harian operator. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| note_date | date |  |
| asset_id | uuid? | FK assets |
| title | string |  |
| description | string |  |
| created_by | uuid? | FK users |
| created_at | datetime |  |
| updated_at | datetime |  |

### pipe_segments
Segmen jaringan pipa dari WebGIS PTM. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| pipe_code | string | unik |
| service_area_id | uuid? | FK service_areas |
| material | string? | menunggu data WebGIS |
| diameter_mm | decimal? |  |
| length_meter | decimal? |  |
| condition_status | string? |  |
| geometry_geojson | text? | GeoJSON garis pipa untuk pertukaran API/MapLibre (disinkronkan dengan kolom geometry) |
| geometry | geography? | spasial SQL Server (sumber kebenaran spasial; WKT dihasilkan on-demand via .STAsText()) |
| source_system | string | WEBGIS_PTM/IMPOR |
| source_reference | string? | id WebGIS |
| last_synced_at | datetime? |  |
| created_at | datetime |  |
| updated_at | datetime |  |

### manholes
Data manhole jaringan air limbah. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| manhole_code | string | unik |
| service_area_id | uuid? | FK service_areas |
| pipe_segment_id | uuid? | FK pipe_segments |
| latitude | decimal(10,7)? | akurasi sub-meter |
| longitude | decimal(10,7)? | akurasi sub-meter |
| location | geography? | spasial SQL Server, query khusus |
| condition_status | string | BAIK/PERLU_PERBAIKAN/RUSAK/BELUM_DIPERIKSA |
| update_status | string | BELUM_DIPERBARUI/SUDAH_DIPERBARUI |
| last_inspected_at | datetime? |  |
| notes | string? |  |
| source_system | string | WEBGIS_PTM/IMPOR/SISTEM |
| source_reference | string? | id WebGIS |
| last_synced_at | datetime? |  |
| created_at | datetime |  |
| updated_at | datetime |  |
| updated_by | uuid? | FK users |

### manhole_updates
Riwayat pembaruan dan perbaikan manhole. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| manhole_id | uuid | FK manholes |
| actor_id | uuid? | FK users |
| condition_before | string? |  |
| condition_after | string |  |
| description | string |  |
| created_at | datetime |  |

### attachments
Metadata berkas unggahan foto dan dokumen. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| entity_type | string | SURVEY/SCHEDULE/COMPLAINT/MANHOLE/ASSET/DISPOSAL |
| entity_id | uuid | id entitas terkait |
| file_name | string |  |
| storage_path | string | path di storage server perusahaan |
| mime_type | string |  |
| file_size_bytes | bigint |  |
| uploaded_by | uuid? | FK users |
| created_at | datetime |  |
| is_active | bool | soft delete |

### notifications
Pemberitahuan di dalam aplikasi. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | FK users |
| title | string |  |
| message | string |  |
| entity_type | string? |  |
| entity_id | uuid? |  |
| is_read | bool |  |
| created_at | datetime |  |
| read_at | datetime? |  |

### audit_logs
Audit log tidak dapat diubah pengguna biasa. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| actor_id | uuid? | FK users |
| action | string | LOGIN/CREATE/UPDATE/VOID/EXPORT/ROLE_CHANGE |
| entity_type | string |  |
| entity_id | uuid? |  |
| old_values | text? | JSON nilai sebelum |
| new_values | text? | JSON nilai sesudah |
| ip_address | string? |  |
| user_agent | string? |  |
| created_at | datetime |  |

### import_batches
Batch impor Excel, mWater, SIMAS, SCADA, WebGIS. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| source_system | string | EXCEL/MWATER/SIMAS/SCADA/WEBGIS_PTM |
| entity_type | string |  |
| file_name | string? |  |
| status | string | PRATINJAU/BERHASIL/SEBAGIAN/GAGAL |
| total_rows | int |  |
| success_rows | int |  |
| failed_rows | int |  |
| created_by | uuid? | FK users |
| created_at | datetime |  |
| completed_at | datetime? |  |

### import_errors
Kesalahan baris impor. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| import_batch_id | uuid | FK import_batches |
| row_number | int |  |
| field_name | string? |  |
| error_message | string |  |
| raw_data | text? | JSON baris sumber tersamar bila perlu |
| created_at | datetime |  |

### backup_logs
Catatan pencadangan dan pemulihan. [ASUMSI RANCANGAN]

| Kolom | Tipe logis | Keterangan |
|---|---|---|
| id | uuid | PK |
| backup_type | string | DATABASE/BERKAS/PENUH |
| status | string | DIANTREKAN/BERJALAN/BERHASIL/GAGAL/PEMULIHAN_DIANTREKAN/PEMULIHAN_BERHASIL/PEMULIHAN_GAGAL |
| storage_path | string? |  |
| started_at | datetime |  |
| completed_at | datetime? |  |
| notes | string? |  |
| created_by | uuid? | FK users |

## Relasi dan kunci asing
Kunci asing mengikuti keterangan FK pada tiap kolom. Seluruh relasi pada SQL Server dan Prisma memakai `ON DELETE NO ACTION` dan `ON UPDATE NO ACTION` untuk mencegah konflik *multiple cascade paths* SQL Server sekaligus menjaga agar riwayat operasional tidak terhapus otomatis.

## Indeks yang wajib dibuat
- users.username unik, users.email unik tersaring (WHERE email IS NOT NULL), users.role_code dan is_active.
- user_sessions.token_hash unik, user_sessions.user_id, expires_at, revoked_at.
- customers.customer_code unik, customers.customer_status, service_area_id, phone_number, dan pencarian nama.
- customer_surveys.status, survey_date, customer_id, surveyor_id.
- service_requests.request_code unik, customer_id, status, verification_status, requested_at.
- desludging_schedules.schedule_code unik, service_request_id, vehicle_fleet_id, scheduled_start, status.
- waste_disposals.transaction_code unik, third_party_company_id, disposed_at, payment_status, status.
- receipts.receipt_number unik, receipts.waste_disposal_id unik tersaring (WHERE status = 'AKTIF'), status.
- complaints.ticket_code unik, customer_id, status, priority, assigned_to, due_at.
- assets.asset_code unik, status, source_reference.
- scada_readings.scada_point_id dan reading_at gabungan, quality_flag.
- manholes.manhole_code unik, service_area_id, condition_status, update_status.
- audit_logs.actor_id, entity_type, entity_id, created_at.
- notifications.user_id dan is_read.

## Spasial
customers.location, manholes.location, dan pipe_segments.geometry bertipe geography pada SQL Server. Indeks spasial dibuat melalui DDL SQL khusus setelah data koordinat dan sistem referensi disepakati pengelola WebGIS PTM. API mengembalikan latitude, longitude, GeoJSON, atau WKT, bukan objek geography mentah. Koordinat sederhana tetap disimpan pada latitude dan longitude agar formulir dan pencarian dasar tidak bergantung query spasial.

## Konfigurasi yang menunggu validasi
tariff_configs.base_amount dan tax_percent kosong sampai tarif dan pajak resmi diterima. complaint_categories.sla_hours kosong sampai batas waktu resmi diterima. scada_points parameter, satuan, dan batas wajar diisi operator SCADA. desludging_schedules.next_due_date dihitung setelah periode resmi divalidasi.
