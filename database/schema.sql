-- DDL Microsoft SQL Server Sistem Informasi IPAL v0.2
-- Jalankan pada basis data kosong lingkungan uji atau lingkungan yang disetujui perusahaan.
-- Nilai tarif, pajak, SLA, dan parameter SCADA tidak diisi pada DDL ini.
SET XACT_ABORT ON;
GO

-- Akun pengguna perorangan dan peran
CREATE TABLE dbo.users (
    id uniqueidentifier NOT NULL CONSTRAINT PK_users PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    username nvarchar(100) NOT NULL,
    full_name nvarchar(255) NOT NULL,
    email nvarchar(255) NULL,
    password_hash nvarchar(255) NOT NULL,
    role_code nvarchar(50) NOT NULL,
    is_active bit NOT NULL CONSTRAINT DF_users_is_active DEFAULT 1,
    failed_login_attempts int NOT NULL CONSTRAINT DF_users_failed_login_attempts DEFAULT 0,
    locked_until datetime2 NULL,
    last_login_at datetime2 NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_users_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_users_updated_at DEFAULT SYSUTCDATETIME(),
    created_by uniqueidentifier NULL,
    updated_by uniqueidentifier NULL,
    CONSTRAINT UQ_users_username UNIQUE (username)
);
GO

-- Sesi aktif pengguna di server untuk idle timeout dan pencabutan akses instan
CREATE TABLE dbo.user_sessions (
    id uniqueidentifier NOT NULL CONSTRAINT PK_user_sessions PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    user_id uniqueidentifier NOT NULL,
    token_hash nvarchar(255) NOT NULL,
    expires_at datetime2 NOT NULL,
    last_activity_at datetime2 NOT NULL CONSTRAINT DF_user_sessions_last_activity_at DEFAULT SYSUTCDATETIME(),
    revoked_at datetime2 NULL,
    ip_address nvarchar(100) NULL,
    user_agent nvarchar(255) NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_user_sessions_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_user_sessions_token_hash UNIQUE (token_hash)
);
GO

-- Wilayah layanan referensi
CREATE TABLE dbo.service_areas (
    id uniqueidentifier NOT NULL CONSTRAINT PK_service_areas PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    code nvarchar(100) NOT NULL,
    name nvarchar(255) NOT NULL,
    description nvarchar(max) NULL,
    is_active bit NOT NULL CONSTRAINT DF_service_areas_is_active DEFAULT 1,
    created_at datetime2 NOT NULL CONSTRAINT DF_service_areas_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_service_areas_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_service_areas_code UNIQUE (code)
);
GO

-- Armada penyedotan referensi
CREATE TABLE dbo.vehicle_fleets (
    id uniqueidentifier NOT NULL CONSTRAINT PK_vehicle_fleets PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    code nvarchar(100) NOT NULL,
    plate_number nvarchar(50) NOT NULL,
    vehicle_type nvarchar(255) NULL,
    capacity_liter decimal(18,4) NULL,
    status nvarchar(50) NOT NULL,
    is_active bit NOT NULL CONSTRAINT DF_vehicle_fleets_is_active DEFAULT 1,
    created_at datetime2 NOT NULL CONSTRAINT DF_vehicle_fleets_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_vehicle_fleets_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_vehicle_fleets_code UNIQUE (code)
);
GO

-- Jenis limbah referensi
CREATE TABLE dbo.waste_types (
    id uniqueidentifier NOT NULL CONSTRAINT PK_waste_types PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    code nvarchar(100) NOT NULL,
    name nvarchar(255) NOT NULL,
    description nvarchar(max) NULL,
    is_active bit NOT NULL CONSTRAINT DF_waste_types_is_active DEFAULT 1,
    created_at datetime2 NOT NULL CONSTRAINT DF_waste_types_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_waste_types_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_waste_types_code UNIQUE (code)
);
GO

-- Kategori keluhan referensi
CREATE TABLE dbo.complaint_categories (
    id uniqueidentifier NOT NULL CONSTRAINT PK_complaint_categories PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    code nvarchar(100) NOT NULL,
    name nvarchar(255) NOT NULL,
    default_priority nvarchar(50) NOT NULL,
    sla_hours int NULL,
    is_active bit NOT NULL CONSTRAINT DF_complaint_categories_is_active DEFAULT 1,
    created_at datetime2 NOT NULL CONSTRAINT DF_complaint_categories_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_complaint_categories_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_complaint_categories_code UNIQUE (code)
);
GO

-- Konfigurasi tarif dan pajak, nilai menunggu dokumen resmi
CREATE TABLE dbo.tariff_configs (
    id uniqueidentifier NOT NULL CONSTRAINT PK_tariff_configs PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    code nvarchar(100) NOT NULL,
    name nvarchar(255) NOT NULL,
    service_type nvarchar(50) NOT NULL,
    calculation_basis nvarchar(100) NULL,
    base_amount bigint NULL,
    tax_percent decimal(18,4) NULL,
    effective_from date NULL,
    effective_to date NULL,
    status nvarchar(50) NOT NULL,
    source_document nvarchar(255) NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_tariff_configs_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_tariff_configs_updated_at DEFAULT SYSUTCDATETIME(),
    created_by uniqueidentifier NULL,
    CONSTRAINT UQ_tariff_configs_code UNIQUE (code)
);
GO

