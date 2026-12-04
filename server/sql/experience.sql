IF COL_LENGTH('dbo.programs', 'approval_status') IS NULL
    ALTER TABLE dbo.programs ADD approval_status VARCHAR(20) NULL
        CONSTRAINT CK_programs_approval_status CHECK (approval_status IN ('PENDING', 'APPROVED', 'NEEDS_EDIT', 'REJECTED')),
        approval_reason NVARCHAR(500) NULL, archived_at DATETIME2 NULL,
        requirements_text NVARCHAR(1000) NULL, benefits NVARCHAR(1000) NULL, banner NVARCHAR(2048) NULL;

IF COL_LENGTH('dbo.applications', 'attendance_confirmed_at') IS NULL
    ALTER TABLE dbo.applications ADD attendance_confirmed_at DATETIME2 NULL;

IF COL_LENGTH('dbo.organizations', 'address') IS NULL
    ALTER TABLE dbo.organizations ADD address NVARCHAR(255) NULL, website NVARCHAR(2048) NULL,
        representative NVARCHAR(100) NULL, archived_at DATETIME2 NULL;

IF COL_LENGTH('dbo.organizations', 'reject_reason') IS NULL
    ALTER TABLE dbo.organizations ADD reject_reason NVARCHAR(500) NULL;

IF COL_LENGTH('dbo.organizations', 'organization_type') IS NULL
    ALTER TABLE dbo.organizations ADD organization_type NVARCHAR(100) NULL;

IF COL_LENGTH('dbo.users', 'archived_at') IS NULL
    ALTER TABLE dbo.users ADD archived_at DATETIME2 NULL;
GO

IF OBJECT_ID(N'dbo.volunteer_interests', N'U') IS NULL
    CREATE TABLE dbo.volunteer_interests (
        user_id INT NOT NULL REFERENCES dbo.volunteer_profiles(user_id),
        category_id INT NOT NULL REFERENCES dbo.program_categories(category_id) ON DELETE CASCADE,
        CONSTRAINT PK_volunteer_interests PRIMARY KEY (user_id, category_id)
    );

IF OBJECT_ID(N'dbo.program_locations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.program_locations (
        location_id INT IDENTITY(1,1) PRIMARY KEY,
        name NVARCHAR(100) NOT NULL UNIQUE,
        code NVARCHAR(20) NOT NULL
    );
    INSERT INTO dbo.program_locations (name, code) VALUES
        (N'Hà Nội', 'HN'), (N'TP. Hồ Chí Minh', 'HCM'), (N'Đà Nẵng', 'DN'),
        (N'Bà Rịa - Vũng Tàu', 'BRVT'), (N'Cần Thơ', 'CT'), (N'Thừa Thiên Huế', 'TTH');
    INSERT INTO dbo.program_locations (name, code)
        SELECT DISTINCT p.city, 'TP' FROM dbo.programs p
        WHERE NOT EXISTS (SELECT 1 FROM dbo.program_locations l WHERE l.name = p.city);
END;

IF OBJECT_ID(N'dbo.system_settings', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.system_settings (
        settings_id INT PRIMARY KEY CHECK (settings_id = 1),
        approval_days INT NOT NULL CHECK (approval_days BETWEEN 1 AND 14),
        registration_limit INT NOT NULL CHECK (registration_limit BETWEEN 1 AND 20),
        guidelines NVARCHAR(4000) NOT NULL
    );
END;

IF OBJECT_ID(N'dbo.user_feedback', N'U') IS NULL
    CREATE TABLE dbo.user_feedback (
        feedback_id INT IDENTITY(1,1) PRIMARY KEY,
        user_id INT NOT NULL REFERENCES dbo.users(user_id),
        target_type VARCHAR(20) NOT NULL CHECK (target_type IN ('system', 'organization', 'activity')),
        title NVARCHAR(255) NOT NULL,
        content NVARCHAR(4000) NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        resolved_at DATETIME2 NULL,
        admin_note NVARCHAR(1000) NULL
    );

IF OBJECT_ID(N'dbo.volunteer_evaluations', N'U') IS NULL
    CREATE TABLE dbo.volunteer_evaluations (
        application_id INT PRIMARY KEY REFERENCES dbo.applications(application_id),
        rating TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
        feedback NVARCHAR(1000) NOT NULL,
        created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
