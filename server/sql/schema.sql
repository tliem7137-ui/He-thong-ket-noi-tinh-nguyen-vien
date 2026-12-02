-- ============================================================================
-- HỆ THỐNG KẾT NỐI TÌNH NGUYỆN VIÊN (V-CONNECT)
-- CSDL SQL Server theo Chương III - Phân tích Thiết kế Hệ thống (23 bảng)
-- Database: VOLUNTEER_CONNECTION_SYSTEM
-- ============================================================================

IF DB_ID(N'VOLUNTEER_CONNECTION_SYSTEM') IS NULL
BEGIN
    CREATE DATABASE [VOLUNTEER_CONNECTION_SYSTEM];
END
GO

USE [VOLUNTEER_CONNECTION_SYSTEM];
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. users (Bảng 3.1.1)
IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.users (
        user_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_users PRIMARY KEY,
        username VARCHAR(100) NOT NULL CONSTRAINT UQ_users_username UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        full_name NVARCHAR(100) NOT NULL,
        email VARCHAR(254) NOT NULL CONSTRAINT UQ_users_email UNIQUE,
        phone VARCHAR(20) NULL,
        status VARCHAR(20) NOT NULL CONSTRAINT DF_users_status DEFAULT ('ACTIVE'),
        created_at DATETIME2 NOT NULL CONSTRAINT DF_users_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_users_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_users_status CHECK (status IN ('ACTIVE', 'LOCKED', 'DISABLED'))
    );
    CREATE UNIQUE NONCLUSTERED INDEX UQ_users_phone_filtered ON dbo.users(phone) WHERE phone IS NOT NULL;
END
GO