-- Pengaturan sistem yang dapat diubah admin
CREATE TABLE dbo.system_settings (
    id uniqueidentifier NOT NULL CONSTRAINT PK_system_settings PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    setting_key nvarchar(100) NOT NULL,
    setting_value nvarchar(255) NULL,
    description nvarchar(max) NULL,
    updated_at datetime2 NOT NULL CONSTRAINT DF_system_settings_updated_at DEFAULT SYSUTCDATETIME(),
    updated_by uniqueidentifier NULL,
    CONSTRAINT UQ_system_settings_setting_key UNIQUE (setting_key)
);
GO

-- Data induk pelanggan dan calon pelanggan
CREATE TABLE dbo.customers (
    id uniqueidentifier NOT NULL CONSTRAINT PK_customers PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    customer_code nvarchar(100) NOT NULL,
    full_name nvarchar(255) NOT NULL,
    identity_number nvarchar(100) NULL,
    phone_number nvarchar(100) NULL,
    address nvarchar(max) NOT NULL,
    service_area_id uniqueidentifier NULL,
    latitude decimal(10,7) NULL,
    longitude decimal(10,7) NULL,
    location geography NULL,
    customer_status nvarchar(50) NOT NULL,
    service_type nvarchar(50) NULL,
    septic_tank_info nvarchar(max) NULL,
    notes nvarchar(max) NULL,
    is_active bit NOT NULL CONSTRAINT DF_customers_is_active DEFAULT 1,
    created_at datetime2 NOT NULL CONSTRAINT DF_customers_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_customers_updated_at DEFAULT SYSUTCDATETIME(),
    created_by uniqueidentifier NULL,
    updated_by uniqueidentifier NULL,
    CONSTRAINT UQ_customers_customer_code UNIQUE (customer_code)
);
GO

-- Hasil survei calon pelanggan dan tangki septik
CREATE TABLE dbo.customer_surveys (
    id uniqueidentifier NOT NULL CONSTRAINT PK_customer_surveys PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    survey_code nvarchar(100) NOT NULL,
    customer_id uniqueidentifier NULL,
    surveyor_id uniqueidentifier NULL,
    survey_date datetime2 NOT NULL CONSTRAINT DF_customer_surveys_survey_date DEFAULT SYSUTCDATETIME(),
    status nvarchar(50) NOT NULL,
    house_condition nvarchar(max) NULL,
    septic_tank_condition nvarchar(max) NULL,
    septic_tank_capacity_liter decimal(18,4) NULL,
    last_desludging_date date NULL,
    willing_to_subscribe bit NULL,
    latitude decimal(10,7) NULL,
    longitude decimal(10,7) NULL,
    conclusion nvarchar(max) NULL,
    reviewer_id uniqueidentifier NULL,
    reviewed_at datetime2 NULL,
    review_notes nvarchar(max) NULL,
    source_system nvarchar(50) NOT NULL,
    source_reference nvarchar(255) NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_customer_surveys_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_customer_surveys_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_customer_surveys_survey_code UNIQUE (survey_code)
);
GO

-- Pengajuan layanan lumpur tinja
CREATE TABLE dbo.service_requests (
    id uniqueidentifier NOT NULL CONSTRAINT PK_service_requests PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    request_code nvarchar(100) NOT NULL,
    customer_id uniqueidentifier NOT NULL,
    service_type nvarchar(50) NOT NULL,
    requested_at datetime2 NOT NULL CONSTRAINT DF_service_requests_requested_at DEFAULT SYSUTCDATETIME(),
    channel nvarchar(50) NULL,
    description nvarchar(max) NULL,
    verification_status nvarchar(50) NOT NULL,
    verified_by uniqueidentifier NULL,
    verified_at datetime2 NULL,
    verification_notes nvarchar(max) NULL,
    status nvarchar(50) NOT NULL,
    cancel_reason nvarchar(max) NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_service_requests_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_service_requests_updated_at DEFAULT SYSUTCDATETIME(),
    created_by uniqueidentifier NULL,
    CONSTRAINT UQ_service_requests_request_code UNIQUE (request_code)
);
GO

-- Jadwal dan pelaksanaan penyedotan
CREATE TABLE dbo.desludging_schedules (
    id uniqueidentifier NOT NULL CONSTRAINT PK_desludging_schedules PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    schedule_code nvarchar(100) NOT NULL,
    service_request_id uniqueidentifier NOT NULL,
    vehicle_fleet_id uniqueidentifier NULL,
    scheduled_start datetime2 NOT NULL,
    scheduled_end datetime2 NULL,
    status nvarchar(50) NOT NULL,
    started_at datetime2 NULL,
    completed_at datetime2 NULL,
    volume_liter decimal(18,4) NULL,
    officer_notes nvarchar(max) NULL,
    confirmed_by uniqueidentifier NULL,
    confirmed_at datetime2 NULL,
    confirmation_notes nvarchar(max) NULL,
    cancel_reason nvarchar(max) NULL,
    next_due_date date NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_desludging_schedules_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_desludging_schedules_updated_at DEFAULT SYSUTCDATETIME(),
    created_by uniqueidentifier NULL,
    CONSTRAINT UQ_desludging_schedules_schedule_code UNIQUE (schedule_code)
);
GO

-- Petugas pelaksana pada jadwal penyedotan
CREATE TABLE dbo.schedule_officers (
    id uniqueidentifier NOT NULL CONSTRAINT PK_schedule_officers PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    desludging_schedule_id uniqueidentifier NOT NULL,
    user_id uniqueidentifier NOT NULL,
    assignment_role nvarchar(255) NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_schedule_officers_created_at DEFAULT SYSUTCDATETIME()
);
GO

