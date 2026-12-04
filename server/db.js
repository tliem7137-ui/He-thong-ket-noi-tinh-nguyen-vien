import sql from 'mssql/msnodesqlv8.js';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATABASE = 'VOLUNTEER_CONNECTION_SYSTEM';
const LOCAL_INSTANCES = ['.\\SQLEXPRESS', '.'];
let poolPromise = null;

const connectDatabase = async () => {
  const configured = process.env.SQL_CONNECTION_STRING?.trim();
  const candidates = configured
    ? [{ connectionString: configured, label: 'SQL_CONNECTION_STRING' }]
    : LOCAL_INSTANCES.map((server) => ({
        connectionString: `Driver={ODBC Driver 17 for SQL Server};Server=${server};Trusted_Connection=yes;`,
        label: server === '.' ? '. (MSSQLSERVER)' : server
      }));

  let lastError;
  for (const { connectionString, label } of candidates) {
    // Keep semicolons in braced ODBC attribute values intact.
    const attributes = connectionString.match(/(?:[^;={]+=(?:\{(?:[^}]|\}\})*\}|[^;]*)|[^;]+)(?:;|$)/g) || [];
    const databaseAttribute = /^\s*(?:database|initial catalog)\s*=/i;
    const target = attributes.find((part) => databaseAttribute.test(part));
    const withoutDatabase = attributes.filter((part) => !databaseAttribute.test(part)).join('');
    const withDatabase = (database) => `${withoutDatabase.replace(/;?$/, ';')}Database=${database};`;
    const config = { connectionTimeout: configured ? 15000 : 4000, options: { useUTC: true } };
    const master = new sql.ConnectionPool({ ...config, connectionString: withDatabase('master') });
    const application = new sql.ConnectionPool({
      ...config,
      connectionString: target ? connectionString : withDatabase(DATABASE)
    });
    try {
      await master.connect();
      await master.request().batch("IF DB_ID(N'VOLUNTEER_CONNECTION_SYSTEM') IS NULL CREATE DATABASE [VOLUNTEER_CONNECTION_SYSTEM]");
      await application.connect();
      const { recordset } = await application.request().query("SELECT CAST(SERVERPROPERTY('ServerName') AS nvarchar(128)) AS instance");
      console.log(`SQL Server: đã kết nối ${recordset[0]?.instance || label} qua ${label}.`);
      return application;
    } catch (error) {
      lastError = error;
      await application.close();
      console.warn(`SQL Server: kết nối thất bại qua ${label} (${error.code || 'lỗi kết nối'}).`);
    } finally {
      await master.close();
    }
  }
  throw lastError;
};

export const getPool = () => {
  poolPromise ??= connectDatabase().catch((error) => {
    poolPromise = null;
    throw error;
  });
  return poolPromise;
};

export const writeAuditLog = async (
  executor,
  { actorId = null, action, resourceType, resourceId = null, result = 'SUCCESS', reason = null, ipAddress = null, eventData = null }
) => {
  try {
    const req = executor.request();
    req.input('actor_id', sql.Int, actorId);
    req.input('action', sql.VarChar(50), action);
    req.input('resource_type', sql.VarChar(50), resourceType);
    req.input('resource_id', sql.VarChar(100), resourceId != null ? String(resourceId) : null);
    req.input('result', sql.VarChar(10), result);
    req.input('reason', sql.NVarChar(1000), reason);
    req.input('ip_address', sql.VarChar(45), ipAddress);
    req.input('event_data', sql.NVarChar(sql.MAX), eventData ? JSON.stringify(eventData) : null);
    await req.query(`
      INSERT INTO dbo.audit_logs (actor_id, action, resource_type, resource_id, result, reason, ip_address, event_data)
      VALUES (@actor_id, @action, @resource_type, @resource_id, @result, @reason, @ip_address, @event_data)
    `);
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
};

export const createNotificationSql = async (
  executor,
  { userId, programId = null, applicationId = null, notificationType = 'SYSTEM', title, message }
) => {
  const req = executor.request();
  req.input('user_id', sql.Int, userId);
  req.input('program_id', sql.Int, programId);
  req.input('application_id', sql.Int, applicationId);
  req.input('notification_type', sql.VarChar(50), notificationType);
  req.input('title', sql.NVarChar(255), title);
  req.input('message', sql.NVarChar(sql.MAX), message);
  await req.query(`
    INSERT INTO dbo.notifications (user_id, program_id, application_id, notification_type, title, message)
    VALUES (@user_id, @program_id, @application_id, @notification_type, @title, @message)
  `);
};

export const seedDatabase = async (forceReset = false) => {
  const pool = await getPool();

  if (!forceReset) {
    const check = await pool.request().query('SELECT COUNT(*) AS cnt FROM dbo.roles');
    if (check.recordset[0].cnt > 0) {
      return;
    }
  }

  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    if (forceReset) {
      // Xóa theo thứ tự ngược khóa ngoại
      const tables = [
        'volunteer_evaluations',
        'user_feedback',
        'system_settings',
        'program_feedback',
        'audit_logs',
        'notifications',
        'participation_records',
        'hour_confirmations',
        'attendance_adjustments',
        'attendance_records',
        'application_reviews',
        'application_attachments',
        'applications',
        'program_status_history',
        'volunteer_skills',
        'volunteer_interests',
        'program_requirements',
        'program_shifts',
        'programs',
        'skills',
        'organization_members',
        'volunteer_profiles',
        'program_categories',
        'organizations',
        'user_roles',
        'roles',
        'users'
      ];
      for (const tbl of tables) {
        await new sql.Request(tx).query(`DELETE FROM dbo.${tbl}`);
        await new sql.Request(tx).query(`IF EXISTS (SELECT 1 FROM sys.identity_columns WHERE object_id = OBJECT_ID(N'dbo.${tbl}')) DBCC CHECKIDENT ('dbo.${tbl}', RESEED, 0)`);
      }
    }

    const adminHash = await bcrypt.hash('admin123', 10);
    const defaultHash = await bcrypt.hash('123456', 10);

    // 1. Roles
    const roleMap = {};
    const rolesData = [
      ['VOLUNTEER', 'Tình nguyện viên', 'Quản lý hồ sơ, tìm chương trình, đăng ký, theo dõi kết quả và đánh giá'],
      ['ORGANIZER', 'Người phụ trách tổ chức', 'Quản lý chương trình, ca, duyệt đơn, quyết định điều chỉnh và xác nhận giờ'],
      ['COORDINATOR', 'Điều phối viên', 'Xem danh sách đã duyệt, điểm danh theo ca và đề xuất điều chỉnh giờ'],
      ['ADMIN', 'Quản trị viên hệ thống', 'Quản lý tài khoản, tổ chức, danh mục, phân quyền và xem nhật ký']
    ];
    for (const [code, name, desc] of rolesData) {
      const r = await new sql.Request(tx)
        .input('code', sql.VarChar(30), code)
        .input('name', sql.NVarChar(100), name)
        .input('desc', sql.NVarChar(500), desc)
        .query(`INSERT INTO dbo.roles (role_code, role_name, description) OUTPUT INSERTED.role_id VALUES (@code, @name, @desc)`);
      roleMap[code] = r.recordset[0].role_id;
    }

    // 2. Users & UserRoles
    const createUser = async ({ username, passwordHash, fullName, email, phone, roleCode, status = 'ACTIVE' }) => {
      const u = await new sql.Request(tx)
        .input('username', sql.VarChar(100), username)
        .input('password_hash', sql.VarChar(255), passwordHash)
        .input('full_name', sql.NVarChar(100), fullName)
        .input('email', sql.VarChar(254), email)
        .input('phone', sql.VarChar(20), phone)
        .input('status', sql.VarChar(20), status)
        .query(`
          INSERT INTO dbo.users (username, password_hash, full_name, email, phone, status)
          OUTPUT INSERTED.user_id
          VALUES (@username, @password_hash, @full_name, @email, @phone, @status)
        `);
      const userId = u.recordset[0].user_id;
      await new sql.Request(tx)
        .input('user_id', sql.Int, userId)
        .input('role_id', sql.Int, roleMap[roleCode])
        .query(`INSERT INTO dbo.user_roles (user_id, role_id) VALUES (@user_id, @role_id)`);
      return userId;
    };

    const adminId = await createUser({
      username: 'admin',
      passwordHash: adminHash,
      fullName: 'Quản Trị Viên Hệ Thống',
      email: 'admin@vconnect.vn',
      phone: '19006868',
      roleCode: 'ADMIN'
    });

    const volAnId = await createUser({
      username: 'nguyenvanan',
      passwordHash: defaultHash,
      fullName: 'Nguyễn Văn An',
      email: 'nguyenvanan@gmail.com',
      phone: '0987654321',
      roleCode: 'VOLUNTEER'
    });
    const volMaiId = await createUser({
      username: 'tranmai99',
      passwordHash: defaultHash,
      fullName: 'Trần Thị Mai',
      email: 'tranmai99@gmail.com',
      phone: '0978112233',
      roleCode: 'VOLUNTEER'
    });
    const volLongId = await createUser({
      username: 'hoanglong',
      passwordHash: defaultHash,
      fullName: 'Lê Hoàng Long',
      email: 'hoanglong.le@gmail.com',
      phone: '0918776655',
      roleCode: 'VOLUNTEER'
    });
    const coordMinhId = await createUser({
      username: 'dieuphoivien',
      passwordHash: defaultHash,
      fullName: 'Phạm Đức Minh (Điều phối viên)',
      email: 'dieuphoivien@greenlife.vn',
      phone: '0909887766',
      roleCode: 'COORDINATOR'
    });

    const orgGreenIdUser = await createUser({
      username: 'greenlife',
      passwordHash: defaultHash,
      fullName: 'Trần Minh Quân',
      email: 'contact@greenlife.vn',
      phone: '0903123456',
      roleCode: 'ORGANIZER'
    });
    const orgRedCrossUser = await createUser({
      username: 'redcrossyouth',
      passwordHash: defaultHash,
      fullName: 'Lê Thị Thu Hương',
      email: 'info@redcrossyouth.org.vn',
      phone: '02438221199',
      roleCode: 'ORGANIZER'
    });
    const orgTriThucUser = await createUser({
      username: 'anhsangtrithuc',
      passwordHash: defaultHash,
      fullName: 'Hoàng Văn Bách',
      email: 'anhsangtrithuc@gmail.com',
      phone: '0912456789',
      roleCode: 'ORGANIZER'
    });
    const orgDaNangUser = await createUser({
      username: 'ketnoitraitimdn',
      passwordHash: defaultHash,
      fullName: 'Phạm Thanh Bình',
      email: 'ketnoitraitimdn@gmail.com',
      phone: '0935112233',
      roleCode: 'ORGANIZER'
    });

    // 3. Organizations
    const createOrg = async (code, name, desc, email, phone, status, { address, website, representative }) => {
      const res = await new sql.Request(tx)
        .input('code', sql.VarChar(50), code)
        .input('name', sql.NVarChar(255), name)
        .input('desc', sql.NVarChar(sql.MAX), desc)
        .input('email', sql.VarChar(254), email)
        .input('phone', sql.VarChar(20), phone)
        .input('status', sql.VarChar(20), status)
        .input('address', sql.NVarChar(255), address)
        .input('website', sql.NVarChar(2048), website)
        .input('representative', sql.NVarChar(100), representative)
        .query(`
          INSERT INTO dbo.organizations (organization_code, organization_name, description, contact_email, contact_phone, status, address, website, representative)
          OUTPUT INSERTED.organization_id
          VALUES (@code, @name, @desc, @email, @phone, @status, @address, @website, @representative)
        `);
      return res.recordset[0].organization_id;
    };

    const orgGreenId = await createOrg(
      'GP-892-BNV-2021',
      'Quỹ Tình Nguyện Xanh (Green Life Vietnam)',
      'Chuyên các hoạt động phục hồi rừng, dọn sạch bãi biển và giáo dục lối sống xanh cho thanh niên.',
      'contact@greenlife.vn',
      '0903123456',
      'ACTIVE',
      { address: 'Quận 1, TP. Hồ Chí Minh', website: 'https://greenlife.example.org', representative: 'Trần Minh Quân' }
    );
    const orgRedCrossId = await createOrg(
      'CTD-334-QD-TW',
      'Hội Chữ Thập Đỏ Thanh Niên',
      'Tổ chức các phong trào hiến máu nhân đạo, sơ cứu cộng đồng và cứu trợ bà con vùng lũ lụt.',
      'info@redcrossyouth.org.vn',
      '02438221199',
      'ACTIVE',
      { address: 'Quận Cầu Giấy, Hà Nội', website: 'https://redcrossyouth.example.org', representative: 'Lê Thị Thu Hương' }
    );
    const orgTriThucId = await createOrg(
      'CLB-556-HSV-DHQG',
      'Dự án Ánh Sáng Tri Thức Vùng Cao',
      'Đưa giáo dục, thư viện sách và dạy tin học tới trẻ em vùng sâu vùng xa.',
      'anhsangtrithuc@gmail.com',
      '0912456789',
      'ACTIVE',
      { address: 'Quận Thanh Xuân, Hà Nội', website: 'https://anhsangtrithuc.example.org', representative: 'Hoàng Văn Bách' }
    );
    const orgDaNangId = await createOrg(
      'DK-8812-UBND-DN',
      'CLB Kết Nối Trái Tim Đà Nẵng',
      'Chăm sóc và tặng quà cho người già neo đơn, trẻ mồ côi tại miền Trung.',
      'ketnoitraitimdn@gmail.com',
      '0935112233',
      'PENDING',
      { address: 'Quận Hải Châu, Đà Nẵng', website: 'https://ketnoitraitimdn.example.org', representative: 'Phạm Thanh Bình' }
    );

    // 4. Organization Members
    const addOrgMember = async (orgId, userId, pos, assignedBy, isActive = 1, reqStatus = 'ACTIVE', reqNote = null) => {
      await new sql.Request(tx)
        .input('org_id', sql.Int, orgId)
        .input('user_id', sql.Int, userId)
        .input('pos', sql.NVarChar(100), pos)
        .input('assigned_by', sql.Int, assignedBy)
        .input('is_active', sql.Bit, isActive)
        .input('req_status', sql.VarChar(20), reqStatus)
        .input('req_note', sql.NVarChar(500), reqNote)
        .query(`
          INSERT INTO dbo.organization_members (organization_id, user_id, position_name, assigned_by, is_active, request_status, request_note)
          VALUES (@org_id, @user_id, @pos, @assigned_by, @is_active, @req_status, @req_note)
        `);
    };

    await addOrgMember(orgGreenId, orgGreenIdUser, 'Người phụ trách tổ chức', adminId, 1, 'ACTIVE');
    await addOrgMember(orgGreenId, coordMinhId, 'Điều phối viên hiện trường', orgGreenIdUser, 1, 'ACTIVE');
    await addOrgMember(orgRedCrossId, orgRedCrossUser, 'Người phụ trách tổ chức', adminId, 1, 'ACTIVE');
    await addOrgMember(orgTriThucId, orgTriThucUser, 'Người phụ trách tổ chức', adminId, 1, 'ACTIVE');
    await addOrgMember(orgDaNangId, orgDaNangUser, 'Người phụ trách tổ chức', adminId, 1, 'ACTIVE');
    // Mẫu 1 TNV đang gửi đơn xin làm Điều phối viên cho Green Life để test luồng duyệt
    await addOrgMember(orgGreenId, volLongId, 'Điều phối viên ca sáng', volLongId, 0, 'REQUESTED', 'Em có kinh nghiệm cứu hộ biển và muốn hỗ trợ điều phối viên tại Vũng Tàu.');

    // 5. Program Categories
    const catMap = {};
    const catsData = [
      ['ENV', 'Bảo vệ Môi trường', 'Trồng cây, dọn rác, tái chế, bảo tồn đa dạng sinh học'],
      ['EDU', 'Giáo dục & Trẻ em', 'Dạy học vùng cao, phổ cập tin học, tặng sách'],
      ['MED', 'Y tế & Sức khỏe', 'Hiến máu nhân đạo, khám bệnh từ thiện, sơ cấp cứu'],
      ['RELIEF', 'Cứu trợ Khẩn cấp', 'Cứu trợ lũ lụt, bão, hỗ trợ vùng thiên tai'],
      ['CARE', 'Chăm sóc Người già & Khuyết tật', 'Thăm viện dưỡng lão, hỗ trợ người khuyết tật'],
      ['COMM', 'Văn hóa & Cộng đồng', 'Bảo tồn văn hóa, các sự kiện thiện nguyện cộng đồng']
    ];
    for (const [code, name, desc] of catsData) {
      const c = await new sql.Request(tx)
        .input('code', sql.VarChar(50), code)
        .input('name', sql.NVarChar(100), name)
        .input('desc', sql.NVarChar(500), desc)
        .input('created_by', sql.Int, adminId)
        .query(`INSERT INTO dbo.program_categories (category_code, category_name, description, created_by) OUTPUT INSERTED.category_id VALUES (@code, @name, @desc, @created_by)`);
      catMap[code] = c.recordset[0].category_id;
    }

    // 6. Skills
    const skillMap = {};
    const skillsData = [
      ['FIRST_AID', 'Sơ cấp cứu cơ bản', 'Xử lý vết thương, hô hấp nhân tạo, sơ cứu ban đầu'],
      ['TEAMWORK', 'Làm việc nhóm', 'Phối hợp nhịp nhàng với thành viên và điều phối viên'],
      ['ENGLISH', 'Giao tiếp tiếng Anh', 'Giao tiếp và hướng dẫn tình nguyện viên quốc tế'],
      ['TEACHING', 'Dạy học & Truyền đạt', 'Kỹ năng sư phạm, hướng dẫn trẻ em'],
      ['RESCUE', 'Kỹ năng bơi lội & Cứu hộ', 'Hỗ trợ an toàn sông nước và khu vực ven biển'],
      ['MEDIA', 'Chụp ảnh & Truyền thông', 'Ghi hình tư liệu, viết bài truyền thông thiện nguyện']
    ];
    for (const [code, name, desc] of skillsData) {
      const s = await new sql.Request(tx)
        .input('code', sql.VarChar(50), code)
        .input('name', sql.NVarChar(100), name)
        .input('desc', sql.NVarChar(500), desc)
        .query(`INSERT INTO dbo.skills (skill_code, skill_name, description) OUTPUT INSERTED.skill_id VALUES (@code, @name, @desc)`);
      skillMap[code] = s.recordset[0].skill_id;
    }

    // 7. Volunteer Profiles & Volunteer Skills (Điều phối viên cũng có hồ sơ TNV như yêu cầu!)
    const addProfile = async (userId, dob, city, district, bio, availability, prefCatCode) => {
      await new sql.Request(tx)
        .input('user_id', sql.Int, userId)
        .input('dob', sql.Date, dob)
        .input('city', sql.NVarChar(100), city)
        .input('district', sql.NVarChar(100), district)
        .input('bio', sql.NVarChar(1000), bio)
        .input('availability', sql.NVarChar(500), availability)
        .input('pref_cat', sql.Int, catMap[prefCatCode])
        .query(`
          INSERT INTO dbo.volunteer_profiles (user_id, date_of_birth, city, district, bio, availability, preferred_category_id)
          VALUES (@user_id, @dob, @city, @district, @bio, @availability, @pref_cat)
        `);
    };

    await addProfile(volAnId, '2003-05-18', 'TP. Hồ Chí Minh', 'Quận 1', 'Sinh viên năm 3 ĐHQG HCM, đam mê các chiến dịch mùa hè xanh.', 'Cuối tuần (Thứ 7, Chủ nhật)', 'ENV');
    await addProfile(volMaiId, '2001-11-04', 'Hà Nội', 'Cầu Giấy', 'Giáo viên trẻ, mong muốn mang kiến thức tới trẻ em vùng cao.', 'Chủ nhật hàng tuần', 'EDU');
    await addProfile(volLongId, '2004-08-22', 'Đà Nẵng', 'Sơn Trà', 'Thành viên đội cứu hộ bờ biển trẻ, thể lực tốt.', 'Linh hoạt cả tuần', 'RELIEF');
    await addProfile(coordMinhId, '2000-03-15', 'TP. Hồ Chí Minh', 'Quận 3', 'Tình nguyện viên kỳ cựu, hiện là Điều phối viên của Green Life Vietnam.', 'Thứ 7 & Chủ nhật', 'ENV');

    const addVolSkill = async (userId, skillCode, proficiency, note) => {
      await new sql.Request(tx)
        .input('user_id', sql.Int, userId)
        .input('skill_id', sql.Int, skillMap[skillCode])
        .input('prof', sql.TinyInt, proficiency)
        .input('note', sql.NVarChar(500), note)
        .query(`INSERT INTO dbo.volunteer_skills (user_id, skill_id, proficiency, experience_note) VALUES (@user_id, @skill_id, @prof, @note)`);
    };
    await addVolSkill(volAnId, 'FIRST_AID', 4, 'Có chứng chỉ sơ cấp cứu Chữ thập đỏ');
    await addVolSkill(volAnId, 'TEAMWORK', 5, 'Tham gia 4 chiến dịch lớn');
    await addVolSkill(volMaiId, 'TEACHING', 5, 'Giáo viên tiểu học 3 năm');
    await addVolSkill(volLongId, 'RESCUE', 5, 'Đội cứu hộ bờ biển Đà Nẵng');
    await addVolSkill(coordMinhId, 'TEAMWORK', 5, 'Điều phối nhiều ca sự kiện 50+ TNV');

    // 8. Programs, Shifts, Requirements & Status History
    const createProgram = async ({ code, name, desc, orgId, catCode, location, city, startsAt, endsAt, deadline, capacity, minHours, status, banner, benefits, createdBy }) => {
      const p = await new sql.Request(tx)
        .input('code', sql.VarChar(50), code)
        .input('name', sql.NVarChar(255), name)
        .input('desc', sql.NVarChar(sql.MAX), desc)
        .input('org_id', sql.Int, orgId)
        .input('cat_id', sql.Int, catMap[catCode])
        .input('location', sql.NVarChar(255), location)
        .input('city', sql.NVarChar(100), city)
        .input('starts_at', sql.DateTime2, new Date(startsAt))
        .input('ends_at', sql.DateTime2, new Date(endsAt))
        .input('deadline', sql.DateTime2, new Date(deadline))
        .input('capacity', sql.Int, capacity)
        .input('min_hours', sql.Decimal(7, 2), minHours)
        .input('status', sql.VarChar(20), status)
        .input('created_by', sql.Int, createdBy)
        .input('banner', sql.NVarChar(2048), banner)
        .input('benefits', sql.NVarChar(1000), benefits)
        .query(`
          INSERT INTO dbo.programs (program_code, program_name, description, organization_id, category_id, location, city, starts_at, ends_at, registration_deadline, capacity, min_hours, status, created_by, banner, benefits)
          OUTPUT INSERTED.program_id
          VALUES (@code, @name, @desc, @org_id, @cat_id, @location, @city, @starts_at, @ends_at, @deadline, @capacity, @min_hours, @status, @created_by, @banner, @benefits)
        `);
      const programId = p.recordset[0].program_id;
      await new sql.Request(tx)
        .input('prog_id', sql.Int, programId)
        .input('new_status', sql.VarChar(20), status)
        .input('event_type', sql.VarChar(50), status === 'DRAFT' ? 'CREATE' : 'PUBLISH')
        .input('actor_id', sql.Int, createdBy)
        .query(`INSERT INTO dbo.program_status_history (program_id, old_status, new_status, event_type, actor_id) VALUES (@prog_id, NULL, @new_status, @event_type, @actor_id)`);
      return programId;
    };

    const addShift = async (programId, name, startsAt, endsAt, locationNote, instructions, createdBy) => {
      const s = await new sql.Request(tx)
        .input('prog_id', sql.Int, programId)
        .input('name', sql.NVarChar(100), name)
        .input('starts_at', sql.DateTime2, new Date(startsAt))
        .input('ends_at', sql.DateTime2, new Date(endsAt))
        .input('loc_note', sql.NVarChar(255), locationNote)
        .input('instr', sql.NVarChar(1000), instructions)
        .input('created_by', sql.Int, createdBy)
        .query(`
          INSERT INTO dbo.program_shifts (program_id, shift_name, starts_at, ends_at, location_note, instructions, created_by)
          OUTPUT INSERTED.shift_id
          VALUES (@prog_id, @name, @starts_at, @ends_at, @loc_note, @instr, @created_by)
        `);
      return s.recordset[0].shift_id;
    };

    const addReq = async (programId, skillCode, minLevel, isReq, desc) => {
      await new sql.Request(tx)
        .input('prog_id', sql.Int, programId)
        .input('skill_id', sql.Int, skillMap[skillCode])
        .input('min_lvl', sql.TinyInt, minLevel)
        .input('is_req', sql.Bit, isReq)
        .input('desc', sql.NVarChar(500), desc)
        .query(`INSERT INTO dbo.program_requirements (program_id, skill_id, minimum_level, is_required, description) VALUES (@prog_id, @skill_id, @min_lvl, @is_req, @desc)`);
    };

    // Chương trình 1: OPEN (đang tuyển)
    const prog1 = await createProgram({
      code: 'PRG-2026-001',
      banner: 'https://images.unsplash.com/photo-1618477461853-cf6ed80faba5?w=800&auto=format&fit=crop&q=80',
      benefits: 'Được cấp găng tay và dụng cụ thu gom, hướng dẫn phân loại rác và xác nhận giờ tình nguyện.',
      name: 'Chiến Dịch Làm Sạch Biển Vũng Tàu - Đại Dương Không Rác Thải',
      desc: 'Thu gom, phân loại rác thải nhựa dọc 5km bờ biển Bãi Sau Vũng Tàu và tuyên truyền du khách bảo vệ môi trường biển.',
      orgId: orgGreenId,
      catCode: 'ENV',
      location: 'Bãi Sau, TP. Vũng Tàu (Tập trung tại Đài Liệt Sĩ)',
      city: 'Bà Rịa - Vũng Tàu',
      startsAt: '2026-12-20T07:00:00+07:00',
      endsAt: '2026-12-20T17:00:00+07:00',
      deadline: '2026-12-18T23:59:00+07:00',
      capacity: 50,
      minHours: 4.0,
      status: 'OPEN',
      createdBy: orgGreenIdUser
    });
    await addShift(prog1, 'Ca Sáng: Thu gom rác bãi biển', '2026-12-20T07:00:00+07:00', '2026-12-20T11:30:00+07:00', 'Cổng Đài Liệt Sĩ Bãi Sau', 'Mang giày thể thao, nón rộng vành', orgGreenIdUser);
    await addShift(prog1, 'Ca Chiều: Phân loại & Truyền thông', '2026-12-20T13:30:00+07:00', '2026-12-20T17:00:00+07:00', 'Điểm tập kết số 2', 'Phân loại rác tái chế tại trạm', orgGreenIdUser);
    await addReq(prog1, 'TEAMWORK', 2, 1, 'Cần phối hợp nhóm thu gom theo khu vực');
    await addReq(prog1, 'FIRST_AID', 2, 0, 'Ưu tiên có kỹ năng sơ cứu cơ bản');

    // Chương trình 2: ONGOING (đang diễn ra - Điều phối viên có thể điểm danh ngay!)
    const prog2 = await createProgram({
      code: 'PRG-2026-002',
      banner: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=800&auto=format&fit=crop&q=80',
      benefits: 'Được trang bị ủng, găng tay bảo hộ và hướng dẫn kỹ thuật trồng cây ngập mặn tại hiện trường.',
      name: 'Trồng Rừng Ngập Mặn Cần Giờ - Lá Phổi Xanh Thành Phố',
      desc: 'Trồng mới 1.500 cây đước tại khu dự trữ sinh quyển Cần Giờ.',
      orgId: orgGreenId,
      catCode: 'ENV',
      location: 'Xã Long Hòa, Huyện Cần Giờ',
      city: 'TP. Hồ Chí Minh',
      startsAt: '2026-12-01T06:30:00+07:00',
      endsAt: '2026-12-01T16:30:00+07:00',
      deadline: '2026-11-29T23:59:00+07:00',
      capacity: 40,
      minHours: 4.0,
      status: 'ONGOING',
      createdBy: orgGreenIdUser
    });
    const shift2a = await addShift(prog2, 'Ca Sáng: Trồng cây khu A', '2026-12-01T06:30:00+07:00', '2026-12-01T11:00:00+07:00', 'Bến đò Cần Giờ', 'Trang bị ủng và găng tay bảo hộ', orgGreenIdUser);
    await addShift(prog2, 'Ca Chiều: Chăm sóc & Dọn vệ sinh', '2026-12-01T13:00:00+07:00', '2026-12-01T16:30:00+07:00', 'Khu B rừng ngập mặn', 'Kiểm tra rào chắn bảo vệ cây con', orgGreenIdUser);
    await addReq(prog2, 'TEAMWORK', 3, 1, 'Làm việc theo tổ 5 người');

    // Chương trình 3: OPEN (Hội chữ thập đỏ)
    const prog3 = await createProgram({
      code: 'PRG-2026-003',
      banner: 'https://images.unsplash.com/photo-1615461066841-6116e61058f4?w=800&auto=format&fit=crop&q=80',
      benefits: 'Được hướng dẫn tiếp đón người hiến máu, hỗ trợ sơ cấp cứu và cấp giấy xác nhận tham gia.',
      name: 'Ngày Hội Hiến Máu Nhân Đạo - Giọt Hồng Trao Đi',
      desc: 'Hỗ trợ điều phối người hiến máu, chăm sóc sau hiến máu và tiếp đón tại Viện Huyết Học.',
      orgId: orgRedCrossId,
      catCode: 'MED',
      location: 'Viện Huyết Học Trung Ương, Cầu Giấy',
      city: 'Hà Nội',
      startsAt: '2026-12-25T07:30:00+07:00',
      endsAt: '2026-12-25T16:30:00+07:00',
      deadline: '2026-12-22T23:59:00+07:00',
      capacity: 30,
      minHours: 4.0,
      status: 'OPEN',
      createdBy: orgRedCrossUser
    });
    await addShift(prog3, 'Ca Sáng: Đón tiếp & Hướng dẫn', '2026-12-25T07:30:00+07:00', '2026-12-25T11:30:00+07:00', 'Sảnh tầng 1', 'Mặc áo đồng phục tình nguyện', orgRedCrossUser);
    await addReq(prog3, 'FIRST_AID', 3, 1, 'Biết xử lý người choáng nhẹ sau hiến máu');

    // Chương trình 4: COMPLETED (đã hoàn thành - có đầy đủ giờ xác nhận & participation_records & feedback)
    const prog4 = await createProgram({
      code: 'PRG-2026-004',
      banner: 'https://images.unsplash.com/photo-1576765608535-5f04d1e3f289?w=800&auto=format&fit=crop&q=80',
      benefits: 'Được hướng dẫn chuẩn bị suất ăn an toàn và xác nhận giờ hỗ trợ tại viện dưỡng lão.',
      name: 'Bữa Cơm Yêu Thương Tại Viện Dưỡng Lão Thị Nghè',
      desc: 'Nấu và phục vụ 200 suất ăn dinh dưỡng, giao lưu văn nghệ cùng các cụ già.',
      orgId: orgGreenId,
      catCode: 'CARE',
      location: '153 Xô Viết Nghệ Tĩnh, Bình Thạnh',
      city: 'TP. Hồ Chí Minh',
      startsAt: '2026-11-15T08:00:00+07:00',
      endsAt: '2026-11-15T14:00:00+07:00',
      deadline: '2026-11-13T23:59:00+07:00',
      capacity: 25,
      minHours: 4.0,
      status: 'COMPLETED',
      createdBy: orgGreenIdUser
    });
    const shift4 = await addShift(prog4, 'Ca Trọn Ngày: Nấu ăn & Giao lưu', '2026-11-15T08:00:00+07:00', '2026-11-15T14:00:00+07:00', 'Khu bếp trung tâm', 'Tuân thủ vệ sinh an toàn thực phẩm', orgGreenIdUser);

    // 9. Applications, Reviews, Attendance, HourConfirmations, ParticipationRecords, Feedback
    const createApp = async (code, progId, volId, motivation, status) => {
      const a = await new sql.Request(tx)
        .input('code', sql.VarChar(50), code)
        .input('prog_id', sql.Int, progId)
        .input('vol_id', sql.Int, volId)
        .input('motiv', sql.NVarChar(1000), motivation)
        .input('status', sql.VarChar(20), status)
        .query(`
          INSERT INTO dbo.applications (application_code, program_id, volunteer_id, motivation, status)
          OUTPUT INSERTED.application_id
          VALUES (@code, @prog_id, @vol_id, @motiv, @status)
        `);
      return a.recordset[0].application_id;
    };

    // Đơn cho prog1 (OPEN)
    const app1An = await createApp('APP-2026-001', prog1, volAnId, 'Em đã tham gia nhiều chiến dịch dọn rác biển và có kỹ năng sơ cứu.', 'APPROVED');
    await new sql.Request(tx)
      .input('app_id', sql.Int, app1An).input('rev_id', sql.Int, orgGreenIdUser)
      .query(`INSERT INTO dbo.application_reviews (application_id, reviewer_id, decision, reason) VALUES (@app_id, @rev_id, 'APPROVED', N'Hồ sơ phù hợp yêu cầu')`);

    await createApp('APP-2026-002', prog1, volMaiId, 'Em muốn tham gia cùng nhóm cuối tuần.', 'PENDING');

    // Đơn cho prog2 (ONGOING) -> đã duyệt để ĐPV điểm danh trực tiếp!
    const app2An = await createApp('APP-2026-003', prog2, volAnId, 'Sẵn sàng tham gia trồng rừng Cần Giờ cả ngày.', 'APPROVED');
    await new sql.Request(tx)
      .input('app_id', sql.Int, app2An).input('rev_id', sql.Int, orgGreenIdUser)
      .query(`INSERT INTO dbo.application_reviews (application_id, reviewer_id, decision, reason) VALUES (@app_id, @rev_id, 'APPROVED', N'Đạt điều kiện')`);

    const app2Long = await createApp('APP-2026-004', prog2, volLongId, 'Có sức khỏe tốt, kinh nghiệm đi thực địa.', 'APPROVED');
    await new sql.Request(tx)
      .input('app_id', sql.Int, app2Long).input('rev_id', sql.Int, orgGreenIdUser)
      .query(`INSERT INTO dbo.application_reviews (application_id, reviewer_id, decision, reason) VALUES (@app_id, @rev_id, 'APPROVED', N'Đạt điều kiện')`);

    // Điểm danh mẫu ca 2a của An (đã check-in/check-out, giờ đang PENDING chờ Tổ chức xác nhận!)
    const att2An = await new sql.Request(tx)
      .input('app_id', sql.Int, app2An).input('shift_id', sql.Int, shift2a).input('prog_id', sql.Int, prog2)
      .input('cin', sql.DateTime2, new Date('2026-12-01T06:35:00+07:00'))
      .input('cout', sql.DateTime2, new Date('2026-12-01T11:00:00+07:00'))
      .input('rec_by', sql.Int, coordMinhId)
      .query(`
        INSERT INTO dbo.attendance_records (application_id, shift_id, program_id, status, check_in, check_out, recorded_by)
        OUTPUT INSERTED.attendance_id
        VALUES (@app_id, @shift_id, @prog_id, 'PRESENT', @cin, @cout, @rec_by)
      `);
    await new sql.Request(tx)
      .input('att_id', sql.Int, att2An.recordset[0].attendance_id)
      .input('prop_min', sql.Int, 265)
      .input('prop_by', sql.Int, coordMinhId)
      .query(`INSERT INTO dbo.hour_confirmations (attendance_id, proposed_minutes, proposed_by, status) VALUES (@att_id, @prop_min, @prop_by, 'PENDING')`);

    // Đơn cho prog4 (COMPLETED) -> đã xác nhận 360 phút = 6 giờ -> participation_records COMPLETED + feedback
    const app4An = await createApp('APP-2026-005', prog4, volAnId, 'Đăng ký hỗ trợ nấu ăn cho các cụ.', 'APPROVED');
    await new sql.Request(tx)
      .input('app_id', sql.Int, app4An).input('rev_id', sql.Int, orgGreenIdUser)
      .query(`INSERT INTO dbo.application_reviews (application_id, reviewer_id, decision, reason) VALUES (@app_id, @rev_id, 'APPROVED', N'Đã duyệt')`);

    const att4An = await new sql.Request(tx)
      .input('app_id', sql.Int, app4An).input('shift_id', sql.Int, shift4).input('prog_id', sql.Int, prog4)
      .input('cin', sql.DateTime2, new Date('2026-11-15T08:00:00+07:00'))
      .input('cout', sql.DateTime2, new Date('2026-11-15T14:00:00+07:00'))
      .input('rec_by', sql.Int, coordMinhId)
      .query(`
        INSERT INTO dbo.attendance_records (application_id, shift_id, program_id, status, check_in, check_out, recorded_by)
        OUTPUT INSERTED.attendance_id
        VALUES (@app_id, @shift_id, @prog_id, 'PRESENT', @cin, @cout, @rec_by)
      `);
    await new sql.Request(tx)
      .input('att_id', sql.Int, att4An.recordset[0].attendance_id)
      .input('prop_min', sql.Int, 360).input('conf_min', sql.Int, 360)
      .input('prop_by', sql.Int, coordMinhId).input('dec_by', sql.Int, orgGreenIdUser)
      .query(`
        INSERT INTO dbo.hour_confirmations (attendance_id, proposed_minutes, confirmed_minutes, proposed_by, decided_by, status, decided_at)
        VALUES (@att_id, @prop_min, @conf_min, @prop_by, @dec_by, 'CONFIRMED', SYSUTCDATETIME())
      `);
    await new sql.Request(tx)
      .input('app_id', sql.Int, app4An)
      .input('code', sql.VarChar(50), 'VCN-CERT-2026-005')
      .input('hours', sql.Decimal(9, 2), 6.0)
      .input('shifts', sql.Int, 1)
      .input('conf_by', sql.Int, orgGreenIdUser)
      .query(`
        INSERT INTO dbo.participation_records (application_id, confirmation_code, hours_confirmed, attended_shifts, result, confirmed_by, note)
        VALUES (@app_id, @code, @hours, @shifts, 'COMPLETED', @conf_by, N'Hoàn thành xuất sắc toàn bộ ca hoạt động')
      `);
    await new sql.Request(tx)
      .input('prog_id', sql.Int, prog4).input('vol_id', sql.Int, volAnId)
      .query(`INSERT INTO dbo.program_feedback (program_id, volunteer_id, rating, comment) VALUES (@prog_id, @vol_id, 5, N'Ban tổ chức và điều phối viên rất nhiệt tình, chu đáo!')`);

    // 10. Notifications & Audit Logs
    await createNotificationSql(tx, {
      userId: volAnId,
      programId: prog1,
      applicationId: app1An,
      notificationType: 'REVIEW',
      title: 'Đơn đăng ký đã được phê duyệt',
      message: 'Đơn tham gia "Chiến Dịch Làm Sạch Biển Vũng Tàu" của bạn đã được chấp thuận.'
    });
    await createNotificationSql(tx, {
      userId: volAnId,
      programId: prog4,
      applicationId: app4An,
      notificationType: 'HOURS',
      title: 'Đã xác nhận 6.00 giờ tình nguyện',
      message: 'Tổ chức đã xác nhận 360 phút (6.00 giờ) cho chương trình "Bữa Cơm Yêu Thương".'
    });
    await createNotificationSql(tx, {
      userId: adminId,
      notificationType: 'SYSTEM',
      title: 'Tổ chức mới chờ xác minh',
      message: 'CLB Kết Nối Trái Tim Đà Nẵng (DK-8812-UBND-DN) đang chờ Admin phê duyệt kích hoạt.'
    });

    await writeAuditLog(tx, {
      actorId: adminId,
      action: 'SYSTEM_SEED',
      resourceType: 'DATABASE',
      resourceId: 'VOLUNTEER_CONNECTION_SYSTEM',
      result: 'SUCCESS',
      reason: 'Khởi tạo dữ liệu chuẩn 23 bảng SQL Server theo Chương III'
    });

    await tx.commit();
    console.log('✅ Seeded SQL Server VOLUNTEER_CONNECTION_SYSTEM (23 tables) successfully.');
  } catch (err) {
    await tx.rollback();
    console.error('❌ Seed SQL Server failed:', err);
    throw err;
  }
};

export const initDatabase = async () => {
  const pool = await getPool();
  // Kiểm tra bảng users đã tồn tại chưa; nếu chưa thì chạy schema.sql qua batch
  const tblCheck = await pool.request().query(`SELECT OBJECT_ID(N'dbo.users', N'U') AS id`);
  if (!tblCheck.recordset[0].id) {
    const schemaPath = path.join(__dirname, 'sql', 'schema.sql');
    const rawSql = fs.readFileSync(schemaPath, 'utf8');
    const batches = rawSql.split(/^\s*GO\s*$/gim).map((b) => b.trim()).filter(Boolean);
    for (const batch of batches) {
      await pool.request().batch(batch);
    }
  }
  const experienceSql = fs.readFileSync(path.join(__dirname, 'sql', 'experience.sql'), 'utf8');
  for (const batch of experienceSql.split(/^\s*GO\s*$/gim).map((part) => part.trim()).filter(Boolean)) {
    await pool.request().batch(batch);
  }
  await seedDatabase(false);
};