-- 2. roles (Bảng 3.1.2)
IF OBJECT_ID(N'dbo.roles', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.roles (
        role_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_roles PRIMARY KEY,
        role_code VARCHAR(30) NOT NULL CONSTRAINT UQ_roles_code UNIQUE,
        role_name NVARCHAR(100) NOT NULL,
        description NVARCHAR(500) NULL,
        CONSTRAINT CK_roles_code CHECK (role_code IN ('VOLUNTEER', 'ORGANIZER', 'COORDINATOR', 'ADMIN'))
    );
END
GO

-- 3. user_roles (Bảng 3.1.3)
IF OBJECT_ID(N'dbo.user_roles', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.user_roles (
        user_role_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_user_roles PRIMARY KEY,
        user_id INT NOT NULL CONSTRAINT UQ_user_roles_user UNIQUE,
        role_id INT NOT NULL,
        assigned_at DATETIME2 NOT NULL CONSTRAINT DF_user_roles_assigned_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_user_roles_user FOREIGN KEY (user_id) REFERENCES dbo.users(user_id),
        CONSTRAINT FK_user_roles_role FOREIGN KEY (role_id) REFERENCES dbo.roles(role_id)
    );
END
GO

-- 4. organizations (Bảng 3.1.4)
IF OBJECT_ID(N'dbo.organizations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.organizations (
        organization_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_organizations PRIMARY KEY,
        organization_code VARCHAR(50) NOT NULL CONSTRAINT UQ_organizations_code UNIQUE,
        organization_name NVARCHAR(255) NOT NULL,
        description NVARCHAR(MAX) NULL,
        contact_email VARCHAR(254) NOT NULL,
        contact_phone VARCHAR(20) NULL,
        status VARCHAR(20) NOT NULL CONSTRAINT DF_organizations_status DEFAULT ('PENDING'),
        created_at DATETIME2 NOT NULL CONSTRAINT DF_organizations_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_organizations_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_organizations_status CHECK (status IN ('PENDING', 'ACTIVE', 'SUSPENDED'))
    );
END
GO

-- 8. program_categories (Bảng 3.1.8 - tạo trước volunteer_profiles & programs vì FK)
IF OBJECT_ID(N'dbo.program_categories', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.program_categories (
        category_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_program_categories PRIMARY KEY,
        category_code VARCHAR(50) NOT NULL CONSTRAINT UQ_program_categories_code UNIQUE,
        category_name NVARCHAR(100) NOT NULL,
        description NVARCHAR(500) NULL,
        created_by INT NOT NULL,
        is_active BIT NOT NULL CONSTRAINT DF_program_categories_active DEFAULT (1),
        created_at DATETIME2 NOT NULL CONSTRAINT DF_program_categories_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_program_categories_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_program_categories_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(user_id)
    );
END
GO

-- 5. volunteer_profiles (Bảng 3.1.5)
IF OBJECT_ID(N'dbo.volunteer_profiles', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.volunteer_profiles (
        profile_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_volunteer_profiles PRIMARY KEY,
        user_id INT NOT NULL CONSTRAINT UQ_volunteer_profiles_user UNIQUE,
        date_of_birth DATE NULL,
        city NVARCHAR(100) NULL,
        district NVARCHAR(100) NULL,
        bio NVARCHAR(1000) NULL,
        availability NVARCHAR(500) NULL,
        preferred_category_id INT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_volunteer_profiles_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_volunteer_profiles_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_volunteer_profiles_user FOREIGN KEY (user_id) REFERENCES dbo.users(user_id),
        CONSTRAINT FK_volunteer_profiles_category FOREIGN KEY (preferred_category_id) REFERENCES dbo.program_categories(category_id)
    );
END
GO

-- 6. organization_members (Bảng 3.1.6)
-- Hỗ trợ thêm luồng mời / gửi đơn xin làm Điều phối viên: request_status ('INVITED','REQUESTED','ACTIVE','REJECTED'), request_note
IF OBJECT_ID(N'dbo.organization_members', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.organization_members (
        member_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_organization_members PRIMARY KEY,
        organization_id INT NOT NULL,
        user_id INT NOT NULL,
        position_name NVARCHAR(100) NULL,
        assigned_by INT NOT NULL,
        is_active BIT NOT NULL CONSTRAINT DF_org_members_active DEFAULT (1),
        request_status VARCHAR(20) NOT NULL CONSTRAINT DF_org_members_req_status DEFAULT ('ACTIVE'),
        request_note NVARCHAR(500) NULL,
        joined_at DATETIME2 NOT NULL CONSTRAINT DF_org_members_joined_at DEFAULT (SYSUTCDATETIME()),
        ended_at DATETIME2 NULL,
        CONSTRAINT UQ_org_members_org_user UNIQUE (organization_id, user_id),
        CONSTRAINT FK_org_members_org FOREIGN KEY (organization_id) REFERENCES dbo.organizations(organization_id),
        CONSTRAINT FK_org_members_user FOREIGN KEY (user_id) REFERENCES dbo.users(user_id),
        CONSTRAINT FK_org_members_assigned_by FOREIGN KEY (assigned_by) REFERENCES dbo.users(user_id),
        CONSTRAINT CK_org_members_ended CHECK (ended_at IS NULL OR ended_at >= joined_at),
        CONSTRAINT CK_org_members_req_status CHECK (request_status IN ('INVITED', 'REQUESTED', 'ACTIVE', 'REJECTED'))
    );
END
GO

-- 7. skills (Bảng 3.1.7)
IF OBJECT_ID(N'dbo.skills', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.skills (
        skill_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_skills PRIMARY KEY,
        skill_code VARCHAR(50) NOT NULL CONSTRAINT UQ_skills_code UNIQUE,
        skill_name NVARCHAR(100) NOT NULL,
        description NVARCHAR(500) NULL,
        is_active BIT NOT NULL CONSTRAINT DF_skills_active DEFAULT (1)
    );
END
GO

-- 9. programs (Bảng 3.1.9)
IF OBJECT_ID(N'dbo.programs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.programs (
        program_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_programs PRIMARY KEY,
        program_code VARCHAR(50) NOT NULL CONSTRAINT UQ_programs_code UNIQUE,
        program_name NVARCHAR(255) NOT NULL,
        description NVARCHAR(MAX) NOT NULL,
        organization_id INT NOT NULL,
        category_id INT NOT NULL,
        location NVARCHAR(255) NOT NULL,
        city NVARCHAR(100) NOT NULL,
        starts_at DATETIME2 NOT NULL,
        ends_at DATETIME2 NOT NULL,
        registration_deadline DATETIME2 NOT NULL,
        capacity INT NOT NULL,
        min_hours DECIMAL(7,2) NOT NULL,
        status VARCHAR(20) NOT NULL CONSTRAINT DF_programs_status DEFAULT ('DRAFT'),
        created_by INT NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_programs_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_programs_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_programs_org FOREIGN KEY (organization_id) REFERENCES dbo.organizations(organization_id),
        CONSTRAINT FK_programs_cat FOREIGN KEY (category_id) REFERENCES dbo.program_categories(category_id),
        CONSTRAINT FK_programs_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(user_id),
        CONSTRAINT CK_programs_dates CHECK (ends_at > starts_at),
        CONSTRAINT CK_programs_deadline CHECK (registration_deadline < starts_at),
        CONSTRAINT CK_programs_capacity CHECK (capacity > 0),
        CONSTRAINT CK_programs_min_hours CHECK (min_hours > 0),
        CONSTRAINT CK_programs_status CHECK (status IN ('DRAFT', 'OPEN', 'CLOSED', 'ONGOING', 'COMPLETED', 'CANCELLED'))
    );
END
GO

-- 10. program_shifts (Bảng 3.1.10)
IF OBJECT_ID(N'dbo.program_shifts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.program_shifts (
        shift_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_program_shifts PRIMARY KEY,
        program_id INT NOT NULL,
        shift_name NVARCHAR(100) NOT NULL,
        starts_at DATETIME2 NOT NULL,
        ends_at DATETIME2 NOT NULL,
        location_note NVARCHAR(255) NULL,
        instructions NVARCHAR(1000) NULL,
        created_by INT NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_program_shifts_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_program_shifts_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_program_shifts_id_prog UNIQUE (shift_id, program_id),
        CONSTRAINT FK_program_shifts_program FOREIGN KEY (program_id) REFERENCES dbo.programs(program_id),
        CONSTRAINT FK_program_shifts_created_by FOREIGN KEY (created_by) REFERENCES dbo.users(user_id),
        CONSTRAINT CK_program_shifts_dates CHECK (ends_at > starts_at)
    );
END
GO

-- 11. program_requirements (Bảng 3.1.11)
IF OBJECT_ID(N'dbo.program_requirements', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.program_requirements (
        requirement_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_program_requirements PRIMARY KEY,
        program_id INT NOT NULL,
        skill_id INT NOT NULL,
        minimum_level TINYINT NOT NULL,
        is_required BIT NOT NULL CONSTRAINT DF_program_requirements_req DEFAULT (1),
        description NVARCHAR(500) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_program_requirements_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_program_requirements_prog_skill UNIQUE (program_id, skill_id),
        CONSTRAINT FK_program_requirements_prog FOREIGN KEY (program_id) REFERENCES dbo.programs(program_id),
        CONSTRAINT FK_program_requirements_skill FOREIGN KEY (skill_id) REFERENCES dbo.skills(skill_id),
        CONSTRAINT CK_program_requirements_level CHECK (minimum_level BETWEEN 1 AND 5)
    );
END
GO

-- 12. volunteer_skills (Bảng 3.1.12)
IF OBJECT_ID(N'dbo.volunteer_skills', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.volunteer_skills (
        volunteer_skill_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_volunteer_skills PRIMARY KEY,
        user_id INT NOT NULL,
        skill_id INT NOT NULL,
        proficiency TINYINT NOT NULL,
        experience_note NVARCHAR(500) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_volunteer_skills_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_volunteer_skills_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_volunteer_skills_user_skill UNIQUE (user_id, skill_id),
        CONSTRAINT FK_volunteer_skills_profile FOREIGN KEY (user_id) REFERENCES dbo.volunteer_profiles(user_id),
        CONSTRAINT FK_volunteer_skills_skill FOREIGN KEY (skill_id) REFERENCES dbo.skills(skill_id),
        CONSTRAINT CK_volunteer_skills_proficiency CHECK (proficiency BETWEEN 1 AND 5)
    );
END
GO

-- 13. program_status_history (Bảng 3.1.13)
IF OBJECT_ID(N'dbo.program_status_history', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.program_status_history (
        history_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_program_status_history PRIMARY KEY,
        program_id INT NOT NULL,
        old_status VARCHAR(20) NULL,
        new_status VARCHAR(20) NOT NULL,
        event_type VARCHAR(50) NOT NULL,
        reason NVARCHAR(500) NULL,
        actor_id INT NULL,
        occurred_at DATETIME2 NOT NULL CONSTRAINT DF_prog_status_hist_occurred_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_prog_status_hist_prog FOREIGN KEY (program_id) REFERENCES dbo.programs(program_id),
        CONSTRAINT FK_prog_status_hist_actor FOREIGN KEY (actor_id) REFERENCES dbo.users(user_id),
        CONSTRAINT CK_prog_status_hist_event CHECK (event_type IN ('CREATE', 'PUBLISH', 'CLOSE', 'START', 'COMPLETE', 'CANCEL')),
        CONSTRAINT CK_prog_status_hist_new CHECK (new_status IN ('DRAFT', 'OPEN', 'CLOSED', 'ONGOING', 'COMPLETED', 'CANCELLED'))
    );
END
GO

-- 14. applications (Bảng 3.1.14)
IF OBJECT_ID(N'dbo.applications', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.applications (
        application_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_applications PRIMARY KEY,
        application_code VARCHAR(50) NOT NULL CONSTRAINT UQ_applications_code UNIQUE,
        program_id INT NOT NULL,
        volunteer_id INT NOT NULL,
        motivation NVARCHAR(1000) NOT NULL,
        status VARCHAR(20) NOT NULL CONSTRAINT DF_applications_status DEFAULT ('PENDING'),
        created_at DATETIME2 NOT NULL CONSTRAINT DF_applications_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_applications_updated_at DEFAULT (SYSUTCDATETIME()),
        withdrawn_at DATETIME2 NULL,
        CONSTRAINT UQ_applications_id_prog UNIQUE (application_id, program_id),
        CONSTRAINT UQ_applications_prog_vol UNIQUE (program_id, volunteer_id),
        CONSTRAINT FK_applications_prog FOREIGN KEY (program_id) REFERENCES dbo.programs(program_id),
        CONSTRAINT FK_applications_vol FOREIGN KEY (volunteer_id) REFERENCES dbo.volunteer_profiles(user_id),
        CONSTRAINT CK_applications_status CHECK (status IN ('PENDING', 'NEEDS_INFO', 'APPROVED', 'REJECTED', 'WITHDRAWN'))
    );
END
GO

-- 15. application_attachments (Bảng 3.1.15)
IF OBJECT_ID(N'dbo.application_attachments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.application_attachments (
        attachment_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_application_attachments PRIMARY KEY,
        application_id INT NOT NULL,
        file_name NVARCHAR(255) NOT NULL,
        storage_path NVARCHAR(1000) NOT NULL,
        mime_type VARCHAR(100) NOT NULL,
        uploaded_by INT NOT NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_app_attachments_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_app_attachments_app FOREIGN KEY (application_id) REFERENCES dbo.applications(application_id),
        CONSTRAINT FK_app_attachments_user FOREIGN KEY (uploaded_by) REFERENCES dbo.users(user_id)
    );
END
GO

-- 16. application_reviews (Bảng 3.1.16)
IF OBJECT_ID(N'dbo.application_reviews', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.application_reviews (
        review_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_application_reviews PRIMARY KEY,
        application_id INT NOT NULL,
        reviewer_id INT NOT NULL,
        decision VARCHAR(20) NOT NULL,
        reason NVARCHAR(1000) NULL,
        reviewed_at DATETIME2 NOT NULL CONSTRAINT DF_app_reviews_reviewed_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_app_reviews_app FOREIGN KEY (application_id) REFERENCES dbo.applications(application_id),
        CONSTRAINT FK_app_reviews_reviewer FOREIGN KEY (reviewer_id) REFERENCES dbo.users(user_id),
        CONSTRAINT CK_app_reviews_decision CHECK (decision IN ('APPROVED', 'REJECTED', 'NEEDS_INFO')),
        CONSTRAINT CK_app_reviews_reason CHECK (decision = 'APPROVED' OR (reason IS NOT NULL AND LEN(LTRIM(RTRIM(reason))) > 0))
    );
END
GO

-- 17. attendance_records (Bảng 3.1.17)
IF OBJECT_ID(N'dbo.attendance_records', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.attendance_records (
        attendance_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_attendance_records PRIMARY KEY,
        application_id INT NOT NULL,
        shift_id INT NOT NULL,
        program_id INT NOT NULL,
        status VARCHAR(10) NOT NULL,
        check_in DATETIME2 NULL,
        check_out DATETIME2 NULL,
        recorded_by INT NOT NULL,
        recorded_at DATETIME2 NOT NULL CONSTRAINT DF_attendance_recorded_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_attendance_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_attendance_app_shift UNIQUE (application_id, shift_id),
        CONSTRAINT FK_attendance_app_prog FOREIGN KEY (application_id, program_id) REFERENCES dbo.applications(application_id, program_id),
        CONSTRAINT FK_attendance_shift_prog FOREIGN KEY (shift_id, program_id) REFERENCES dbo.program_shifts(shift_id, program_id),
        CONSTRAINT FK_attendance_recorded_by FOREIGN KEY (recorded_by) REFERENCES dbo.users(user_id),
        CONSTRAINT CK_attendance_status CHECK (status IN ('PRESENT', 'ABSENT')),
        CONSTRAINT CK_attendance_times CHECK (
            (status = 'ABSENT' AND check_in IS NULL AND check_out IS NULL) OR
            (status = 'PRESENT' AND check_in IS NOT NULL AND (check_out IS NULL OR check_out > check_in))
        )
    );
END
GO

-- 18. attendance_adjustments (Bảng 3.1.18)
IF OBJECT_ID(N'dbo.attendance_adjustments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.attendance_adjustments (
        adjustment_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_attendance_adjustments PRIMARY KEY,
        attendance_id INT NOT NULL,
        proposed_check_in DATETIME2 NOT NULL,
        proposed_check_out DATETIME2 NOT NULL,
        reason NVARCHAR(1000) NOT NULL,
        requested_by INT NOT NULL,
        status VARCHAR(20) NOT NULL CONSTRAINT DF_att_adj_status DEFAULT ('PENDING'),
        decided_by INT NULL,
        decision_reason NVARCHAR(1000) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_att_adj_created_at DEFAULT (SYSUTCDATETIME()),
        decided_at DATETIME2 NULL,
        CONSTRAINT FK_att_adj_attendance FOREIGN KEY (attendance_id) REFERENCES dbo.attendance_records(attendance_id),
        CONSTRAINT FK_att_adj_requested_by FOREIGN KEY (requested_by) REFERENCES dbo.users(user_id),
        CONSTRAINT FK_att_adj_decided_by FOREIGN KEY (decided_by) REFERENCES dbo.users(user_id),
        CONSTRAINT CK_att_adj_times CHECK (proposed_check_out > proposed_check_in),
        CONSTRAINT CK_att_adj_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
        CONSTRAINT CK_att_adj_decision CHECK (
            (status = 'PENDING' AND decided_at IS NULL) OR
            (status = 'APPROVED' AND decided_at IS NOT NULL AND decided_by IS NOT NULL) OR
            (status = 'REJECTED' AND decided_at IS NOT NULL AND decided_by IS NOT NULL AND decision_reason IS NOT NULL AND LEN(LTRIM(RTRIM(decision_reason))) > 0)
        )
    );
END
GO

-- 19. hour_confirmations (Bảng 3.1.19)
IF OBJECT_ID(N'dbo.hour_confirmations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.hour_confirmations (
        confirmation_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_hour_confirmations PRIMARY KEY,
        attendance_id INT NOT NULL CONSTRAINT UQ_hour_conf_attendance UNIQUE,
        proposed_minutes INT NOT NULL,
        confirmed_minutes INT NULL,
        proposed_by INT NOT NULL,
        decided_by INT NULL,
        reason NVARCHAR(1000) NULL,
        status VARCHAR(20) NOT NULL CONSTRAINT DF_hour_conf_status DEFAULT ('PENDING'),
        created_at DATETIME2 NOT NULL CONSTRAINT DF_hour_conf_created_at DEFAULT (SYSUTCDATETIME()),
        decided_at DATETIME2 NULL,
        updated_at DATETIME2 NOT NULL CONSTRAINT DF_hour_conf_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_hour_conf_attendance FOREIGN KEY (attendance_id) REFERENCES dbo.attendance_records(attendance_id),
        CONSTRAINT FK_hour_conf_proposed_by FOREIGN KEY (proposed_by) REFERENCES dbo.users(user_id),
        CONSTRAINT FK_hour_conf_decided_by FOREIGN KEY (decided_by) REFERENCES dbo.users(user_id),
        CONSTRAINT CK_hour_conf_proposed CHECK (proposed_minutes >= 0),
        CONSTRAINT CK_hour_conf_confirmed CHECK (confirmed_minutes IS NULL OR (confirmed_minutes >= 0 AND confirmed_minutes <= proposed_minutes)),
        CONSTRAINT CK_hour_conf_status CHECK (status IN ('PENDING', 'CONFIRMED', 'REJECTED')),
        CONSTRAINT CK_hour_conf_decision CHECK (
            (status = 'PENDING') OR
            (status = 'CONFIRMED' AND confirmed_minutes IS NOT NULL AND decided_by IS NOT NULL AND decided_at IS NOT NULL) OR
            (status = 'REJECTED' AND decided_by IS NOT NULL AND decided_at IS NOT NULL AND reason IS NOT NULL AND LEN(LTRIM(RTRIM(reason))) > 0)
        )
    );
END
GO

-- 20. participation_records (Bảng 3.1.20)
IF OBJECT_ID(N'dbo.participation_records', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.participation_records (
        participation_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_participation_records PRIMARY KEY,
        application_id INT NOT NULL CONSTRAINT UQ_participation_app UNIQUE,
        confirmation_code VARCHAR(50) NOT NULL CONSTRAINT UQ_participation_code UNIQUE,
        hours_confirmed DECIMAL(9,2) NOT NULL,
        attended_shifts INT NOT NULL,
        result VARCHAR(20) NOT NULL,
        confirmed_by INT NOT NULL,
        confirmed_at DATETIME2 NOT NULL CONSTRAINT DF_participation_confirmed_at DEFAULT (SYSUTCDATETIME()),
        note NVARCHAR(1000) NULL,
        CONSTRAINT FK_participation_app FOREIGN KEY (application_id) REFERENCES dbo.applications(application_id),
        CONSTRAINT FK_participation_confirmed_by FOREIGN KEY (confirmed_by) REFERENCES dbo.users(user_id),
        CONSTRAINT CK_participation_hours CHECK (hours_confirmed >= 0),
        CONSTRAINT CK_participation_shifts CHECK (attended_shifts >= 0),
        CONSTRAINT CK_participation_result CHECK (result IN ('COMPLETED', 'NOT_COMPLETED'))
    );
END
GO

-- 21. notifications (Bảng 3.1.21)
IF OBJECT_ID(N'dbo.notifications', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.notifications (
        notification_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_notifications PRIMARY KEY,
        user_id INT NOT NULL,
        program_id INT NULL,
        application_id INT NULL,
        notification_type VARCHAR(50) NOT NULL,
        title NVARCHAR(255) NOT NULL,
        message NVARCHAR(MAX) NOT NULL,
        is_read BIT NOT NULL CONSTRAINT DF_notifications_is_read DEFAULT (0),
        created_at DATETIME2 NOT NULL CONSTRAINT DF_notifications_created_at DEFAULT (SYSUTCDATETIME()),
        read_at DATETIME2 NULL,
        CONSTRAINT FK_notifications_user FOREIGN KEY (user_id) REFERENCES dbo.users(user_id),
        CONSTRAINT FK_notifications_program FOREIGN KEY (program_id) REFERENCES dbo.programs(program_id),
        CONSTRAINT FK_notifications_app_prog FOREIGN KEY (application_id, program_id) REFERENCES dbo.applications(application_id, program_id),
        CONSTRAINT CK_notifications_app_prog CHECK (application_id IS NULL OR program_id IS NOT NULL),
        CONSTRAINT CK_notifications_type CHECK (notification_type IN ('APPLICATION', 'REVIEW', 'SCHEDULE', 'HOURS', 'SYSTEM')),
        CONSTRAINT CK_notifications_read_at CHECK ((is_read = 0 AND read_at IS NULL) OR (is_read = 1 AND read_at IS NOT NULL))
    );
END
GO

-- 22. audit_logs (Bảng 3.1.22)
IF OBJECT_ID(N'dbo.audit_logs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.audit_logs (
        audit_id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_audit_logs PRIMARY KEY,
        actor_id INT NULL,
        action VARCHAR(50) NOT NULL,
        resource_type VARCHAR(50) NOT NULL,
        resource_id VARCHAR(100) NULL,
        result VARCHAR(10) NOT NULL,
        reason NVARCHAR(1000) NULL,
        ip_address VARCHAR(45) NULL,
        event_data NVARCHAR(MAX) NULL,
        event_time DATETIME2 NOT NULL CONSTRAINT DF_audit_logs_event_time DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_audit_logs_actor FOREIGN KEY (actor_id) REFERENCES dbo.users(user_id),
        CONSTRAINT CK_audit_logs_result CHECK (result IN ('SUCCESS', 'DENIED', 'FAILED')),
        CONSTRAINT CK_audit_logs_json CHECK (event_data IS NULL OR ISJSON(event_data) = 1)
    );
END
GO

-- 23. program_feedback (Bảng 3.1.23)
IF OBJECT_ID(N'dbo.program_feedback', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.program_feedback (
        feedback_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_program_feedback PRIMARY KEY,
        program_id INT NOT NULL,
        volunteer_id INT NOT NULL,
        rating TINYINT NOT NULL,
        comment NVARCHAR(1000) NULL,
        created_at DATETIME2 NOT NULL CONSTRAINT DF_program_feedback_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_program_feedback_prog_vol UNIQUE (program_id, volunteer_id),
        CONSTRAINT FK_program_feedback_prog FOREIGN KEY (program_id) REFERENCES dbo.programs(program_id),
        CONSTRAINT FK_program_feedback_vol FOREIGN KEY (volunteer_id) REFERENCES dbo.volunteer_profiles(user_id),
        CONSTRAINT CK_program_feedback_rating CHECK (rating BETWEEN 1 AND 5)
    );
END
GO

-- ============================================================================
-- CHỈ MỤC ĐỀ XUẤT (Bảng 3.4.1)
-- ============================================================================
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_program_status_time' AND object_id = OBJECT_ID(N'dbo.programs'))
    CREATE NONCLUSTERED INDEX idx_program_status_time ON dbo.programs (status, starts_at);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_program_search' AND object_id = OBJECT_ID(N'dbo.programs'))
    CREATE NONCLUSTERED INDEX idx_program_search ON dbo.programs (category_id, city, status);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_member_scope' AND object_id = OBJECT_ID(N'dbo.organization_members'))
    CREATE NONCLUSTERED INDEX idx_member_scope ON dbo.organization_members (user_id, organization_id, is_active);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_application_queue' AND object_id = OBJECT_ID(N'dbo.applications'))
    CREATE NONCLUSTERED INDEX idx_application_queue ON dbo.applications (program_id, status, created_at);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_application_owner' AND object_id = OBJECT_ID(N'dbo.applications'))
    CREATE NONCLUSTERED INDEX idx_application_owner ON dbo.applications (volunteer_id, status);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_attendance_shift' AND object_id = OBJECT_ID(N'dbo.attendance_records'))
    CREATE NONCLUSTERED INDEX idx_attendance_shift ON dbo.attendance_records (shift_id, status);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_hour_status' AND object_id = OBJECT_ID(N'dbo.hour_confirmations'))
    CREATE NONCLUSTERED INDEX idx_hour_status ON dbo.hour_confirmations (status, attendance_id);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_notification_inbox' AND object_id = OBJECT_ID(N'dbo.notifications'))
    CREATE NONCLUSTERED INDEX idx_notification_inbox ON dbo.notifications (user_id, is_read, created_at);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_audit_resource' AND object_id = OBJECT_ID(N'dbo.audit_logs'))
    CREATE NONCLUSTERED INDEX idx_audit_resource ON dbo.audit_logs (resource_type, resource_id, event_time);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_audit_actor' AND object_id = OBJECT_ID(N'dbo.audit_logs'))
    CREATE NONCLUSTERED INDEX idx_audit_actor ON dbo.audit_logs (actor_id, event_time);
GO