-- Perusahaan swasta dan pihak ketiga
CREATE TABLE dbo.third_party_companies (
    id uniqueidentifier NOT NULL CONSTRAINT PK_third_party_companies PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    company_code nvarchar(100) NOT NULL,
    name nvarchar(255) NOT NULL,
    contact_person nvarchar(255) NULL,
    phone_number nvarchar(100) NULL,
    address nvarchar(max) NULL,
    is_active bit NOT NULL CONSTRAINT DF_third_party_companies_is_active DEFAULT 1,
    created_at datetime2 NOT NULL CONSTRAINT DF_third_party_companies_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_third_party_companies_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_third_party_companies_company_code UNIQUE (company_code)
);
GO

-- Kendaraan perusahaan pihak ketiga
CREATE TABLE dbo.company_vehicles (
    id uniqueidentifier NOT NULL CONSTRAINT PK_company_vehicles PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    third_party_company_id uniqueidentifier NOT NULL,
    plate_number nvarchar(50) NOT NULL,
    vehicle_type nvarchar(255) NULL,
    capacity_liter decimal(18,4) NULL,
    is_active bit NOT NULL CONSTRAINT DF_company_vehicles_is_active DEFAULT 1,
    created_at datetime2 NOT NULL CONSTRAINT DF_company_vehicles_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_company_vehicles_updated_at DEFAULT SYSUTCDATETIME()
);
GO

-- Transaksi pembuangan limbah pihak ketiga
CREATE TABLE dbo.waste_disposals (
    id uniqueidentifier NOT NULL CONSTRAINT PK_waste_disposals PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    transaction_code nvarchar(100) NOT NULL,
    third_party_company_id uniqueidentifier NOT NULL,
    company_vehicle_id uniqueidentifier NULL,
    waste_type_id uniqueidentifier NULL,
    waste_origin nvarchar(255) NULL,
    volume_liter decimal(18,4) NULL,
    tariff_config_id uniqueidentifier NULL,
    base_amount bigint NULL,
    tax_amount bigint NULL,
    total_amount bigint NULL,
    payment_status nvarchar(50) NOT NULL,
    status nvarchar(50) NOT NULL,
    disposed_at datetime2 NOT NULL CONSTRAINT DF_waste_disposals_disposed_at DEFAULT SYSUTCDATETIME(),
    notes nvarchar(max) NULL,
    cancel_reason nvarchar(max) NULL,
    cancel_approved_by uniqueidentifier NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_waste_disposals_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_waste_disposals_updated_at DEFAULT SYSUTCDATETIME(),
    created_by uniqueidentifier NULL,
    CONSTRAINT UQ_waste_disposals_transaction_code UNIQUE (transaction_code)
);
GO

-- Kwitansi pembuangan limbah
CREATE TABLE dbo.receipts (
    id uniqueidentifier NOT NULL CONSTRAINT PK_receipts PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    receipt_number nvarchar(100) NOT NULL,
    waste_disposal_id uniqueidentifier NOT NULL,
    issued_by uniqueidentifier NULL,
    issued_at datetime2 NOT NULL CONSTRAINT DF_receipts_issued_at DEFAULT SYSUTCDATETIME(),
    total_amount bigint NULL,
    status nvarchar(50) NOT NULL,
    cancel_reason nvarchar(max) NULL,
    cancel_approved_by uniqueidentifier NULL,
    reprint_count int NOT NULL CONSTRAINT DF_receipts_reprint_count DEFAULT 0,
    created_at datetime2 NOT NULL CONSTRAINT DF_receipts_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_receipts_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_receipts_receipt_number UNIQUE (receipt_number)
);
GO

-- Tiket keluhan pelanggan
CREATE TABLE dbo.complaints (
    id uniqueidentifier NOT NULL CONSTRAINT PK_complaints PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    ticket_code nvarchar(100) NOT NULL,
    customer_id uniqueidentifier NULL,
    complaint_category_id uniqueidentifier NULL,
    channel nvarchar(50) NOT NULL,
    priority nvarchar(50) NOT NULL,
    title nvarchar(255) NOT NULL,
    description nvarchar(max) NOT NULL,
    status nvarchar(50) NOT NULL,
    assigned_to uniqueidentifier NULL,
    assigned_unit nvarchar(255) NULL,
    due_at datetime2 NULL,
    resolved_at datetime2 NULL,
    closed_at datetime2 NULL,
    closed_by uniqueidentifier NULL,
    reopen_reason nvarchar(max) NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_complaints_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_complaints_updated_at DEFAULT SYSUTCDATETIME(),
    created_by uniqueidentifier NULL,
    CONSTRAINT UQ_complaints_ticket_code UNIQUE (ticket_code)
);
GO

-- Riwayat tindakan keluhan
CREATE TABLE dbo.complaint_actions (
    id uniqueidentifier NOT NULL CONSTRAINT PK_complaint_actions PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    complaint_id uniqueidentifier NOT NULL,
    actor_id uniqueidentifier NULL,
    action_type nvarchar(50) NOT NULL,
    description nvarchar(max) NOT NULL,
    status_before nvarchar(255) NULL,
    status_after nvarchar(255) NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_complaint_actions_created_at DEFAULT SYSUTCDATETIME()
);
GO

-- Data aset IPAL dan stasiun pompa dari SIMAS
CREATE TABLE dbo.assets (
    id uniqueidentifier NOT NULL CONSTRAINT PK_assets PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    asset_code nvarchar(100) NOT NULL,
    name nvarchar(255) NOT NULL,
    asset_type nvarchar(255) NULL,
    location_name nvarchar(255) NULL,
    status nvarchar(50) NOT NULL,
    source_system nvarchar(50) NOT NULL,
    source_reference nvarchar(255) NULL,
    last_synced_at datetime2 NULL,
    notes nvarchar(max) NULL,
    is_active bit NOT NULL CONSTRAINT DF_assets_is_active DEFAULT 1,
    created_at datetime2 NOT NULL CONSTRAINT DF_assets_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_assets_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_assets_asset_code UNIQUE (asset_code)
);
GO

