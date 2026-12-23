BEGIN TRY

BEGIN TRAN;

-- CreateSchema
IF NOT EXISTS (SELECT * FROM sys.schemas WHERE name = N'dbo') EXEC sp_executesql N'CREATE SCHEMA [dbo];';

-- CreateTable
CREATE TABLE [dbo].[users] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [users_id_df] DEFAULT NEWSEQUENTIALID(),
    [username] NVARCHAR(100) NOT NULL,
    [full_name] NVARCHAR(255) NOT NULL,
    [email] NVARCHAR(255),
    [password_hash] NVARCHAR(255) NOT NULL,
    [role_code] NVARCHAR(50) NOT NULL,
    [is_active] BIT NOT NULL CONSTRAINT [users_is_active_df] DEFAULT 1,
    [failed_login_attempts] INT NOT NULL CONSTRAINT [users_failed_login_attempts_df] DEFAULT 0,
    [locked_until] DATETIME2,
    [last_login_at] DATETIME2,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [users_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    [created_by] UNIQUEIDENTIFIER,
    [updated_by] UNIQUEIDENTIFIER,
    CONSTRAINT [users_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [users_username_key] UNIQUE NONCLUSTERED ([username])
);

-- CreateTable
CREATE TABLE [dbo].[user_sessions] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [user_sessions_id_df] DEFAULT NEWSEQUENTIALID(),
    [user_id] UNIQUEIDENTIFIER NOT NULL,
    [token_hash] NVARCHAR(255) NOT NULL,
    [expires_at] DATETIME2 NOT NULL,
    [last_activity_at] DATETIME2 NOT NULL CONSTRAINT [user_sessions_last_activity_at_df] DEFAULT CURRENT_TIMESTAMP,
    [revoked_at] DATETIME2,
    [ip_address] NVARCHAR(100),
    [user_agent] NVARCHAR(255),
    [created_at] DATETIME2 NOT NULL CONSTRAINT [user_sessions_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [user_sessions_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [user_sessions_token_hash_key] UNIQUE NONCLUSTERED ([token_hash])
);

-- CreateTable
CREATE TABLE [dbo].[service_areas] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [service_areas_id_df] DEFAULT NEWSEQUENTIALID(),
    [code] NVARCHAR(100) NOT NULL,
    [name] NVARCHAR(255) NOT NULL,
    [description] NVARCHAR(max),
    [is_active] BIT NOT NULL CONSTRAINT [service_areas_is_active_df] DEFAULT 1,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [service_areas_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [service_areas_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [service_areas_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [dbo].[vehicle_fleets] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [vehicle_fleets_id_df] DEFAULT NEWSEQUENTIALID(),
    [code] NVARCHAR(100) NOT NULL,
    [plate_number] NVARCHAR(50) NOT NULL,
    [vehicle_type] NVARCHAR(255),
    [capacity_liter] DECIMAL(18,4),
    [status] NVARCHAR(50) NOT NULL,
    [is_active] BIT NOT NULL CONSTRAINT [vehicle_fleets_is_active_df] DEFAULT 1,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [vehicle_fleets_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [vehicle_fleets_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [vehicle_fleets_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [dbo].[waste_types] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [waste_types_id_df] DEFAULT NEWSEQUENTIALID(),
    [code] NVARCHAR(100) NOT NULL,
    [name] NVARCHAR(255) NOT NULL,
    [description] NVARCHAR(max),
    [is_active] BIT NOT NULL CONSTRAINT [waste_types_is_active_df] DEFAULT 1,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [waste_types_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [waste_types_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [waste_types_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [dbo].[complaint_categories] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [complaint_categories_id_df] DEFAULT NEWSEQUENTIALID(),
    [code] NVARCHAR(100) NOT NULL,
    [name] NVARCHAR(255) NOT NULL,
    [default_priority] NVARCHAR(50) NOT NULL,
    [sla_hours] INT,
    [is_active] BIT NOT NULL CONSTRAINT [complaint_categories_is_active_df] DEFAULT 1,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [complaint_categories_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [complaint_categories_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [complaint_categories_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [dbo].[tariff_configs] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [tariff_configs_id_df] DEFAULT NEWSEQUENTIALID(),
    [code] NVARCHAR(100) NOT NULL,
    [name] NVARCHAR(255) NOT NULL,
    [service_type] NVARCHAR(50) NOT NULL,
    [calculation_basis] NVARCHAR(100),
    [base_amount] BIGINT,
    [tax_percent] DECIMAL(18,4),
    [effective_from] DATE,
    [effective_to] DATE,
    [status] NVARCHAR(50) NOT NULL,
    [source_document] NVARCHAR(255),
    [created_at] DATETIME2 NOT NULL CONSTRAINT [tariff_configs_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    [created_by] UNIQUEIDENTIFIER,
    CONSTRAINT [tariff_configs_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [tariff_configs_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [dbo].[system_settings] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [system_settings_id_df] DEFAULT NEWSEQUENTIALID(),
    [setting_key] NVARCHAR(100) NOT NULL,
    [setting_value] NVARCHAR(255),
    [description] NVARCHAR(max),
    [updated_at] DATETIME2 NOT NULL,
    [updated_by] UNIQUEIDENTIFIER,
    CONSTRAINT [system_settings_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [system_settings_setting_key_key] UNIQUE NONCLUSTERED ([setting_key])
);

-- CreateTable
CREATE TABLE [dbo].[customers] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [customers_id_df] DEFAULT NEWSEQUENTIALID(),
    [customer_code] NVARCHAR(100) NOT NULL,
    [full_name] NVARCHAR(255) NOT NULL,
    [identity_number] NVARCHAR(100),
    [phone_number] NVARCHAR(100),
    [address] NVARCHAR(max) NOT NULL,
    [service_area_id] UNIQUEIDENTIFIER,
    [latitude] DECIMAL(10,7),
    [longitude] DECIMAL(10,7),
    [location] geography,
    [customer_status] NVARCHAR(50) NOT NULL,
    [service_type] NVARCHAR(50),
    [septic_tank_info] NVARCHAR(max),
    [notes] NVARCHAR(max),
    [is_active] BIT NOT NULL CONSTRAINT [customers_is_active_df] DEFAULT 1,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [customers_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    [created_by] UNIQUEIDENTIFIER,
    [updated_by] UNIQUEIDENTIFIER,
    CONSTRAINT [customers_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [customers_customer_code_key] UNIQUE NONCLUSTERED ([customer_code])
);

-- CreateTable
CREATE TABLE [dbo].[customer_surveys] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [customer_surveys_id_df] DEFAULT NEWSEQUENTIALID(),
    [survey_code] NVARCHAR(100) NOT NULL,
    [customer_id] UNIQUEIDENTIFIER,
    [surveyor_id] UNIQUEIDENTIFIER,
    [survey_date] DATETIME2 NOT NULL CONSTRAINT [customer_surveys_survey_date_df] DEFAULT CURRENT_TIMESTAMP,
    [status] NVARCHAR(50) NOT NULL,
    [house_condition] NVARCHAR(max),
    [septic_tank_condition] NVARCHAR(max),
    [septic_tank_capacity_liter] DECIMAL(18,4),
    [last_desludging_date] DATE,
    [willing_to_subscribe] BIT,
    [latitude] DECIMAL(10,7),
    [longitude] DECIMAL(10,7),
    [conclusion] NVARCHAR(max),
    [reviewer_id] UNIQUEIDENTIFIER,
    [reviewed_at] DATETIME2,
    [review_notes] NVARCHAR(max),
    [source_system] NVARCHAR(50) NOT NULL,
    [source_reference] NVARCHAR(255),
    [created_at] DATETIME2 NOT NULL CONSTRAINT [customer_surveys_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [customer_surveys_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [customer_surveys_survey_code_key] UNIQUE NONCLUSTERED ([survey_code])
);

-- CreateTable
CREATE TABLE [dbo].[service_requests] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [service_requests_id_df] DEFAULT NEWSEQUENTIALID(),
    [request_code] NVARCHAR(100) NOT NULL,
    [customer_id] UNIQUEIDENTIFIER NOT NULL,
    [service_type] NVARCHAR(50) NOT NULL,
    [requested_at] DATETIME2 NOT NULL CONSTRAINT [service_requests_requested_at_df] DEFAULT CURRENT_TIMESTAMP,
    [channel] NVARCHAR(50),
    [description] NVARCHAR(max),
    [verification_status] NVARCHAR(50) NOT NULL,
    [verified_by] UNIQUEIDENTIFIER,
    [verified_at] DATETIME2,
    [verification_notes] NVARCHAR(max),
    [status] NVARCHAR(50) NOT NULL,
    [cancel_reason] NVARCHAR(max),
    [created_at] DATETIME2 NOT NULL CONSTRAINT [service_requests_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    [created_by] UNIQUEIDENTIFIER,
    CONSTRAINT [service_requests_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [service_requests_request_code_key] UNIQUE NONCLUSTERED ([request_code])
);

-- CreateTable
CREATE TABLE [dbo].[desludging_schedules] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [desludging_schedules_id_df] DEFAULT NEWSEQUENTIALID(),
    [schedule_code] NVARCHAR(100) NOT NULL,
    [service_request_id] UNIQUEIDENTIFIER NOT NULL,
    [vehicle_fleet_id] UNIQUEIDENTIFIER,
    [scheduled_start] DATETIME2 NOT NULL,
    [scheduled_end] DATETIME2,
    [status] NVARCHAR(50) NOT NULL,
    [started_at] DATETIME2,
    [completed_at] DATETIME2,
    [volume_liter] DECIMAL(18,4),
    [officer_notes] NVARCHAR(max),
    [confirmed_by] UNIQUEIDENTIFIER,
    [confirmed_at] DATETIME2,
    [confirmation_notes] NVARCHAR(max),
    [cancel_reason] NVARCHAR(max),
    [next_due_date] DATE,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [desludging_schedules_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    [created_by] UNIQUEIDENTIFIER,
    CONSTRAINT [desludging_schedules_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [desludging_schedules_schedule_code_key] UNIQUE NONCLUSTERED ([schedule_code])
);

-- CreateTable
CREATE TABLE [dbo].[schedule_officers] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [schedule_officers_id_df] DEFAULT NEWSEQUENTIALID(),
    [desludging_schedule_id] UNIQUEIDENTIFIER NOT NULL,
    [user_id] UNIQUEIDENTIFIER NOT NULL,
    [assignment_role] NVARCHAR(255),
    [created_at] DATETIME2 NOT NULL CONSTRAINT [schedule_officers_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [schedule_officers_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[third_party_companies] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [third_party_companies_id_df] DEFAULT NEWSEQUENTIALID(),
    [company_code] NVARCHAR(100) NOT NULL,
    [name] NVARCHAR(255) NOT NULL,
    [contact_person] NVARCHAR(255),
    [phone_number] NVARCHAR(100),
    [address] NVARCHAR(max),
    [is_active] BIT NOT NULL CONSTRAINT [third_party_companies_is_active_df] DEFAULT 1,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [third_party_companies_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [third_party_companies_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [third_party_companies_company_code_key] UNIQUE NONCLUSTERED ([company_code])
);

-- CreateTable
CREATE TABLE [dbo].[company_vehicles] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [company_vehicles_id_df] DEFAULT NEWSEQUENTIALID(),
    [third_party_company_id] UNIQUEIDENTIFIER NOT NULL,
    [plate_number] NVARCHAR(50) NOT NULL,
    [vehicle_type] NVARCHAR(255),
    [capacity_liter] DECIMAL(18,4),
    [is_active] BIT NOT NULL CONSTRAINT [company_vehicles_is_active_df] DEFAULT 1,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [company_vehicles_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [company_vehicles_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[waste_disposals] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [waste_disposals_id_df] DEFAULT NEWSEQUENTIALID(),
    [transaction_code] NVARCHAR(100) NOT NULL,
    [third_party_company_id] UNIQUEIDENTIFIER NOT NULL,
    [company_vehicle_id] UNIQUEIDENTIFIER,
    [waste_type_id] UNIQUEIDENTIFIER,
    [waste_origin] NVARCHAR(255),
    [volume_liter] DECIMAL(18,4),
    [tariff_config_id] UNIQUEIDENTIFIER,
    [base_amount] BIGINT,
    [tax_amount] BIGINT,
    [total_amount] BIGINT,
    [payment_status] NVARCHAR(50) NOT NULL,
    [status] NVARCHAR(50) NOT NULL,
    [disposed_at] DATETIME2 NOT NULL CONSTRAINT [waste_disposals_disposed_at_df] DEFAULT CURRENT_TIMESTAMP,
    [notes] NVARCHAR(max),
    [cancel_reason] NVARCHAR(max),
    [cancel_approved_by] UNIQUEIDENTIFIER,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [waste_disposals_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    [created_by] UNIQUEIDENTIFIER,
    CONSTRAINT [waste_disposals_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [waste_disposals_transaction_code_key] UNIQUE NONCLUSTERED ([transaction_code])
);

-- CreateTable
CREATE TABLE [dbo].[receipts] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [receipts_id_df] DEFAULT NEWSEQUENTIALID(),
    [receipt_number] NVARCHAR(100) NOT NULL,
    [waste_disposal_id] UNIQUEIDENTIFIER NOT NULL,
    [issued_by] UNIQUEIDENTIFIER,
    [issued_at] DATETIME2 NOT NULL CONSTRAINT [receipts_issued_at_df] DEFAULT CURRENT_TIMESTAMP,
    [total_amount] BIGINT,
    [status] NVARCHAR(50) NOT NULL,
    [cancel_reason] NVARCHAR(max),
    [cancel_approved_by] UNIQUEIDENTIFIER,
    [reprint_count] INT NOT NULL CONSTRAINT [receipts_reprint_count_df] DEFAULT 0,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [receipts_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [receipts_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [receipts_receipt_number_key] UNIQUE NONCLUSTERED ([receipt_number])
);

-- CreateTable
CREATE TABLE [dbo].[complaints] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [complaints_id_df] DEFAULT NEWSEQUENTIALID(),
    [ticket_code] NVARCHAR(100) NOT NULL,
    [customer_id] UNIQUEIDENTIFIER,
    [complaint_category_id] UNIQUEIDENTIFIER,
    [channel] NVARCHAR(50) NOT NULL,
    [priority] NVARCHAR(50) NOT NULL,
    [title] NVARCHAR(255) NOT NULL,
    [description] NVARCHAR(max) NOT NULL,
    [status] NVARCHAR(50) NOT NULL,
    [assigned_to] UNIQUEIDENTIFIER,
    [assigned_unit] NVARCHAR(255),
    [due_at] DATETIME2,
    [resolved_at] DATETIME2,
    [closed_at] DATETIME2,
    [closed_by] UNIQUEIDENTIFIER,
    [reopen_reason] NVARCHAR(max),
    [created_at] DATETIME2 NOT NULL CONSTRAINT [complaints_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    [created_by] UNIQUEIDENTIFIER,
    CONSTRAINT [complaints_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [complaints_ticket_code_key] UNIQUE NONCLUSTERED ([ticket_code])
);

-- CreateTable
CREATE TABLE [dbo].[complaint_actions] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [complaint_actions_id_df] DEFAULT NEWSEQUENTIALID(),
    [complaint_id] UNIQUEIDENTIFIER NOT NULL,
    [actor_id] UNIQUEIDENTIFIER,
    [action_type] NVARCHAR(50) NOT NULL,
    [description] NVARCHAR(max) NOT NULL,
    [status_before] NVARCHAR(255),
    [status_after] NVARCHAR(255),
    [created_at] DATETIME2 NOT NULL CONSTRAINT [complaint_actions_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [complaint_actions_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[assets] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [assets_id_df] DEFAULT NEWSEQUENTIALID(),
    [asset_code] NVARCHAR(100) NOT NULL,
    [name] NVARCHAR(255) NOT NULL,
    [asset_type] NVARCHAR(255),
    [location_name] NVARCHAR(255),
    [status] NVARCHAR(50) NOT NULL,
    [source_system] NVARCHAR(50) NOT NULL,
    [source_reference] NVARCHAR(255),
    [last_synced_at] DATETIME2,
    [notes] NVARCHAR(max),
    [is_active] BIT NOT NULL CONSTRAINT [assets_is_active_df] DEFAULT 1,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [assets_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [assets_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [assets_asset_code_key] UNIQUE NONCLUSTERED ([asset_code])
);

-- CreateTable
CREATE TABLE [dbo].[asset_maintenance_logs] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [asset_maintenance_logs_id_df] DEFAULT NEWSEQUENTIALID(),
    [asset_id] UNIQUEIDENTIFIER NOT NULL,
    [log_type] NVARCHAR(50) NOT NULL,
    [occurred_at] DATETIME2 NOT NULL CONSTRAINT [asset_maintenance_logs_occurred_at_df] DEFAULT CURRENT_TIMESTAMP,
    [description] NVARCHAR(max) NOT NULL,
    [action_taken] NVARCHAR(max),
    [status] NVARCHAR(50) NOT NULL,
    [reported_by] UNIQUEIDENTIFIER,
    [resolved_at] DATETIME2,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [asset_maintenance_logs_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [asset_maintenance_logs_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[scada_points] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [scada_points_id_df] DEFAULT NEWSEQUENTIALID(),
    [point_code] NVARCHAR(100) NOT NULL,
    [asset_id] UNIQUEIDENTIFIER,
    [parameter_name] NVARCHAR(255) NOT NULL,
    [unit] NVARCHAR(50),
    [min_normal_value] DECIMAL(18,4),
    [max_normal_value] DECIMAL(18,4),
    [source_reference] NVARCHAR(255),
    [is_active] BIT NOT NULL CONSTRAINT [scada_points_is_active_df] DEFAULT 1,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [scada_points_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [scada_points_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [scada_points_point_code_key] UNIQUE NONCLUSTERED ([point_code])
);

-- CreateTable
CREATE TABLE [dbo].[scada_readings] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [scada_readings_id_df] DEFAULT NEWSEQUENTIALID(),
    [scada_point_id] UNIQUEIDENTIFIER NOT NULL,
    [reading_at] DATETIME2 NOT NULL CONSTRAINT [scada_readings_reading_at_df] DEFAULT CURRENT_TIMESTAMP,
    [value] DECIMAL(18,4) NOT NULL,
    [quality_flag] NVARCHAR(50) NOT NULL,
    [source_system] NVARCHAR(50) NOT NULL,
    [received_at] DATETIME2 NOT NULL CONSTRAINT [scada_readings_received_at_df] DEFAULT CURRENT_TIMESTAMP,
    [raw_reference] NVARCHAR(255),
    [created_at] DATETIME2 NOT NULL CONSTRAINT [scada_readings_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [scada_readings_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[operational_notes] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [operational_notes_id_df] DEFAULT NEWSEQUENTIALID(),
    [note_date] DATE NOT NULL CONSTRAINT [operational_notes_note_date_df] DEFAULT CURRENT_TIMESTAMP,
    [asset_id] UNIQUEIDENTIFIER,
    [title] NVARCHAR(255) NOT NULL,
    [description] NVARCHAR(max) NOT NULL,
    [created_by] UNIQUEIDENTIFIER,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [operational_notes_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [operational_notes_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[pipe_segments] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [pipe_segments_id_df] DEFAULT NEWSEQUENTIALID(),
    [pipe_code] NVARCHAR(100) NOT NULL,
    [service_area_id] UNIQUEIDENTIFIER,
    [material] NVARCHAR(255),
    [diameter_mm] DECIMAL(18,4),
    [length_meter] DECIMAL(18,4),
    [condition_status] NVARCHAR(50),
    [geometry_geojson] NVARCHAR(max),
    [geometry] geography,
    [source_system] NVARCHAR(50) NOT NULL,
    [source_reference] NVARCHAR(255),
    [last_synced_at] DATETIME2,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [pipe_segments_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    CONSTRAINT [pipe_segments_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [pipe_segments_pipe_code_key] UNIQUE NONCLUSTERED ([pipe_code])
);

-- CreateTable
CREATE TABLE [dbo].[manholes] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [manholes_id_df] DEFAULT NEWSEQUENTIALID(),
    [manhole_code] NVARCHAR(100) NOT NULL,
    [service_area_id] UNIQUEIDENTIFIER,
    [pipe_segment_id] UNIQUEIDENTIFIER,
    [latitude] DECIMAL(10,7),
    [longitude] DECIMAL(10,7),
    [location] geography,
    [condition_status] NVARCHAR(50) NOT NULL,
    [update_status] NVARCHAR(50) NOT NULL,
    [last_inspected_at] DATETIME2,
    [notes] NVARCHAR(max),
    [source_system] NVARCHAR(50) NOT NULL,
    [source_reference] NVARCHAR(255),
    [last_synced_at] DATETIME2,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [manholes_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [updated_at] DATETIME2 NOT NULL,
    [updated_by] UNIQUEIDENTIFIER,
    CONSTRAINT [manholes_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [manholes_manhole_code_key] UNIQUE NONCLUSTERED ([manhole_code])
);

-- CreateTable
CREATE TABLE [dbo].[manhole_updates] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [manhole_updates_id_df] DEFAULT NEWSEQUENTIALID(),
    [manhole_id] UNIQUEIDENTIFIER NOT NULL,
    [actor_id] UNIQUEIDENTIFIER,
    [condition_before] NVARCHAR(50),
    [condition_after] NVARCHAR(50) NOT NULL,
    [description] NVARCHAR(max) NOT NULL,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [manhole_updates_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [manhole_updates_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[attachments] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [attachments_id_df] DEFAULT NEWSEQUENTIALID(),
    [entity_type] NVARCHAR(50) NOT NULL,
    [entity_id] UNIQUEIDENTIFIER NOT NULL,
    [file_name] NVARCHAR(255) NOT NULL,
    [storage_path] NVARCHAR(255) NOT NULL,
    [mime_type] NVARCHAR(100) NOT NULL,
    [file_size_bytes] BIGINT NOT NULL,
    [uploaded_by] UNIQUEIDENTIFIER,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [attachments_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [is_active] BIT NOT NULL CONSTRAINT [attachments_is_active_df] DEFAULT 1,
    CONSTRAINT [attachments_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[notifications] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [notifications_id_df] DEFAULT NEWSEQUENTIALID(),
    [user_id] UNIQUEIDENTIFIER NOT NULL,
    [title] NVARCHAR(255) NOT NULL,
    [message] NVARCHAR(max) NOT NULL,
    [entity_type] NVARCHAR(50),
    [entity_id] UNIQUEIDENTIFIER,
    [is_read] BIT NOT NULL CONSTRAINT [notifications_is_read_df] DEFAULT 0,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [notifications_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [read_at] DATETIME2,
    CONSTRAINT [notifications_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[audit_logs] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [audit_logs_id_df] DEFAULT NEWSEQUENTIALID(),
    [actor_id] UNIQUEIDENTIFIER,
    [action] NVARCHAR(50) NOT NULL,
    [entity_type] NVARCHAR(50) NOT NULL,
    [entity_id] UNIQUEIDENTIFIER,
    [old_values] NVARCHAR(max),
    [new_values] NVARCHAR(max),
    [ip_address] NVARCHAR(100),
    [user_agent] NVARCHAR(255),
    [created_at] DATETIME2 NOT NULL CONSTRAINT [audit_logs_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [audit_logs_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[import_batches] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [import_batches_id_df] DEFAULT NEWSEQUENTIALID(),
    [source_system] NVARCHAR(50) NOT NULL,
    [entity_type] NVARCHAR(50) NOT NULL,
    [file_name] NVARCHAR(255),
    [status] NVARCHAR(50) NOT NULL,
    [total_rows] INT NOT NULL CONSTRAINT [import_batches_total_rows_df] DEFAULT 0,
    [success_rows] INT NOT NULL CONSTRAINT [import_batches_success_rows_df] DEFAULT 0,
    [failed_rows] INT NOT NULL CONSTRAINT [import_batches_failed_rows_df] DEFAULT 0,
    [created_by] UNIQUEIDENTIFIER,
    [created_at] DATETIME2 NOT NULL CONSTRAINT [import_batches_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    [completed_at] DATETIME2,
    CONSTRAINT [import_batches_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[import_errors] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [import_errors_id_df] DEFAULT NEWSEQUENTIALID(),
    [import_batch_id] UNIQUEIDENTIFIER NOT NULL,
    [row_number] INT NOT NULL,
    [field_name] NVARCHAR(255),
    [error_message] NVARCHAR(max) NOT NULL,
    [raw_data] NVARCHAR(max),
    [created_at] DATETIME2 NOT NULL CONSTRAINT [import_errors_created_at_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [import_errors_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[backup_logs] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [backup_logs_id_df] DEFAULT NEWSEQUENTIALID(),
    [backup_type] NVARCHAR(50) NOT NULL,
    [status] NVARCHAR(50) NOT NULL,
    [storage_path] NVARCHAR(255),
    [started_at] DATETIME2 NOT NULL CONSTRAINT [backup_logs_started_at_df] DEFAULT CURRENT_TIMESTAMP,
    [completed_at] DATETIME2,
    [notes] NVARCHAR(max),
    [created_by] UNIQUEIDENTIFIER,
    CONSTRAINT [backup_logs_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [users_email_idx] ON [dbo].[users]([email]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [users_role_code_idx] ON [dbo].[users]([role_code]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [users_created_at_idx] ON [dbo].[users]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [user_sessions_user_id_idx] ON [dbo].[user_sessions]([user_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [user_sessions_expires_at_idx] ON [dbo].[user_sessions]([expires_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [user_sessions_revoked_at_idx] ON [dbo].[user_sessions]([revoked_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [service_areas_created_at_idx] ON [dbo].[service_areas]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [vehicle_fleets_status_idx] ON [dbo].[vehicle_fleets]([status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [vehicle_fleets_created_at_idx] ON [dbo].[vehicle_fleets]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [waste_types_created_at_idx] ON [dbo].[waste_types]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [complaint_categories_created_at_idx] ON [dbo].[complaint_categories]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [tariff_configs_status_idx] ON [dbo].[tariff_configs]([status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [tariff_configs_created_at_idx] ON [dbo].[tariff_configs]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [customers_service_area_id_idx] ON [dbo].[customers]([service_area_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [customers_customer_status_idx] ON [dbo].[customers]([customer_status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [customers_created_at_idx] ON [dbo].[customers]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [customer_surveys_customer_id_idx] ON [dbo].[customer_surveys]([customer_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [customer_surveys_surveyor_id_idx] ON [dbo].[customer_surveys]([surveyor_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [customer_surveys_survey_date_idx] ON [dbo].[customer_surveys]([survey_date]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [customer_surveys_status_idx] ON [dbo].[customer_surveys]([status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [customer_surveys_reviewer_id_idx] ON [dbo].[customer_surveys]([reviewer_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [customer_surveys_created_at_idx] ON [dbo].[customer_surveys]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [service_requests_customer_id_idx] ON [dbo].[service_requests]([customer_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [service_requests_requested_at_idx] ON [dbo].[service_requests]([requested_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [service_requests_verification_status_idx] ON [dbo].[service_requests]([verification_status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [service_requests_status_idx] ON [dbo].[service_requests]([status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [service_requests_created_at_idx] ON [dbo].[service_requests]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [desludging_schedules_service_request_id_idx] ON [dbo].[desludging_schedules]([service_request_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [desludging_schedules_vehicle_fleet_id_idx] ON [dbo].[desludging_schedules]([vehicle_fleet_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [desludging_schedules_scheduled_start_idx] ON [dbo].[desludging_schedules]([scheduled_start]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [desludging_schedules_status_idx] ON [dbo].[desludging_schedules]([status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [desludging_schedules_created_at_idx] ON [dbo].[desludging_schedules]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [schedule_officers_desludging_schedule_id_idx] ON [dbo].[schedule_officers]([desludging_schedule_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [schedule_officers_user_id_idx] ON [dbo].[schedule_officers]([user_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [schedule_officers_created_at_idx] ON [dbo].[schedule_officers]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [third_party_companies_created_at_idx] ON [dbo].[third_party_companies]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [company_vehicles_third_party_company_id_idx] ON [dbo].[company_vehicles]([third_party_company_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [company_vehicles_created_at_idx] ON [dbo].[company_vehicles]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [waste_disposals_third_party_company_id_idx] ON [dbo].[waste_disposals]([third_party_company_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [waste_disposals_company_vehicle_id_idx] ON [dbo].[waste_disposals]([company_vehicle_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [waste_disposals_waste_type_id_idx] ON [dbo].[waste_disposals]([waste_type_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [waste_disposals_tariff_config_id_idx] ON [dbo].[waste_disposals]([tariff_config_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [waste_disposals_payment_status_idx] ON [dbo].[waste_disposals]([payment_status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [waste_disposals_status_idx] ON [dbo].[waste_disposals]([status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [waste_disposals_disposed_at_idx] ON [dbo].[waste_disposals]([disposed_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [waste_disposals_created_at_idx] ON [dbo].[waste_disposals]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [receipts_waste_disposal_id_idx] ON [dbo].[receipts]([waste_disposal_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [receipts_status_idx] ON [dbo].[receipts]([status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [receipts_created_at_idx] ON [dbo].[receipts]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [complaints_customer_id_idx] ON [dbo].[complaints]([customer_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [complaints_complaint_category_id_idx] ON [dbo].[complaints]([complaint_category_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [complaints_status_idx] ON [dbo].[complaints]([status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [complaints_due_at_idx] ON [dbo].[complaints]([due_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [complaints_created_at_idx] ON [dbo].[complaints]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [complaint_actions_complaint_id_idx] ON [dbo].[complaint_actions]([complaint_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [complaint_actions_actor_id_idx] ON [dbo].[complaint_actions]([actor_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [complaint_actions_created_at_idx] ON [dbo].[complaint_actions]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [assets_status_idx] ON [dbo].[assets]([status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [assets_created_at_idx] ON [dbo].[assets]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [asset_maintenance_logs_asset_id_idx] ON [dbo].[asset_maintenance_logs]([asset_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [asset_maintenance_logs_status_idx] ON [dbo].[asset_maintenance_logs]([status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [asset_maintenance_logs_created_at_idx] ON [dbo].[asset_maintenance_logs]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [scada_points_asset_id_idx] ON [dbo].[scada_points]([asset_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [scada_points_created_at_idx] ON [dbo].[scada_points]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [scada_readings_scada_point_id_reading_at_idx] ON [dbo].[scada_readings]([scada_point_id], [reading_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [scada_readings_reading_at_idx] ON [dbo].[scada_readings]([reading_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [scada_readings_quality_flag_idx] ON [dbo].[scada_readings]([quality_flag]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [scada_readings_created_at_idx] ON [dbo].[scada_readings]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [operational_notes_asset_id_idx] ON [dbo].[operational_notes]([asset_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [operational_notes_created_at_idx] ON [dbo].[operational_notes]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [pipe_segments_service_area_id_idx] ON [dbo].[pipe_segments]([service_area_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [pipe_segments_condition_status_idx] ON [dbo].[pipe_segments]([condition_status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [pipe_segments_created_at_idx] ON [dbo].[pipe_segments]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [manholes_service_area_id_idx] ON [dbo].[manholes]([service_area_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [manholes_pipe_segment_id_idx] ON [dbo].[manholes]([pipe_segment_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [manholes_condition_status_idx] ON [dbo].[manholes]([condition_status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [manholes_update_status_idx] ON [dbo].[manholes]([update_status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [manholes_created_at_idx] ON [dbo].[manholes]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [manhole_updates_manhole_id_idx] ON [dbo].[manhole_updates]([manhole_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [manhole_updates_actor_id_idx] ON [dbo].[manhole_updates]([actor_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [manhole_updates_created_at_idx] ON [dbo].[manhole_updates]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [attachments_entity_type_idx] ON [dbo].[attachments]([entity_type]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [attachments_entity_id_idx] ON [dbo].[attachments]([entity_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [attachments_created_at_idx] ON [dbo].[attachments]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [notifications_user_id_idx] ON [dbo].[notifications]([user_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [notifications_entity_type_idx] ON [dbo].[notifications]([entity_type]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [notifications_entity_id_idx] ON [dbo].[notifications]([entity_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [notifications_created_at_idx] ON [dbo].[notifications]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [audit_logs_actor_id_idx] ON [dbo].[audit_logs]([actor_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [audit_logs_entity_type_idx] ON [dbo].[audit_logs]([entity_type]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [audit_logs_entity_id_idx] ON [dbo].[audit_logs]([entity_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [audit_logs_created_at_idx] ON [dbo].[audit_logs]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [import_batches_entity_type_idx] ON [dbo].[import_batches]([entity_type]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [import_batches_status_idx] ON [dbo].[import_batches]([status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [import_batches_created_at_idx] ON [dbo].[import_batches]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [import_errors_import_batch_id_idx] ON [dbo].[import_errors]([import_batch_id]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [import_errors_created_at_idx] ON [dbo].[import_errors]([created_at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [backup_logs_status_idx] ON [dbo].[backup_logs]([status]);

-- AddForeignKey
ALTER TABLE [dbo].[users] ADD CONSTRAINT [users_created_by_fkey] FOREIGN KEY ([created_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[users] ADD CONSTRAINT [users_updated_by_fkey] FOREIGN KEY ([updated_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[user_sessions] ADD CONSTRAINT [user_sessions_user_id_fkey] FOREIGN KEY ([user_id]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[tariff_configs] ADD CONSTRAINT [tariff_configs_created_by_fkey] FOREIGN KEY ([created_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[system_settings] ADD CONSTRAINT [system_settings_updated_by_fkey] FOREIGN KEY ([updated_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[customers] ADD CONSTRAINT [customers_service_area_id_fkey] FOREIGN KEY ([service_area_id]) REFERENCES [dbo].[service_areas]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[customers] ADD CONSTRAINT [customers_created_by_fkey] FOREIGN KEY ([created_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[customers] ADD CONSTRAINT [customers_updated_by_fkey] FOREIGN KEY ([updated_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[customer_surveys] ADD CONSTRAINT [customer_surveys_customer_id_fkey] FOREIGN KEY ([customer_id]) REFERENCES [dbo].[customers]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[customer_surveys] ADD CONSTRAINT [customer_surveys_surveyor_id_fkey] FOREIGN KEY ([surveyor_id]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[customer_surveys] ADD CONSTRAINT [customer_surveys_reviewer_id_fkey] FOREIGN KEY ([reviewer_id]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[service_requests] ADD CONSTRAINT [service_requests_customer_id_fkey] FOREIGN KEY ([customer_id]) REFERENCES [dbo].[customers]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[service_requests] ADD CONSTRAINT [service_requests_verified_by_fkey] FOREIGN KEY ([verified_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[service_requests] ADD CONSTRAINT [service_requests_created_by_fkey] FOREIGN KEY ([created_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[desludging_schedules] ADD CONSTRAINT [desludging_schedules_service_request_id_fkey] FOREIGN KEY ([service_request_id]) REFERENCES [dbo].[service_requests]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[desludging_schedules] ADD CONSTRAINT [desludging_schedules_vehicle_fleet_id_fkey] FOREIGN KEY ([vehicle_fleet_id]) REFERENCES [dbo].[vehicle_fleets]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[desludging_schedules] ADD CONSTRAINT [desludging_schedules_confirmed_by_fkey] FOREIGN KEY ([confirmed_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[desludging_schedules] ADD CONSTRAINT [desludging_schedules_created_by_fkey] FOREIGN KEY ([created_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[schedule_officers] ADD CONSTRAINT [schedule_officers_desludging_schedule_id_fkey] FOREIGN KEY ([desludging_schedule_id]) REFERENCES [dbo].[desludging_schedules]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[schedule_officers] ADD CONSTRAINT [schedule_officers_user_id_fkey] FOREIGN KEY ([user_id]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[company_vehicles] ADD CONSTRAINT [company_vehicles_third_party_company_id_fkey] FOREIGN KEY ([third_party_company_id]) REFERENCES [dbo].[third_party_companies]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[waste_disposals] ADD CONSTRAINT [waste_disposals_third_party_company_id_fkey] FOREIGN KEY ([third_party_company_id]) REFERENCES [dbo].[third_party_companies]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[waste_disposals] ADD CONSTRAINT [waste_disposals_company_vehicle_id_fkey] FOREIGN KEY ([company_vehicle_id]) REFERENCES [dbo].[company_vehicles]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[waste_disposals] ADD CONSTRAINT [waste_disposals_waste_type_id_fkey] FOREIGN KEY ([waste_type_id]) REFERENCES [dbo].[waste_types]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[waste_disposals] ADD CONSTRAINT [waste_disposals_tariff_config_id_fkey] FOREIGN KEY ([tariff_config_id]) REFERENCES [dbo].[tariff_configs]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[waste_disposals] ADD CONSTRAINT [waste_disposals_cancel_approved_by_fkey] FOREIGN KEY ([cancel_approved_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[waste_disposals] ADD CONSTRAINT [waste_disposals_created_by_fkey] FOREIGN KEY ([created_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[receipts] ADD CONSTRAINT [receipts_waste_disposal_id_fkey] FOREIGN KEY ([waste_disposal_id]) REFERENCES [dbo].[waste_disposals]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[receipts] ADD CONSTRAINT [receipts_issued_by_fkey] FOREIGN KEY ([issued_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[receipts] ADD CONSTRAINT [receipts_cancel_approved_by_fkey] FOREIGN KEY ([cancel_approved_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[complaints] ADD CONSTRAINT [complaints_customer_id_fkey] FOREIGN KEY ([customer_id]) REFERENCES [dbo].[customers]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[complaints] ADD CONSTRAINT [complaints_complaint_category_id_fkey] FOREIGN KEY ([complaint_category_id]) REFERENCES [dbo].[complaint_categories]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[complaints] ADD CONSTRAINT [complaints_assigned_to_fkey] FOREIGN KEY ([assigned_to]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[complaints] ADD CONSTRAINT [complaints_closed_by_fkey] FOREIGN KEY ([closed_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[complaints] ADD CONSTRAINT [complaints_created_by_fkey] FOREIGN KEY ([created_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[complaint_actions] ADD CONSTRAINT [complaint_actions_complaint_id_fkey] FOREIGN KEY ([complaint_id]) REFERENCES [dbo].[complaints]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[complaint_actions] ADD CONSTRAINT [complaint_actions_actor_id_fkey] FOREIGN KEY ([actor_id]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[asset_maintenance_logs] ADD CONSTRAINT [asset_maintenance_logs_asset_id_fkey] FOREIGN KEY ([asset_id]) REFERENCES [dbo].[assets]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[asset_maintenance_logs] ADD CONSTRAINT [asset_maintenance_logs_reported_by_fkey] FOREIGN KEY ([reported_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[scada_points] ADD CONSTRAINT [scada_points_asset_id_fkey] FOREIGN KEY ([asset_id]) REFERENCES [dbo].[assets]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[scada_readings] ADD CONSTRAINT [scada_readings_scada_point_id_fkey] FOREIGN KEY ([scada_point_id]) REFERENCES [dbo].[scada_points]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[operational_notes] ADD CONSTRAINT [operational_notes_asset_id_fkey] FOREIGN KEY ([asset_id]) REFERENCES [dbo].[assets]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[operational_notes] ADD CONSTRAINT [operational_notes_created_by_fkey] FOREIGN KEY ([created_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[pipe_segments] ADD CONSTRAINT [pipe_segments_service_area_id_fkey] FOREIGN KEY ([service_area_id]) REFERENCES [dbo].[service_areas]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[manholes] ADD CONSTRAINT [manholes_service_area_id_fkey] FOREIGN KEY ([service_area_id]) REFERENCES [dbo].[service_areas]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[manholes] ADD CONSTRAINT [manholes_pipe_segment_id_fkey] FOREIGN KEY ([pipe_segment_id]) REFERENCES [dbo].[pipe_segments]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[manholes] ADD CONSTRAINT [manholes_updated_by_fkey] FOREIGN KEY ([updated_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[manhole_updates] ADD CONSTRAINT [manhole_updates_manhole_id_fkey] FOREIGN KEY ([manhole_id]) REFERENCES [dbo].[manholes]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[manhole_updates] ADD CONSTRAINT [manhole_updates_actor_id_fkey] FOREIGN KEY ([actor_id]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[attachments] ADD CONSTRAINT [attachments_uploaded_by_fkey] FOREIGN KEY ([uploaded_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[notifications] ADD CONSTRAINT [notifications_user_id_fkey] FOREIGN KEY ([user_id]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[audit_logs] ADD CONSTRAINT [audit_logs_actor_id_fkey] FOREIGN KEY ([actor_id]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[import_batches] ADD CONSTRAINT [import_batches_created_by_fkey] FOREIGN KEY ([created_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[import_errors] ADD CONSTRAINT [import_errors_import_batch_id_fkey] FOREIGN KEY ([import_batch_id]) REFERENCES [dbo].[import_batches]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[backup_logs] ADD CONSTRAINT [backup_logs_created_by_fkey] FOREIGN KEY ([created_by]) REFERENCES [dbo].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- Filtered Unique Indexes (SQL Server)
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'UQ_users_email_not_null' AND object_id = OBJECT_ID(N'[dbo].[users]')
)
CREATE UNIQUE NONCLUSTERED INDEX [UQ_users_email_not_null]
ON [dbo].[users]([email])
WHERE [email] IS NOT NULL;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'UQ_receipts_active_waste_disposal' AND object_id = OBJECT_ID(N'[dbo].[receipts]')
)
CREATE UNIQUE NONCLUSTERED INDEX [UQ_receipts_active_waste_disposal]
ON [dbo].[receipts]([waste_disposal_id])
WHERE [status] = N'AKTIF';

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH

