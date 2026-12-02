import sql from 'mssql/msnodesqlv8.js';
import { getPool, createNotificationSql } from './db.js';

const error = (res, status, message) => res.status(status).json({ success: false, error: message });
const success = (res) => res.json({ success: true });

const readText = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';

export const registerExperienceRoutes = (app, requireRole) => {
  app.post('/api/feedbacks', requireRole('volunteer', 'coordinator'), async (req, res) => {
    const { targetType } = req.body;
    const title = readText(req.body.title, 255);
    const content = readText(req.body.content, 4000);
    if (!title || !content || !['system', 'organization', 'activity'].includes(targetType)) {
      return error(res, 400, 'Vui lòng chọn loại phản ánh và nhập đầy đủ tiêu đề, nội dung.');
    }
    const pool = await getPool();
    await pool.request().input('user', sql.Int, req.auth.userId)
      .input('type', sql.VarChar(20), targetType).input('title', sql.NVarChar(255), title)
      .input('content', sql.NVarChar(4000), content)
      .query('INSERT INTO dbo.user_feedback (user_id, target_type, title, content) VALUES (@user, @type, @title, @content)');
    return success(res);
  });

  app.post('/api/feedbacks/:id/resolve', requireRole('admin'), async (req, res) => {
    const pool = await getPool();
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      const note = readText(req.body.adminNote, 1000);
      const result = await tx.request().input('id', sql.Int, Number(req.params.id)).input('note', sql.NVarChar(1000), note)
        .query(`UPDATE dbo.user_feedback SET resolved_at = SYSUTCDATETIME(), admin_note = @note
          OUTPUT INSERTED.user_id, INSERTED.title WHERE feedback_id = @id AND resolved_at IS NULL`);
      const feedback = result.recordset[0];
      if (!feedback) {
        await tx.rollback();
        return error(res, 409, 'Phản hồi đã được xử lý hoặc không còn tồn tại.');
      }
      await createNotificationSql(tx, {
        userId: feedback.user_id,
        title: 'Phản hồi của bạn đã được xử lý',
        message: note || 'Ban Quản trị đã xử lý phản hồi “' + feedback.title + '”.'
      });
      await tx.commit();
      return success(res);
    } catch (err) {
      await tx.rollback();
      throw err;
    }
  });

  app.post('/api/evaluations', requireRole('organization'), async (req, res) => {
    const { activityId, volunteerId } = req.body;
    const rating = Number(req.body.rating);
    const feedback = readText(req.body.feedback, 1000);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !feedback) {
      return error(res, 400, 'Vui lòng chọn từ 1 đến 5 sao và nhập nhận xét.');
    }
    const pool = await getPool();
    const result = await pool.request()
      .input('program', sql.Int, Number(activityId)).input('volunteer', sql.Int, Number(volunteerId))
      .input('org', sql.Int, req.auth.id).input('rating', sql.TinyInt, rating)
      .input('feedback', sql.NVarChar(1000), feedback).query(`
        INSERT INTO dbo.volunteer_evaluations (application_id, rating, feedback)
        SELECT a.application_id, @rating, @feedback FROM dbo.applications a
        JOIN dbo.programs p ON p.program_id = a.program_id
        WHERE a.program_id = @program AND a.volunteer_id = @volunteer AND p.organization_id = @org
          AND a.status = 'APPROVED'
          AND EXISTS (SELECT 1 FROM dbo.attendance_records ar WHERE ar.application_id = a.application_id AND ar.status = 'PRESENT')
          AND NOT EXISTS (SELECT 1 FROM dbo.volunteer_evaluations e WITH (UPDLOCK, HOLDLOCK) WHERE e.application_id = a.application_id)
      `);
    if (!result.rowsAffected[0]) return error(res, 409, 'Chỉ có thể đánh giá một lần cho tình nguyện viên đã có mặt.');
    return success(res);
  });

  app.put('/api/organizations/:id', requireRole('organization'), async (req, res) => {
    const orgId = Number(req.params.id);
    if (orgId !== req.auth.id) return error(res, 403, 'Bạn chỉ có thể sửa hồ sơ của tổ chức mình.');
    const name = readText(req.body.name, 255);
    if (!name) return error(res, 400, 'Tên tổ chức không được để trống.');
    const pool = await getPool();
    await pool.request().input('org', sql.Int, orgId).input('name', sql.NVarChar(255), name)
      .input('phone', sql.VarChar(20), readText(req.body.phone, 20) || null)
      .input('address', sql.NVarChar(255), readText(req.body.address, 255))
      .input('website', sql.NVarChar(2048), readText(req.body.website, 2048))
      .input('representative', sql.NVarChar(100), readText(req.body.representative, 100))
      .input('description', sql.NVarChar(sql.MAX), readText(req.body.description, 4000))
      .query(`UPDATE dbo.organizations SET organization_name = @name, contact_phone = @phone,
        address = @address, website = @website, representative = @representative, description = @description,
        updated_at = SYSUTCDATETIME() WHERE organization_id = @org`);
    return success(res);
  });

  app.post('/api/organizations/:id/reject', requireRole('admin'), async (req, res) => {
    const reason = readText(req.body.reason, 500);
    if (!reason) return error(res, 400, 'Vui lòng nhập lý do từ chối.');
    const pool = await getPool();
    const result = await pool.request().input('org', sql.Int, Number(req.params.id))
      .input('reason', sql.NVarChar(500), reason)
      .query(`SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        UPDATE dbo.organizations SET status = 'SUSPENDED', reject_reason = @reason, updated_at = SYSUTCDATETIME()
        WHERE organization_id = @org AND status = 'PENDING' AND archived_at IS NULL;
        IF @@ROWCOUNT = 0
        BEGIN
          ROLLBACK;
          SELECT CAST(0 AS BIT) AS changed;
          RETURN;
        END;
        INSERT INTO dbo.notifications (user_id, notification_type, title, message)
          SELECT user_id, 'SYSTEM', N'Hồ sơ tổ chức bị từ chối', @reason
          FROM dbo.organization_members WHERE organization_id = @org AND is_active = 1;
        COMMIT;
        SELECT CAST(1 AS BIT) AS changed;`);
    if (!result.recordset[0]?.changed) return error(res, 409, 'Hồ sơ tổ chức không còn chờ duyệt.');
    return success(res);
  });

  app.delete('/api/volunteers/:id', requireRole('admin'), async (req, res) => {
    const pool = await getPool();
    const result = await pool.request().input('user', sql.Int, Number(req.params.id))
      .query(`UPDATE u SET status = 'DISABLED', archived_at = SYSUTCDATETIME(), updated_at = SYSUTCDATETIME()
        FROM dbo.users u JOIN dbo.user_roles ur ON ur.user_id = u.user_id
        JOIN dbo.roles r ON r.role_id = ur.role_id
        WHERE u.user_id = @user AND r.role_code IN ('VOLUNTEER', 'COORDINATOR') AND u.archived_at IS NULL`);
    if (!result.rowsAffected[0]) return error(res, 404, 'Không tìm thấy tài khoản tình nguyện viên.');
    return success(res);
  });

  app.delete('/api/organizations/:id', requireRole('admin'), async (req, res) => {
    const pool = await getPool();
    const result = await pool.request().input('org', sql.Int, Number(req.params.id))
      .query(`UPDATE dbo.organizations SET status = 'SUSPENDED', archived_at = SYSUTCDATETIME(), updated_at = SYSUTCDATETIME()
        WHERE organization_id = @org AND archived_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM dbo.programs p WHERE p.organization_id = @org AND p.status IN ('OPEN', 'CLOSED', 'ONGOING') AND p.archived_at IS NULL)`);
    if (!result.rowsAffected[0]) return error(res, 409, 'Tổ chức đang có chương trình hoạt động hoặc đã được gỡ.');
    return success(res);
  });

  app.delete('/api/categories/:id', requireRole('admin'), async (req, res) => {
    const pool = await getPool();
    const result = await pool.request().input('category', sql.Int, Number(req.params.id))
      .query(`DELETE FROM dbo.program_categories WHERE category_id = @category
        AND NOT EXISTS (SELECT 1 FROM dbo.programs WHERE category_id = @category)
        AND NOT EXISTS (SELECT 1 FROM dbo.volunteer_profiles WHERE preferred_category_id = @category)`);
    if (!result.rowsAffected[0]) return error(res, 409, 'Danh mục đang được sử dụng hoặc không còn tồn tại.');
    return success(res);
  });

  app.post('/api/locations', requireRole('admin'), async (req, res) => {
    const name = readText(req.body.name, 100);
    const code = readText(req.body.code, 20) || 'TP';
    if (!name) return error(res, 400, 'Vui lòng nhập tên địa điểm.');
    const pool = await getPool();
    const result = await pool.request().input('name', sql.NVarChar(100), name).input('code', sql.NVarChar(20), code)
      .query(`INSERT INTO dbo.program_locations (name, code)
        SELECT @name, @code WHERE NOT EXISTS (SELECT 1 FROM dbo.program_locations WITH (UPDLOCK, HOLDLOCK) WHERE name = @name)`);
    if (!result.rowsAffected[0]) return error(res, 409, 'Địa điểm này đã tồn tại.');
    return success(res);
  });

  app.delete('/api/locations/:id', requireRole('admin'), async (req, res) => {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, Number(req.params.id))
      .query(`DELETE l FROM dbo.program_locations l WHERE location_id = @id
        AND NOT EXISTS (SELECT 1 FROM dbo.programs p WHERE p.city = l.name)`);
    if (!result.rowsAffected[0]) return error(res, 409, 'Địa điểm đang có chương trình sử dụng hoặc đã được xóa.');
    return success(res);
  });

  app.put('/api/settings', requireRole('admin'), async (req, res) => {
    const days = Number(req.body.defaultApprovalDays);
    const limit = Number(req.body.maxRegistrationsPerVolunteer);
    if (!Number.isInteger(days) || days < 1 || days > 14 || !Number.isInteger(limit) || limit < 1 || limit > 20) {
      return error(res, 400, 'Thời gian duyệt phải từ 1 đến 14 ngày và giới hạn đăng ký từ 1 đến 20.');
    }
    const pool = await getPool();
    await pool.request().input('days', sql.Int, days).input('limit', sql.Int, limit)
      .input('guidelines', sql.NVarChar(4000), readText(req.body.generalGuidelines, 4000))
      .query(`MERGE dbo.system_settings WITH (HOLDLOCK) AS target USING (SELECT 1 AS settings_id) AS source
        ON target.settings_id = source.settings_id
        WHEN MATCHED THEN UPDATE SET approval_days = @days, registration_limit = @limit, guidelines = @guidelines
        WHEN NOT MATCHED THEN INSERT (settings_id, approval_days, registration_limit, guidelines) VALUES (1, @days, @limit, @guidelines);`);
    return success(res);
  });

  app.post('/api/notifications/send-activity', requireRole('organization'), async (req, res) => {
    const title = readText(req.body.title, 255);
    const message = readText(req.body.message, 4000);
    if (!title || !message) return error(res, 400, 'Vui lòng điền tiêu đề và nội dung thông báo.');
    const pool = await getPool();
    const result = await pool.request().input('program', sql.Int, Number(req.body.activityId))
      .input('org', sql.Int, req.auth.id).input('title', sql.NVarChar(255), title).input('message', sql.NVarChar(4000), message)
      .query(`INSERT INTO dbo.notifications (user_id, program_id, application_id, notification_type, title, message)
        SELECT a.volunteer_id, a.program_id, a.application_id, 'SCHEDULE', @title, @message
        FROM dbo.applications a JOIN dbo.programs p ON p.program_id = a.program_id
        WHERE a.program_id = @program AND p.organization_id = @org AND p.archived_at IS NULL
          AND a.status IN ('PENDING', 'NEEDS_INFO', 'APPROVED')`);
    if (!result.rowsAffected[0]) return error(res, 409, 'Chương trình này chưa có người nhận thông báo.');
    return success(res);
  });
};