-- Riwayat gangguan dan pemeliharaan aset
CREATE TABLE dbo.asset_maintenance_logs (
    id uniqueidentifier NOT NULL CONSTRAINT PK_asset_maintenance_logs PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    asset_id uniqueidentifier NOT NULL,
    log_type nvarchar(50) NOT NULL,
    occurred_at datetime2 NOT NULL CONSTRAINT DF_asset_maintenance_logs_occurred_at DEFAULT SYSUTCDATETIME(),
    description nvarchar(max) NOT NULL,
    action_taken nvarchar(max) NULL,
    status nvarchar(50) NOT NULL,
    reported_by uniqueidentifier NULL,
    resolved_at datetime2 NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_asset_maintenance_logs_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_asset_maintenance_logs_updated_at DEFAULT SYSUTCDATETIME()
);
GO

-- Titik ukur SCADA, parameter menunggu operator
CREATE TABLE dbo.scada_points (
    id uniqueidentifier NOT NULL CONSTRAINT PK_scada_points PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    point_code nvarchar(100) NOT NULL,
    asset_id uniqueidentifier NULL,
    parameter_name nvarchar(255) NOT NULL,
    unit nvarchar(50) NULL,
    min_normal_value decimal(18,4) NULL,
    max_normal_value decimal(18,4) NULL,
    source_reference nvarchar(255) NULL,
    is_active bit NOT NULL CONSTRAINT DF_scada_points_is_active DEFAULT 1,
    created_at datetime2 NOT NULL CONSTRAINT DF_scada_points_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_scada_points_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_scada_points_point_code UNIQUE (point_code)
);
GO

-- Bacaan SCADA read-only dari adapter atau impor
CREATE TABLE dbo.scada_readings (
    id uniqueidentifier NOT NULL CONSTRAINT PK_scada_readings PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    scada_point_id uniqueidentifier NOT NULL,
    reading_at datetime2 NOT NULL CONSTRAINT DF_scada_readings_reading_at DEFAULT SYSUTCDATETIME(),
    value decimal(18,4) NOT NULL,
    quality_flag nvarchar(50) NOT NULL,
    source_system nvarchar(50) NOT NULL,
    received_at datetime2 NOT NULL CONSTRAINT DF_scada_readings_received_at DEFAULT SYSUTCDATETIME(),
    raw_reference nvarchar(255) NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_scada_readings_created_at DEFAULT SYSUTCDATETIME()
);
GO

-- Catatan operasional harian operator
CREATE TABLE dbo.operational_notes (
    id uniqueidentifier NOT NULL CONSTRAINT PK_operational_notes PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    note_date date NOT NULL CONSTRAINT DF_operational_notes_note_date DEFAULT SYSUTCDATETIME(),
    asset_id uniqueidentifier NULL,
    title nvarchar(255) NOT NULL,
    description nvarchar(max) NOT NULL,
    created_by uniqueidentifier NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_operational_notes_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_operational_notes_updated_at DEFAULT SYSUTCDATETIME()
);
GO

-- Segmen jaringan pipa dari WebGIS PTM
CREATE TABLE dbo.pipe_segments (
    id uniqueidentifier NOT NULL CONSTRAINT PK_pipe_segments PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    pipe_code nvarchar(100) NOT NULL,
    service_area_id uniqueidentifier NULL,
    material nvarchar(255) NULL,
    diameter_mm decimal(18,4) NULL,
    length_meter decimal(18,4) NULL,
    condition_status nvarchar(50) NULL,
    geometry_geojson nvarchar(max) NULL,
    geometry geography NULL,
    source_system nvarchar(50) NOT NULL,
    source_reference nvarchar(255) NULL,
    last_synced_at datetime2 NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_pipe_segments_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_pipe_segments_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_pipe_segments_pipe_code UNIQUE (pipe_code)
);
GO

-- Data manhole jaringan air limbah
CREATE TABLE dbo.manholes (
    id uniqueidentifier NOT NULL CONSTRAINT PK_manholes PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    manhole_code nvarchar(100) NOT NULL,
    service_area_id uniqueidentifier NULL,
    pipe_segment_id uniqueidentifier NULL,
    latitude decimal(10,7) NULL,
    longitude decimal(10,7) NULL,
    location geography NULL,
    condition_status nvarchar(50) NOT NULL,
    update_status nvarchar(50) NOT NULL,
    last_inspected_at datetime2 NULL,
    notes nvarchar(max) NULL,
    source_system nvarchar(50) NOT NULL,
    source_reference nvarchar(255) NULL,
    last_synced_at datetime2 NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_manholes_created_at DEFAULT SYSUTCDATETIME(),
    updated_at datetime2 NOT NULL CONSTRAINT DF_manholes_updated_at DEFAULT SYSUTCDATETIME(),
    updated_by uniqueidentifier NULL,
    CONSTRAINT UQ_manholes_manhole_code UNIQUE (manhole_code)
);
GO

-- Riwayat pembaruan dan perbaikan manhole
CREATE TABLE dbo.manhole_updates (
    id uniqueidentifier NOT NULL CONSTRAINT PK_manhole_updates PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    manhole_id uniqueidentifier NOT NULL,
    actor_id uniqueidentifier NULL,
    condition_before nvarchar(50) NULL,
    condition_after nvarchar(50) NOT NULL,
    description nvarchar(max) NOT NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_manhole_updates_created_at DEFAULT SYSUTCDATETIME()
);
GO

-- Metadata berkas unggahan foto dan dokumen
CREATE TABLE dbo.attachments (
    id uniqueidentifier NOT NULL CONSTRAINT PK_attachments PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    entity_type nvarchar(50) NOT NULL,
    entity_id uniqueidentifier NOT NULL,
    file_name nvarchar(255) NOT NULL,
    storage_path nvarchar(255) NOT NULL,
    mime_type nvarchar(100) NOT NULL,
    file_size_bytes bigint NOT NULL,
    uploaded_by uniqueidentifier NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_attachments_created_at DEFAULT SYSUTCDATETIME(),
    is_active bit NOT NULL CONSTRAINT DF_attachments_is_active DEFAULT 1
);
GO

-- Pemberitahuan di dalam aplikasi
CREATE TABLE dbo.notifications (
    id uniqueidentifier NOT NULL CONSTRAINT PK_notifications PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    user_id uniqueidentifier NOT NULL,
    title nvarchar(255) NOT NULL,
    message nvarchar(max) NOT NULL,
    entity_type nvarchar(50) NULL,
    entity_id uniqueidentifier NULL,
    is_read bit NOT NULL CONSTRAINT DF_notifications_is_read DEFAULT 0,
    created_at datetime2 NOT NULL CONSTRAINT DF_notifications_created_at DEFAULT SYSUTCDATETIME(),
    read_at datetime2 NULL
);
GO

-- Audit log tidak dapat diubah pengguna biasa
CREATE TABLE dbo.audit_logs (
    id uniqueidentifier NOT NULL CONSTRAINT PK_audit_logs PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    actor_id uniqueidentifier NULL,
    action nvarchar(50) NOT NULL,
    entity_type nvarchar(50) NOT NULL,
    entity_id uniqueidentifier NULL,
    old_values nvarchar(max) NULL,
    new_values nvarchar(max) NULL,
    ip_address nvarchar(100) NULL,
    user_agent nvarchar(255) NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_audit_logs_created_at DEFAULT SYSUTCDATETIME()
);
GO

-- Batch impor Excel, mWater, SIMAS, SCADA, WebGIS
CREATE TABLE dbo.import_batches (
    id uniqueidentifier NOT NULL CONSTRAINT PK_import_batches PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    source_system nvarchar(50) NOT NULL,
    entity_type nvarchar(50) NOT NULL,
    file_name nvarchar(255) NULL,
    status nvarchar(50) NOT NULL,
    total_rows int NOT NULL CONSTRAINT DF_import_batches_total_rows DEFAULT 0,
    success_rows int NOT NULL CONSTRAINT DF_import_batches_success_rows DEFAULT 0,
    failed_rows int NOT NULL CONSTRAINT DF_import_batches_failed_rows DEFAULT 0,
    created_by uniqueidentifier NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_import_batches_created_at DEFAULT SYSUTCDATETIME(),
    completed_at datetime2 NULL
);
GO

-- Kesalahan baris impor
CREATE TABLE dbo.import_errors (
    id uniqueidentifier NOT NULL CONSTRAINT PK_import_errors PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    import_batch_id uniqueidentifier NOT NULL,
    row_number int NOT NULL,
    field_name nvarchar(255) NULL,
    error_message nvarchar(max) NOT NULL,
    raw_data nvarchar(max) NULL,
    created_at datetime2 NOT NULL CONSTRAINT DF_import_errors_created_at DEFAULT SYSUTCDATETIME()
);
GO

-- Catatan pencadangan dan pemulihan
CREATE TABLE dbo.backup_logs (
    id uniqueidentifier NOT NULL CONSTRAINT PK_backup_logs PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    backup_type nvarchar(50) NOT NULL,
    status nvarchar(50) NOT NULL,
    storage_path nvarchar(255) NULL,
    started_at datetime2 NOT NULL,
    completed_at datetime2 NULL,
    notes nvarchar(max) NULL,
    created_by uniqueidentifier NULL
);
GO

ALTER TABLE dbo.users ADD CONSTRAINT FK_users_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.users ADD CONSTRAINT FK_users_updated_by FOREIGN KEY (updated_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.user_sessions ADD CONSTRAINT FK_user_sessions_user_id FOREIGN KEY (user_id) REFERENCES dbo.users(id);
ALTER TABLE dbo.tariff_configs ADD CONSTRAINT FK_tariff_configs_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.system_settings ADD CONSTRAINT FK_system_settings_updated_by FOREIGN KEY (updated_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.customers ADD CONSTRAINT FK_customers_service_area_id FOREIGN KEY (service_area_id) REFERENCES dbo.service_areas(id);
ALTER TABLE dbo.customers ADD CONSTRAINT FK_customers_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.customers ADD CONSTRAINT FK_customers_updated_by FOREIGN KEY (updated_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.customer_surveys ADD CONSTRAINT FK_customer_surveys_customer_id FOREIGN KEY (customer_id) REFERENCES dbo.customers(id);
ALTER TABLE dbo.customer_surveys ADD CONSTRAINT FK_customer_surveys_surveyor_id FOREIGN KEY (surveyor_id) REFERENCES dbo.users(id);
ALTER TABLE dbo.customer_surveys ADD CONSTRAINT FK_customer_surveys_reviewer_id FOREIGN KEY (reviewer_id) REFERENCES dbo.users(id);
ALTER TABLE dbo.service_requests ADD CONSTRAINT FK_service_requests_customer_id FOREIGN KEY (customer_id) REFERENCES dbo.customers(id);
ALTER TABLE dbo.service_requests ADD CONSTRAINT FK_service_requests_verified_by FOREIGN KEY (verified_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.service_requests ADD CONSTRAINT FK_service_requests_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.desludging_schedules ADD CONSTRAINT FK_desludging_schedules_service_request_id FOREIGN KEY (service_request_id) REFERENCES dbo.service_requests(id);
ALTER TABLE dbo.desludging_schedules ADD CONSTRAINT FK_desludging_schedules_vehicle_fleet_id FOREIGN KEY (vehicle_fleet_id) REFERENCES dbo.vehicle_fleets(id);
ALTER TABLE dbo.desludging_schedules ADD CONSTRAINT FK_desludging_schedules_confirmed_by FOREIGN KEY (confirmed_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.desludging_schedules ADD CONSTRAINT FK_desludging_schedules_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.schedule_officers ADD CONSTRAINT FK_schedule_officers_desludging_schedule_id FOREIGN KEY (desludging_schedule_id) REFERENCES dbo.desludging_schedules(id);
ALTER TABLE dbo.schedule_officers ADD CONSTRAINT FK_schedule_officers_user_id FOREIGN KEY (user_id) REFERENCES dbo.users(id);
ALTER TABLE dbo.company_vehicles ADD CONSTRAINT FK_company_vehicles_third_party_company_id FOREIGN KEY (third_party_company_id) REFERENCES dbo.third_party_companies(id);
ALTER TABLE dbo.waste_disposals ADD CONSTRAINT FK_waste_disposals_third_party_company_id FOREIGN KEY (third_party_company_id) REFERENCES dbo.third_party_companies(id);
ALTER TABLE dbo.waste_disposals ADD CONSTRAINT FK_waste_disposals_company_vehicle_id FOREIGN KEY (company_vehicle_id) REFERENCES dbo.company_vehicles(id);
ALTER TABLE dbo.waste_disposals ADD CONSTRAINT FK_waste_disposals_waste_type_id FOREIGN KEY (waste_type_id) REFERENCES dbo.waste_types(id);
ALTER TABLE dbo.waste_disposals ADD CONSTRAINT FK_waste_disposals_tariff_config_id FOREIGN KEY (tariff_config_id) REFERENCES dbo.tariff_configs(id);
ALTER TABLE dbo.waste_disposals ADD CONSTRAINT FK_waste_disposals_cancel_approved_by FOREIGN KEY (cancel_approved_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.waste_disposals ADD CONSTRAINT FK_waste_disposals_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.receipts ADD CONSTRAINT FK_receipts_waste_disposal_id FOREIGN KEY (waste_disposal_id) REFERENCES dbo.waste_disposals(id);
ALTER TABLE dbo.receipts ADD CONSTRAINT FK_receipts_issued_by FOREIGN KEY (issued_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.receipts ADD CONSTRAINT FK_receipts_cancel_approved_by FOREIGN KEY (cancel_approved_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.complaints ADD CONSTRAINT FK_complaints_customer_id FOREIGN KEY (customer_id) REFERENCES dbo.customers(id);
ALTER TABLE dbo.complaints ADD CONSTRAINT FK_complaints_complaint_category_id FOREIGN KEY (complaint_category_id) REFERENCES dbo.complaint_categories(id);
ALTER TABLE dbo.complaints ADD CONSTRAINT FK_complaints_assigned_to FOREIGN KEY (assigned_to) REFERENCES dbo.users(id);
ALTER TABLE dbo.complaints ADD CONSTRAINT FK_complaints_closed_by FOREIGN KEY (closed_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.complaints ADD CONSTRAINT FK_complaints_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.complaint_actions ADD CONSTRAINT FK_complaint_actions_complaint_id FOREIGN KEY (complaint_id) REFERENCES dbo.complaints(id);
ALTER TABLE dbo.complaint_actions ADD CONSTRAINT FK_complaint_actions_actor_id FOREIGN KEY (actor_id) REFERENCES dbo.users(id);
ALTER TABLE dbo.asset_maintenance_logs ADD CONSTRAINT FK_asset_maintenance_logs_asset_id FOREIGN KEY (asset_id) REFERENCES dbo.assets(id);
ALTER TABLE dbo.asset_maintenance_logs ADD CONSTRAINT FK_asset_maintenance_logs_reported_by FOREIGN KEY (reported_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.scada_points ADD CONSTRAINT FK_scada_points_asset_id FOREIGN KEY (asset_id) REFERENCES dbo.assets(id);
ALTER TABLE dbo.scada_readings ADD CONSTRAINT FK_scada_readings_scada_point_id FOREIGN KEY (scada_point_id) REFERENCES dbo.scada_points(id);
ALTER TABLE dbo.operational_notes ADD CONSTRAINT FK_operational_notes_asset_id FOREIGN KEY (asset_id) REFERENCES dbo.assets(id);
ALTER TABLE dbo.operational_notes ADD CONSTRAINT FK_operational_notes_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.pipe_segments ADD CONSTRAINT FK_pipe_segments_service_area_id FOREIGN KEY (service_area_id) REFERENCES dbo.service_areas(id);
ALTER TABLE dbo.manholes ADD CONSTRAINT FK_manholes_service_area_id FOREIGN KEY (service_area_id) REFERENCES dbo.service_areas(id);
ALTER TABLE dbo.manholes ADD CONSTRAINT FK_manholes_pipe_segment_id FOREIGN KEY (pipe_segment_id) REFERENCES dbo.pipe_segments(id);
ALTER TABLE dbo.manholes ADD CONSTRAINT FK_manholes_updated_by FOREIGN KEY (updated_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.manhole_updates ADD CONSTRAINT FK_manhole_updates_manhole_id FOREIGN KEY (manhole_id) REFERENCES dbo.manholes(id);
ALTER TABLE dbo.manhole_updates ADD CONSTRAINT FK_manhole_updates_actor_id FOREIGN KEY (actor_id) REFERENCES dbo.users(id);
ALTER TABLE dbo.attachments ADD CONSTRAINT FK_attachments_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.notifications ADD CONSTRAINT FK_notifications_user_id FOREIGN KEY (user_id) REFERENCES dbo.users(id);
ALTER TABLE dbo.audit_logs ADD CONSTRAINT FK_audit_logs_actor_id FOREIGN KEY (actor_id) REFERENCES dbo.users(id);
ALTER TABLE dbo.import_batches ADD CONSTRAINT FK_import_batches_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id);
ALTER TABLE dbo.import_errors ADD CONSTRAINT FK_import_errors_import_batch_id FOREIGN KEY (import_batch_id) REFERENCES dbo.import_batches(id);
ALTER TABLE dbo.backup_logs ADD CONSTRAINT FK_backup_logs_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(id);
GO

CREATE UNIQUE INDEX UQ_users_email_not_null ON dbo.users(email) WHERE email IS NOT NULL;
CREATE INDEX IX_users_role_code ON dbo.users(role_code);
CREATE INDEX IX_users_created_at ON dbo.users(created_at);
CREATE INDEX IX_user_sessions_user_id ON dbo.user_sessions(user_id);
CREATE INDEX IX_user_sessions_expires_at ON dbo.user_sessions(expires_at);
CREATE INDEX IX_user_sessions_revoked_at ON dbo.user_sessions(revoked_at);
CREATE INDEX IX_service_areas_created_at ON dbo.service_areas(created_at);
CREATE INDEX IX_vehicle_fleets_status ON dbo.vehicle_fleets(status);
CREATE INDEX IX_vehicle_fleets_created_at ON dbo.vehicle_fleets(created_at);
CREATE INDEX IX_waste_types_created_at ON dbo.waste_types(created_at);
CREATE INDEX IX_complaint_categories_created_at ON dbo.complaint_categories(created_at);
CREATE INDEX IX_tariff_configs_status ON dbo.tariff_configs(status);
CREATE INDEX IX_tariff_configs_created_at ON dbo.tariff_configs(created_at);
CREATE INDEX IX_customers_service_area_id ON dbo.customers(service_area_id);
CREATE INDEX IX_customers_customer_status ON dbo.customers(customer_status);
CREATE INDEX IX_customers_created_at ON dbo.customers(created_at);
CREATE INDEX IX_customer_surveys_customer_id ON dbo.customer_surveys(customer_id);
CREATE INDEX IX_customer_surveys_surveyor_id ON dbo.customer_surveys(surveyor_id);
CREATE INDEX IX_customer_surveys_survey_date ON dbo.customer_surveys(survey_date);
CREATE INDEX IX_customer_surveys_status ON dbo.customer_surveys(status);
CREATE INDEX IX_customer_surveys_reviewer_id ON dbo.customer_surveys(reviewer_id);
CREATE INDEX IX_customer_surveys_created_at ON dbo.customer_surveys(created_at);
CREATE INDEX IX_service_requests_customer_id ON dbo.service_requests(customer_id);
CREATE INDEX IX_service_requests_requested_at ON dbo.service_requests(requested_at);
CREATE INDEX IX_service_requests_verification_status ON dbo.service_requests(verification_status);
CREATE INDEX IX_service_requests_status ON dbo.service_requests(status);
CREATE INDEX IX_service_requests_created_at ON dbo.service_requests(created_at);
CREATE INDEX IX_desludging_schedules_service_request_id ON dbo.desludging_schedules(service_request_id);
CREATE INDEX IX_desludging_schedules_vehicle_fleet_id ON dbo.desludging_schedules(vehicle_fleet_id);
CREATE INDEX IX_desludging_schedules_scheduled_start ON dbo.desludging_schedules(scheduled_start);
CREATE INDEX IX_desludging_schedules_status ON dbo.desludging_schedules(status);
CREATE INDEX IX_desludging_schedules_created_at ON dbo.desludging_schedules(created_at);
CREATE INDEX IX_schedule_officers_desludging_schedule_id ON dbo.schedule_officers(desludging_schedule_id);
CREATE INDEX IX_schedule_officers_user_id ON dbo.schedule_officers(user_id);
CREATE INDEX IX_schedule_officers_created_at ON dbo.schedule_officers(created_at);
CREATE INDEX IX_third_party_companies_created_at ON dbo.third_party_companies(created_at);
CREATE INDEX IX_company_vehicles_third_party_company_id ON dbo.company_vehicles(third_party_company_id);
CREATE INDEX IX_company_vehicles_created_at ON dbo.company_vehicles(created_at);
CREATE INDEX IX_waste_disposals_third_party_company_id ON dbo.waste_disposals(third_party_company_id);
CREATE INDEX IX_waste_disposals_company_vehicle_id ON dbo.waste_disposals(company_vehicle_id);
CREATE INDEX IX_waste_disposals_waste_type_id ON dbo.waste_disposals(waste_type_id);
CREATE INDEX IX_waste_disposals_tariff_config_id ON dbo.waste_disposals(tariff_config_id);
CREATE INDEX IX_waste_disposals_payment_status ON dbo.waste_disposals(payment_status);
CREATE INDEX IX_waste_disposals_status ON dbo.waste_disposals(status);
CREATE INDEX IX_waste_disposals_disposed_at ON dbo.waste_disposals(disposed_at);
CREATE INDEX IX_waste_disposals_created_at ON dbo.waste_disposals(created_at);
CREATE UNIQUE INDEX UQ_receipts_active_waste_disposal ON dbo.receipts(waste_disposal_id) WHERE status = N'AKTIF';
CREATE INDEX IX_receipts_waste_disposal_id ON dbo.receipts(waste_disposal_id);
CREATE INDEX IX_receipts_status ON dbo.receipts(status);
CREATE INDEX IX_receipts_created_at ON dbo.receipts(created_at);
CREATE INDEX IX_complaints_customer_id ON dbo.complaints(customer_id);
CREATE INDEX IX_complaints_complaint_category_id ON dbo.complaints(complaint_category_id);
CREATE INDEX IX_complaints_status ON dbo.complaints(status);
CREATE INDEX IX_complaints_due_at ON dbo.complaints(due_at);
CREATE INDEX IX_complaints_created_at ON dbo.complaints(created_at);
CREATE INDEX IX_complaint_actions_complaint_id ON dbo.complaint_actions(complaint_id);
CREATE INDEX IX_complaint_actions_actor_id ON dbo.complaint_actions(actor_id);
CREATE INDEX IX_complaint_actions_created_at ON dbo.complaint_actions(created_at);
CREATE INDEX IX_assets_status ON dbo.assets(status);
CREATE INDEX IX_assets_created_at ON dbo.assets(created_at);
CREATE INDEX IX_asset_maintenance_logs_asset_id ON dbo.asset_maintenance_logs(asset_id);
CREATE INDEX IX_asset_maintenance_logs_status ON dbo.asset_maintenance_logs(status);
CREATE INDEX IX_asset_maintenance_logs_created_at ON dbo.asset_maintenance_logs(created_at);
CREATE INDEX IX_scada_points_asset_id ON dbo.scada_points(asset_id);
CREATE INDEX IX_scada_points_created_at ON dbo.scada_points(created_at);
CREATE INDEX IX_scada_readings_point_reading_at ON dbo.scada_readings(scada_point_id, reading_at);
CREATE INDEX IX_scada_readings_reading_at ON dbo.scada_readings(reading_at);
CREATE INDEX IX_scada_readings_quality_flag ON dbo.scada_readings(quality_flag);
CREATE INDEX IX_scada_readings_created_at ON dbo.scada_readings(created_at);
CREATE INDEX IX_operational_notes_asset_id ON dbo.operational_notes(asset_id);
CREATE INDEX IX_operational_notes_created_at ON dbo.operational_notes(created_at);
CREATE INDEX IX_pipe_segments_service_area_id ON dbo.pipe_segments(service_area_id);
CREATE INDEX IX_pipe_segments_condition_status ON dbo.pipe_segments(condition_status);
CREATE INDEX IX_pipe_segments_created_at ON dbo.pipe_segments(created_at);
CREATE INDEX IX_manholes_service_area_id ON dbo.manholes(service_area_id);
CREATE INDEX IX_manholes_pipe_segment_id ON dbo.manholes(pipe_segment_id);
CREATE INDEX IX_manholes_condition_status ON dbo.manholes(condition_status);
CREATE INDEX IX_manholes_update_status ON dbo.manholes(update_status);
CREATE INDEX IX_manholes_created_at ON dbo.manholes(created_at);
CREATE INDEX IX_manhole_updates_manhole_id ON dbo.manhole_updates(manhole_id);
CREATE INDEX IX_manhole_updates_actor_id ON dbo.manhole_updates(actor_id);
CREATE INDEX IX_manhole_updates_created_at ON dbo.manhole_updates(created_at);
CREATE INDEX IX_attachments_entity_type ON dbo.attachments(entity_type);
CREATE INDEX IX_attachments_entity_id ON dbo.attachments(entity_id);
CREATE INDEX IX_attachments_created_at ON dbo.attachments(created_at);
CREATE INDEX IX_notifications_user_id ON dbo.notifications(user_id);
CREATE INDEX IX_notifications_entity_type ON dbo.notifications(entity_type);
CREATE INDEX IX_notifications_entity_id ON dbo.notifications(entity_id);
CREATE INDEX IX_notifications_created_at ON dbo.notifications(created_at);
CREATE INDEX IX_audit_logs_actor_id ON dbo.audit_logs(actor_id);
CREATE INDEX IX_audit_logs_entity_type ON dbo.audit_logs(entity_type);
CREATE INDEX IX_audit_logs_entity_id ON dbo.audit_logs(entity_id);
CREATE INDEX IX_audit_logs_created_at ON dbo.audit_logs(created_at);
CREATE INDEX IX_import_batches_entity_type ON dbo.import_batches(entity_type);
CREATE INDEX IX_import_batches_status ON dbo.import_batches(status);
CREATE INDEX IX_import_batches_created_at ON dbo.import_batches(created_at);
CREATE INDEX IX_import_errors_import_batch_id ON dbo.import_errors(import_batch_id);
CREATE INDEX IX_import_errors_created_at ON dbo.import_errors(created_at);
CREATE INDEX IX_backup_logs_status ON dbo.backup_logs(status);
GO

-- Indeks spasial dibuat setelah sistem referensi koordinat disepakati pengelola WebGIS PTM.
-- Contoh pola, aktifkan setelah validasi dan setelah kolom geography terisi data sah:
-- CREATE SPATIAL INDEX SIX_customers_location ON dbo.customers(location);
-- CREATE SPATIAL INDEX SIX_manholes_location ON dbo.manholes(location);
-- CREATE SPATIAL INDEX SIX_pipe_segments_geometry ON dbo.pipe_segments(geometry);
