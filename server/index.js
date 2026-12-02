import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import sql from 'mssql/msnodesqlv8.js';
import { getPool, initDatabase, seedDatabase, writeAuditLog, createNotificationSql } from './db.js';

const app = express();
const PORT = process.env.PORT || 5000;
const AUTH_SECRET = process.env.AUTH_SECRET || 'vconnect-session-secret-2026';
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

app.use(cors());
app.use(express.json());

// Request logging
app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ==========================================
// AUTH TOKEN & ROLE HELPERS
// ==========================================
const signToken = (payload) => {
  const body = { ...payload, exp: Date.now() + TOKEN_TTL_MS };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
};

const verifyToken = (token) => {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', AUTH_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
};

const attachAuth = (req, _res, next) => {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    req.auth = verifyToken(header.slice(7).trim());
  } else {
    req.auth = null;
  }
  next();
};

const requireAuth = (req, res, next) => {
  if (!req.auth) {
    return res.status(401).json({ success: false, error: 'Vui lòng đăng nhập để thực hiện thao tác này!' });
  }
  next();
};

const requireRole = (...roles) => (req, res, next) => {
  if (!req.auth) {
    return res.status(401).json({ success: false, error: 'Vui lòng đăng nhập để thực hiện thao tác này!' });
  }
  if (!roles.includes(req.auth.role)) {
    return res.status(403).json({ success: false, error: 'Bạn không có quyền thực hiện thao tác này!' });
  }
  next();
};

app.use(attachAuth);

const roleToClient = (roleCode) => {
  switch (roleCode) {
    case 'VOLUNTEER': return 'volunteer';
    case 'ORGANIZER': return 'organization';
    case 'COORDINATOR': return 'coordinator';
    case 'ADMIN': return 'admin';
    default: return 'guest';
  }
};

const generateCertificateCode = (appId, programId, volunteerId) => {
  const hash = crypto
    .createHash('sha256')
    .update(`${appId}:${programId}:${volunteerId}`)
    .digest('hex')
    .slice(0, 6)
    .toUpperCase();
  return `VCN-CERT-${appId}-${hash}`;
};

// Tính số phút giao giữa [checkIn, checkOut] và [shiftStart, shiftEnd] (Mục 2.2.6)
const computeOverlapMinutes = (checkIn, checkOut, shiftStart, shiftEnd) => {
  const start = Math.max(new Date(checkIn).getTime(), new Date(shiftStart).getTime());
  const end = Math.min(new Date(checkOut).getTime(), new Date(shiftEnd).getTime());
  if (end <= start) return 0;
  return Math.floor((end - start) / 60000);
};

// ==========================================
// RATE LIMITING FOR LOGIN
// ==========================================
const loginAttempts = new Map();
const MAX_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const ADMIN_RECOVERY_CODE = 'VCADM-2026-RECOVERY';

const getAttemptKey = (email) => (email || '').toLowerCase().trim();

const checkRateLimit = (email) => {
  const key = getAttemptKey(email);
  const entry = loginAttempts.get(key);
  if (!entry) return { limited: false };
  if (entry.lockedUntil && Date.now() < entry.lockedUntil) return { limited: true };
  if (entry.lockedUntil && Date.now() >= entry.lockedUntil) loginAttempts.delete(key);
  return { limited: false };
};

const recordFailedAttempt = async (pool, email) => {
  const key = getAttemptKey(email);
  const entry = loginAttempts.get(key) || { count: 0, lockedUntil: null };
  entry.count += 1;
  if (entry.count >= MAX_ATTEMPTS) {
    entry.lockedUntil = Date.now() + LOCK_DURATION_MS;
    if (entry.count === MAX_ATTEMPTS && pool) {
      try {
        const adminRes = await pool.request().query(`
          SELECT TOP 1 u.user_id FROM dbo.users u
          JOIN dbo.user_roles ur ON u.user_id = ur.user_id
          JOIN dbo.roles r ON ur.role_id = r.role_id
          WHERE r.role_code = 'ADMIN'
        `);
        if (adminRes.recordset[0]) {
          await createNotificationSql(pool, {
            userId: adminRes.recordset[0].user_id,
            notificationType: 'SYSTEM',
            title: '🚨 Cảnh báo bảo mật: Nhập sai mật khẩu 5 lần',
            message: `Tài khoản "${email}" đã đăng nhập sai 5 lần liên tiếp và bị tạm khóa 15 phút.`
          });
        }
        await writeAuditLog(pool, {
          action: 'LOGIN_LOCKED',
          resourceType: 'AUTH',
          resourceId: email,
          result: 'DENIED',
          reason: 'Nhập sai mật khẩu 5 lần liên tiếp'
        });
      } catch (e) {
        console.error(e.message);
      }
    }
  }
  loginAttempts.set(key, entry);
  return entry;
};

const clearAttempts = (email) => loginAttempts.delete(getAttemptKey(email));

// ==========================================
// HELPER: BUILD USER SESSION OBJECT FROM SQL
// ==========================================
const buildUserSession = async (pool, userId) => {
  const uRes = await pool.request()
    .input('uid', sql.Int, userId)
    .query(`
      SELECT u.user_id, u.username, u.full_name, u.email, u.phone, u.status, u.created_at,
             r.role_code, r.role_name
      FROM dbo.users u
      JOIN dbo.user_roles ur ON u.user_id = ur.user_id
      JOIN dbo.roles r ON ur.role_id = r.role_id
      WHERE u.user_id = @uid
    `);
  const row = uRes.recordset[0];
  if (!row) return null;

  const clientRole = roleToClient(row.role_code);

  // Membership in organizations (cho ORGANIZER / COORDINATOR / VOLUNTEER)
  const memRes = await pool.request()
    .input('uid', sql.Int, userId)
    .query(`
      SELECT om.*, o.organization_code, o.organization_name, o.status AS org_status
      FROM dbo.organization_members om
      JOIN dbo.organizations o ON om.organization_id = o.organization_id
      WHERE om.user_id = @uid
    `);

  const profileRes = await pool.request()
    .input('uid', sql.Int, userId)
    .query(`
      SELECT vp.*, pc.category_name AS preferred_category_name
      FROM dbo.volunteer_profiles vp
      LEFT JOIN dbo.program_categories pc ON vp.preferred_category_id = pc.category_id
      WHERE vp.user_id = @uid
    `);

  const skillsRes = await pool.request()
    .input('uid', sql.Int, userId)
    .query(`
      SELECT vs.volunteer_skill_id, vs.skill_id, s.skill_code, s.skill_name, vs.proficiency, vs.experience_note
      FROM dbo.volunteer_skills vs
      JOIN dbo.skills s ON vs.skill_id = s.skill_id
      WHERE vs.user_id = @uid
    `);

  const hoursRes = await pool.request()
    .input('uid', sql.Int, userId)
    .query(`
      SELECT ISNULL(SUM(hc.confirmed_minutes), 0) AS total_minutes,
             COUNT(DISTINCT CASE WHEN pr.result = 'COMPLETED' THEN pr.participation_id END) AS completed_count
      FROM dbo.applications a
      LEFT JOIN dbo.attendance_records ar ON a.application_id = ar.application_id
      LEFT JOIN dbo.hour_confirmations hc ON ar.attendance_id = hc.attendance_id AND hc.status = 'CONFIRMED'
      LEFT JOIN dbo.participation_records pr ON a.application_id = pr.application_id
      WHERE a.volunteer_id = @uid
    `);

  const profile = profileRes.recordset[0] || null;
  const activeOrgs = memRes.recordset.filter((m) => m.is_active);
  const primaryOrg = activeOrgs[0] || memRes.recordset[0] || null;

  const totalMinutes = hoursRes.recordset[0]?.total_minutes || 0;
  const completedCount = hoursRes.recordset[0]?.completed_count || 0;

  return {
    id: clientRole === 'organization' && primaryOrg ? primaryOrg.organization_id : row.user_id,
    userId: row.user_id,
    username: row.username,
    fullName: row.full_name,
    name: clientRole === 'organization' && primaryOrg ? primaryOrg.organization_name : row.full_name,
    email: row.email,
    phone: row.phone,
    status: row.status,
    role: clientRole,
    roleCode: row.role_code,
    roleName: row.role_name,
    organizationId: primaryOrg ? primaryOrg.organization_id : null,
    organizationName: primaryOrg ? primaryOrg.organization_name : null,
    memberOrganizations: memRes.recordset,
    hasVolunteerProfile: Boolean(profile),
    dob: profile?.date_of_birth ? new Date(profile.date_of_birth).toISOString().split('T')[0] : null,
    city: profile?.city || '',
    district: profile?.district || '',
    address: [profile?.district, profile?.city].filter(Boolean).join(', '),
    bio: profile?.bio || '',
    availability: profile?.availability || '',
    preferredCategoryId: profile?.preferred_category_id || null,
    skills: skillsRes.recordset.map((s) => s.skill_name),
    skillDetails: skillsRes.recordset,
    totalHours: Number((totalMinutes / 60).toFixed(2)),
    completedActivitiesCount: completedCount
  };
};

// ==========================================
// 1. BOOTSTRAP & HEALTH
// ==========================================
app.get('/api/health', async (_req, res) => {
  try {
    const pool = await getPool();
    await pool.request().query('SELECT 1 AS ok');
    res.json({ status: 'ok', database: 'SQL Server (VOLUNTEER_CONNECTION_SYSTEM)', serverTime: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

app.get('/api/bootstrap', async (_req, res) => {
  try {
    const pool = await getPool();

    const [
      catRes,
      skillRes,
      roleRes,
      orgRes,
      memRes,
      userRes,
      progRes,
      shiftRes,
      reqRes,
      histRes,
      appRes,
      appRevRes,
      appAttRes,
      attRes,
      adjRes,
      hourRes,
      partRes,
      fbRes,
      notifRes,
      auditRes
    ] = await Promise.all([
      pool.request().query(`SELECT * FROM dbo.program_categories ORDER BY category_id`),
      pool.request().query(`SELECT * FROM dbo.skills ORDER BY skill_id`),
      pool.request().query(`SELECT * FROM dbo.roles ORDER BY role_id`),
      pool.request().query(`SELECT * FROM dbo.organizations ORDER BY organization_id DESC`),
      pool.request().query(`
        SELECT om.*, o.organization_name, o.organization_code, u.full_name, u.email, r.role_code
        FROM dbo.organization_members om
        JOIN dbo.organizations o ON om.organization_id = o.organization_id
        JOIN dbo.users u ON om.user_id = u.user_id
        JOIN dbo.user_roles ur ON u.user_id = ur.user_id
        JOIN dbo.roles r ON ur.role_id = r.role_id
        ORDER BY om.joined_at DESC
      `),
      pool.request().query(`
        SELECT u.user_id, u.username, u.full_name, u.email, u.phone, u.status, u.created_at,
               r.role_id, r.role_code, r.role_name,
               vp.date_of_birth, vp.city, vp.district, vp.bio, vp.availability, vp.preferred_category_id
        FROM dbo.users u
        JOIN dbo.user_roles ur ON u.user_id = ur.user_id
        JOIN dbo.roles r ON ur.role_id = r.role_id
        LEFT JOIN dbo.volunteer_profiles vp ON u.user_id = vp.user_id
        ORDER BY u.user_id DESC
      `),
      pool.request().query(`
        SELECT p.*, o.organization_name, o.organization_code, o.status AS org_status,
               c.category_name, c.category_code, u.full_name AS creator_name
        FROM dbo.programs p
        JOIN dbo.organizations o ON p.organization_id = o.organization_id
        JOIN dbo.program_categories c ON p.category_id = c.category_id
        JOIN dbo.users u ON p.created_by = u.user_id
        ORDER BY p.program_id DESC
      `),
      pool.request().query(`SELECT * FROM dbo.program_shifts ORDER BY starts_at ASC`),
      pool.request().query(`
        SELECT pr.*, s.skill_name, s.skill_code
        FROM dbo.program_requirements pr
        JOIN dbo.skills s ON pr.skill_id = s.skill_id
      `),
      pool.request().query(`
        SELECT h.*, u.full_name AS actor_name
        FROM dbo.program_status_history h
        LEFT JOIN dbo.users u ON h.actor_id = u.user_id
        ORDER BY h.occurred_at DESC
      `),
      pool.request().query(`
        SELECT a.*, p.program_name, p.program_code, p.organization_id, p.starts_at AS program_starts_at, p.min_hours,
               u.full_name AS volunteer_name, u.email AS volunteer_email, u.phone AS volunteer_phone
        FROM dbo.applications a
        JOIN dbo.programs p ON a.program_id = p.program_id
        JOIN dbo.users u ON a.volunteer_id = u.user_id
        ORDER BY a.application_id DESC
      `),
      pool.request().query(`
        SELECT ar.*, u.full_name AS reviewer_name
        FROM dbo.application_reviews ar
        JOIN dbo.users u ON ar.reviewer_id = u.user_id
        ORDER BY ar.reviewed_at DESC
      `),
      pool.request().query(`SELECT * FROM dbo.application_attachments ORDER BY created_at DESC`),
      pool.request().query(`
        SELECT ar.*, ps.shift_name, ps.starts_at AS shift_starts_at, ps.ends_at AS shift_ends_at,
               u.full_name AS recorder_name
        FROM dbo.attendance_records ar
        JOIN dbo.program_shifts ps ON ar.shift_id = ps.shift_id
        JOIN dbo.users u ON ar.recorded_by = u.user_id
      `),
      pool.request().query(`
        SELECT adj.*, ar.application_id, ar.shift_id, ar.program_id,
               ps.shift_name, p.program_name, u_req.full_name AS requested_by_name, u_dec.full_name AS decided_by_name,
               u_vol.full_name AS volunteer_name
        FROM dbo.attendance_adjustments adj
        JOIN dbo.attendance_records ar ON adj.attendance_id = ar.attendance_id
        JOIN dbo.program_shifts ps ON ar.shift_id = ps.shift_id
        JOIN dbo.programs p ON ar.program_id = p.program_id
        JOIN dbo.applications a ON ar.application_id = a.application_id
        JOIN dbo.users u_vol ON a.volunteer_id = u_vol.user_id
        JOIN dbo.users u_req ON adj.requested_by = u_req.user_id
        LEFT JOIN dbo.users u_dec ON adj.decided_by = u_dec.user_id
        ORDER BY adj.created_at DESC
      `),
      pool.request().query(`
        SELECT hc.*, ar.application_id, ar.shift_id, ar.program_id, ar.check_in, ar.check_out,
               ps.shift_name, p.program_name, p.organization_id,
               u_vol.full_name AS volunteer_name, u_prop.full_name AS proposed_by_name, u_dec.full_name AS decided_by_name
        FROM dbo.hour_confirmations hc
        JOIN dbo.attendance_records ar ON hc.attendance_id = ar.attendance_id
        JOIN dbo.program_shifts ps ON ar.shift_id = ps.shift_id
        JOIN dbo.programs p ON ar.program_id = p.program_id
        JOIN dbo.applications a ON ar.application_id = a.application_id
        JOIN dbo.users u_vol ON a.volunteer_id = u_vol.user_id
        JOIN dbo.users u_prop ON hc.proposed_by = u_prop.user_id
        LEFT JOIN dbo.users u_dec ON hc.decided_by = u_dec.user_id
        ORDER BY hc.created_at DESC
      `),
      pool.request().query(`
        SELECT pr.*, u.full_name AS confirmed_by_name
        FROM dbo.participation_records pr
        JOIN dbo.users u ON pr.confirmed_by = u.user_id
      `),
      pool.request().query(`
        SELECT pf.*, p.program_name, p.organization_id, u.full_name AS volunteer_name
        FROM dbo.program_feedback pf
        JOIN dbo.programs p ON pf.program_id = p.program_id
        JOIN dbo.users u ON pf.volunteer_id = u.user_id
        ORDER BY pf.created_at DESC
      `),
      pool.request().query(`SELECT TOP 100 * FROM dbo.notifications ORDER BY created_at DESC`),
      pool.request().query(`
        SELECT TOP 100 al.*, u.full_name AS actor_name, u.email AS actor_email
        FROM dbo.audit_logs al
        LEFT JOIN dbo.users u ON al.actor_id = u.user_id
        ORDER BY al.event_time DESC
      `)
    ]);

    const volSkillsRes = await pool.request().query(`
      SELECT vs.*, s.skill_name, s.skill_code
      FROM dbo.volunteer_skills vs
      JOIN dbo.skills s ON vs.skill_id = s.skill_id
    `);

    const categories = catRes.recordset.map((c) => ({
      id: c.category_id,
      code: c.category_code,
      name: c.category_name,
      description: c.description,
      isActive: c.is_active
    }));

    const skills = skillRes.recordset.map((s) => ({
      id: s.skill_id,
      code: s.skill_code,
      name: s.skill_name,
      description: s.description,
      isActive: s.is_active
    }));

    const citySet = new Set(['Hà Nội', 'TP. Hồ Chí Minh', 'Đà Nẵng', 'Bà Rịa - Vũng Tàu', 'Cần Thơ', 'Thừa Thiên Huế']);
    progRes.recordset.forEach((p) => { if (p.city) citySet.add(p.city); });
    const locations = Array.from(citySet).map((name, idx) => ({ id: idx + 1, name }));

    const organizations = orgRes.recordset.map((o) => ({
      id: o.organization_id,
      code: o.organization_code,
      licenseNumber: o.organization_code,
      name: o.organization_name,
      description: o.description,
      email: o.contact_email,
      phone: o.contact_phone,
      address: 'Việt Nam',
      type: 'Đơn vị Tổ chức',
      logo: 'https://images.unsplash.com/photo-1559027615-cd4628902d4a?w=150&auto=format&fit=crop&q=80',
      status: o.status, // PENDING | ACTIVE | SUSPENDED
      createdAt: o.created_at,
      members: memRes.recordset.filter((m) => m.organization_id === o.organization_id)
    }));

    const volunteers = userRes.recordset
      .filter((u) => u.date_of_birth !== undefined && (u.role_code === 'VOLUNTEER' || u.role_code === 'COORDINATOR'))
      .map((u) => {
        const mySkills = volSkillsRes.recordset.filter((vs) => vs.user_id === u.user_id);
        const myApps = appRes.recordset.filter((a) => a.volunteer_id === u.user_id);
        const myAppIds = new Set(myApps.map((a) => a.application_id));
        const confirmedMinutes = hourRes.recordset
          .filter((h) => myAppIds.has(h.application_id) && h.status === 'CONFIRMED')
          .reduce((sum, h) => sum + (h.confirmed_minutes || 0), 0);
        const completedCount = partRes.recordset.filter((p) => myAppIds.has(p.application_id) && p.result === 'COMPLETED').length;

        return {
          id: u.user_id,
          userId: u.user_id,
          username: u.username,
          fullName: u.full_name,
          email: u.email,
          phone: u.phone,
          status: u.status,
          roleCode: u.role_code,
          dob: u.date_of_birth ? new Date(u.date_of_birth).toISOString().split('T')[0] : null,
          city: u.city || '',
          district: u.district || '',
          address: [u.district, u.city].filter(Boolean).join(', '),
          bio: u.bio || '',
          availability: u.availability || '',
          preferredCategoryId: u.preferred_category_id,
          skills: mySkills.map((s) => s.skill_name),
          skillDetails: mySkills,
          totalHours: Number((confirmedMinutes / 60).toFixed(2)),
          completedActivitiesCount: completedCount,
          registeredAt: u.created_at
        };
      });

    const activities = progRes.recordset.map((p) => {
      const progApps = appRes.recordset.filter((a) => a.program_id === p.program_id);
      const progShifts = shiftRes.recordset.filter((s) => s.program_id === p.program_id);
      const progReqs = reqRes.recordset.filter((r) => r.program_id === p.program_id);
      const progHist = histRes.recordset.filter((h) => h.program_id === p.program_id);
      const totalShiftHours = progShifts.reduce(
        (sum, s) => sum + Math.max(0, (new Date(s.ends_at) - new Date(s.starts_at)) / 3600000),
        0
      );

      return {
        id: p.program_id,
        code: p.program_code,
        title: p.program_name,
        description: p.description,
        organizationId: p.organization_id,
        organizationName: p.organization_name,
        orgStatus: p.org_status,
        categoryId: p.category_id,
        categoryName: p.category_name,
        locationName: p.city,
        specificAddress: p.location,
        startDate: p.starts_at,
        endDate: p.ends_at,
        registrationDeadline: p.registration_deadline,
        volunteersNeeded: p.capacity,
        volunteersRegistered: progApps.filter((a) => a.status !== 'WITHDRAWN').length,
        volunteersApproved: progApps.filter((a) => a.status === 'APPROVED').length,
        minHours: Number(p.min_hours),
        hoursEarned: Number(totalShiftHours.toFixed(2)) || Number(p.min_hours),
        status: p.status, // DRAFT | OPEN | CLOSED | ONGOING | COMPLETED | CANCELLED
        shifts: progShifts,
        requirementsList: progReqs,
        requirements: progReqs.map((r) => `${r.skill_name} (Mức ${r.minimum_level}+${r.is_required ? ', Bắt buộc' : ', Ưu tiên'})`).join('; '),
        statusHistory: progHist,
        createdBy: p.created_by,
        creatorName: p.creator_name,
        createdAt: p.created_at
      };
    });

    const registrations = appRes.recordset.map((a) => {
      const myAtts = attRes.recordset.filter((att) => att.application_id === a.application_id).map((att) => {
        const hc = hourRes.recordset.find((h) => h.attendance_id === att.attendance_id) || null;
        const adjs = adjRes.recordset.filter((adj) => adj.attendance_id === att.attendance_id);
        return { ...att, hourConfirmation: hc, adjustments: adjs };
      });
      const myReviews = appRevRes.recordset.filter((rv) => rv.application_id === a.application_id);
      const myAttachments = appAttRes.recordset.filter((at) => at.application_id === a.application_id);
      const myPart = partRes.recordset.find((pr) => pr.application_id === a.application_id) || null;
      const confirmedMins = myAtts.reduce(
        (sum, att) => sum + (att.hourConfirmation?.status === 'CONFIRMED' ? att.hourConfirmation.confirmed_minutes || 0 : 0),
        0
      );
      const mySkills = volSkillsRes.recordset.filter((vs) => vs.user_id === a.volunteer_id).map((s) => s.skill_name);

      return {
        id: a.application_id,
        code: a.application_code,
        activityId: a.program_id,
        activityTitle: a.program_name,
        organizationId: a.organization_id,
        volunteerId: a.volunteer_id,
        volunteerName: a.volunteer_name,
        volunteerEmail: a.volunteer_email,
        volunteerPhone: a.volunteer_phone,
        volunteerSkills: mySkills,
        motivation: a.motivation,
        message: a.motivation,
        status: a.status, // PENDING | NEEDS_INFO | APPROVED | REJECTED | WITHDRAWN
        registeredDate: a.created_at,
        withdrawnAt: a.withdrawn_at,
        reviews: myReviews,
        orgRejectReason: myReviews[0]?.reason || null,
        attachments: myAttachments,
        attendanceRecords: myAtts,
        hoursConfirmed: Number((confirmedMins / 60).toFixed(2)),
        participation: myPart,
        certificateCode: myPart?.confirmation_code || null,
        ratedByVolunteer: fbRes.recordset.some((f) => f.program_id === a.program_id && f.volunteer_id === a.volunteer_id)
      };
    });

    res.json({
      success: true,
      data: {
        categories,
        locations,
        skills,
        roles: roleRes.recordset,
        users: userRes.recordset,
        organizations,
        organizationMembers: memRes.recordset,
        volunteers,
        activities,
        registrations,
        hourConfirmations: hourRes.recordset,
        attendanceAdjustments: adjRes.recordset,
        reviews: fbRes.recordset.map((f) => ({
          id: f.feedback_id,
          activityId: f.program_id,
          activityTitle: f.program_name,
          organizationId: f.organization_id,
          volunteerId: f.volunteer_id,
          volunteerName: f.volunteer_name,
          rating: f.rating,
          comment: f.comment,
          createdAt: f.created_at
        })),
        notifications: notifRes.recordset.map((n) => ({
          id: n.notification_id,
          userId: n.user_id,
          programId: n.program_id,
          applicationId: n.application_id,
          type: n.notification_type,
          title: n.title,
          message: n.message,
          read: Boolean(n.is_read),
          createdAt: n.created_at,
          readAt: n.read_at
        })),
        auditLogs: auditRes.recordset
      }
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/system/reset', requireRole('admin'), async (req, res) => {
  try {
    await seedDatabase(true);
    res.json({ success: true, message: 'Đã khôi phục toàn bộ CSDL SQL Server về trạng thái mẫu chuẩn.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 2. AUTHENTICATION
// ==========================================
app.post('/api/auth/login', async (req, res) => {
  const { email, password, role } = req.body;
  const pool = await getPool();

  const rl = checkRateLimit(email);
  if (rl.limited) {
    return res.status(429).json({ success: false, rateLimited: true, error: 'rate_limited' });
  }

  try {
    const uRes = await pool.request()
      .input('email', sql.VarChar(254), (email || '').trim().toLowerCase())
      .query(`
        SELECT u.*, r.role_code
        FROM dbo.users u
        JOIN dbo.user_roles ur ON u.user_id = ur.user_id
        JOIN dbo.roles r ON ur.role_id = r.role_id
        WHERE LOWER(u.email) = @email
      `);
    const userRow = uRes.recordset[0];

    if (!userRow || !(await bcrypt.compare(password || '', userRow.password_hash))) {
      await recordFailedAttempt(pool, email);
      return res.status(401).json({ success: false, error: 'invalid_credentials' });
    }

    const mappedRole = roleToClient(userRow.role_code);

    // Nếu người dùng chọn tab "volunteer" nhưng tài khoản đã nâng lên "coordinator", vẫn cho đăng nhập vào đúng vai trò coordinator!
    if (role === 'organization' && mappedRole !== 'organization') {
      await recordFailedAttempt(pool, email);
      return res.status(401).json({ success: false, error: 'invalid_credentials' });
    }
    if (role === 'volunteer' && mappedRole !== 'volunteer' && mappedRole !== 'coordinator') {
      await recordFailedAttempt(pool, email);
      return res.status(401).json({ success: false, error: 'invalid_credentials' });
    }
    if (mappedRole === 'admin') {
      return res.status(401).json({ success: false, error: 'invalid_credentials' });
    }

    if (userRow.status === 'LOCKED' || userRow.status === 'DISABLED') {
      return res.status(403).json({ success: false, error: 'account_locked' });
    }

    const sessionUser = await buildUserSession(pool, userRow.user_id);

    // Kiểm tra trạng thái tổ chức nếu là ORGANIZER
    if (mappedRole === 'organization') {
      const activeOrg = sessionUser.memberOrganizations?.find((m) => m.is_active);
      if (!activeOrg) {
        return res.status(403).json({ success: false, error: 'account_pending' });
      }
      if (activeOrg.org_status === 'PENDING') {
        return res.status(403).json({ success: false, error: 'account_pending' });
      }
      if (activeOrg.org_status === 'SUSPENDED') {
        return res.status(403).json({ success: false, error: 'account_locked' });
      }
    }

    clearAttempts(email);
    await writeAuditLog(pool, {
      actorId: userRow.user_id,
      action: 'LOGIN',
      resourceType: 'USER',
      resourceId: userRow.user_id,
      result: 'SUCCESS',
      ipAddress: req.ip
    });

    const token = signToken({ id: sessionUser.id, userId: userRow.user_id, role: mappedRole, email: userRow.email });
    return res.json({ success: true, user: sessionUser, role: mappedRole, token });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/auth/admin-login', async (req, res) => {
  const { email, password } = req.body;
  const pool = await getPool();

  const rl = checkRateLimit(email);
  if (rl.limited) {
    return res.status(429).json({ success: false, rateLimited: true, error: 'rate_limited' });
  }

  try {
    const uRes = await pool.request()
      .input('email', sql.VarChar(254), (email || '').trim().toLowerCase())
      .query(`
        SELECT u.*, r.role_code
        FROM dbo.users u
        JOIN dbo.user_roles ur ON u.user_id = ur.user_id
        JOIN dbo.roles r ON ur.role_id = r.role_id
        WHERE LOWER(u.email) = @email AND r.role_code = 'ADMIN'
      `);
    const adminRow = uRes.recordset[0];
    const isRecoveryCode = password === ADMIN_RECOVERY_CODE;
    const isPasswordValid = adminRow && (await bcrypt.compare(password || '', adminRow.password_hash));

    if (!adminRow || (!isPasswordValid && !isRecoveryCode)) {
      await recordFailedAttempt(pool, email);
      return res.status(401).json({ success: false, error: 'invalid_credentials' });
    }

    clearAttempts(email);
    const sessionUser = await buildUserSession(pool, adminRow.user_id);
    await writeAuditLog(pool, {
      actorId: adminRow.user_id,
      action: isRecoveryCode ? 'ADMIN_LOGIN_RECOVERY' : 'ADMIN_LOGIN',
      resourceType: 'USER',
      resourceId: adminRow.user_id,
      result: 'SUCCESS',
      ipAddress: req.ip
    });
    const token = signToken({ id: adminRow.user_id, userId: adminRow.user_id, role: 'admin', email: adminRow.email });
    return res.json({ success: true, user: sessionUser, role: 'admin', token });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const { email } = req.body;
  const pool = await getPool();
  const r = await pool.request()
    .input('email', sql.VarChar(254), (email || '').trim().toLowerCase())
    .query(`SELECT user_id FROM dbo.users WHERE LOWER(email) = @email`);
  if (!r.recordset[0]) {
    return res.status(404).json({ success: false, error: 'email_not_found' });
  }
  return res.json({ success: true, message: 'otp_sent' });
});

app.post('/api/auth/verify-otp', async (req, res) => {
  const { email, otp } = req.body;
  if (otp !== '123456') {
    return res.status(400).json({ success: false, error: 'invalid_otp' });
  }
  const pool = await getPool();
  const r = await pool.request()
    .input('email', sql.VarChar(254), (email || '').trim().toLowerCase())
    .query(`
      SELECT u.user_id, r.role_code
      FROM dbo.users u
      JOIN dbo.user_roles ur ON u.user_id = ur.user_id
      JOIN dbo.roles r ON ur.role_id = r.role_id
      WHERE LOWER(u.email) = @email
    `);
  if (!r.recordset[0]) {
    return res.status(404).json({ success: false, error: 'email_not_found' });
  }
  clearAttempts(email);
  const sessionUser = await buildUserSession(pool, r.recordset[0].user_id);
  const token = signToken({ id: sessionUser.id, userId: sessionUser.userId, role: sessionUser.role, email: sessionUser.email });
  return res.json({ success: true, user: sessionUser, role: sessionUser.role, token });
});

app.post('/api/auth/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ success: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự!' });
  }
  const pool = await getPool();
  const uRes = await pool.request().input('uid', sql.Int, req.auth.userId).query(`SELECT password_hash FROM dbo.users WHERE user_id = @uid`);
  if (!uRes.recordset[0] || !(await bcrypt.compare(currentPassword || '', uRes.recordset[0].password_hash))) {
    return res.status(400).json({ success: false, error: 'Mật khẩu hiện tại không đúng!' });
  }
  const newHash = await bcrypt.hash(String(newPassword), 10);
  await pool.request().input('uid', sql.Int, req.auth.userId).input('hash', sql.VarChar(255), newHash)
    .query(`UPDATE dbo.users SET password_hash = @hash, updated_at = SYSUTCDATETIME() WHERE user_id = @uid`);
  await writeAuditLog(pool, { actorId: req.auth.userId, action: 'CHANGE_PASSWORD', resourceType: 'USER', resourceId: req.auth.userId, result: 'SUCCESS' });
  return res.json({ success: true, message: 'Đổi mật khẩu thành công!' });
});

app.post('/api/auth/register-volunteer', async (req, res) => {
  const pool = await getPool();
  const { email } = req.body;
  const exists = await pool.request().input('email', sql.VarChar(254), (email || '').trim().toLowerCase())
    .query(`SELECT 1 FROM dbo.users WHERE LOWER(email) = @email`);
  if (exists.recordset.length > 0) {
    return res.status(400).json({ success: false, error: 'Email này đã được sử dụng trên hệ thống!' });
  }
  res.json({ success: true, message: 'validation_ok' });
});

app.post('/api/auth/register-organization', async (req, res) => {
  const pool = await getPool();
  const { email } = req.body;
  const exists = await pool.request().input('email', sql.VarChar(254), (email || '').trim().toLowerCase())
    .query(`SELECT 1 FROM dbo.users WHERE LOWER(email) = @email`);
  if (exists.recordset.length > 0) {
    return res.status(400).json({ success: false, error: 'Email tổ chức này đã được sử dụng!' });
  }
  res.json({ success: true, message: 'validation_ok' });
});

app.post('/api/auth/verify-register-otp', async (req, res) => {
  const { otp, pendingData, role } = req.body;
  if (otp !== '111111') {
    return res.status(400).json({ success: false, error: 'invalid_otp' });
  }
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const emailClean = (pendingData.email || '').trim().toLowerCase();
    const username = emailClean.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '') + '_' + Math.floor(100 + Math.random() * 900);
    const hash = await bcrypt.hash(pendingData.password || '123456', 10);

    if (role === 'volunteer') {
      const roleRes = await new sql.Request(tx).query(`SELECT role_id FROM dbo.roles WHERE role_code = 'VOLUNTEER'`);
      const uRes = await new sql.Request(tx)
        .input('username', sql.VarChar(100), username)
        .input('hash', sql.VarChar(255), hash)
        .input('name', sql.NVarChar(100), pendingData.fullName)
        .input('email', sql.VarChar(254), emailClean)
        .input('phone', sql.VarChar(20), pendingData.phone || null)
        .query(`INSERT INTO dbo.users (username, password_hash, full_name, email, phone, status) OUTPUT INSERTED.user_id VALUES (@username, @hash, @name, @email, @phone, 'ACTIVE')`);
      const userId = uRes.recordset[0].user_id;

      await new sql.Request(tx).input('uid', sql.Int, userId).input('rid', sql.Int, roleRes.recordset[0].role_id)
        .query(`INSERT INTO dbo.user_roles (user_id, role_id) VALUES (@uid, @rid)`);

      await new sql.Request(tx)
        .input('uid', sql.Int, userId)
        .input('dob', sql.Date, pendingData.dob || '2004-01-01')
        .input('city', sql.NVarChar(100), pendingData.address || 'TP. Hồ Chí Minh')
        .input('bio', sql.NVarChar(1000), pendingData.bio || 'Tình nguyện viên mới.')
        .query(`INSERT INTO dbo.volunteer_profiles (user_id, date_of_birth, city, bio) VALUES (@uid, @dob, @city, @bio)`);

      await writeAuditLog(tx, { actorId: userId, action: 'REGISTER_VOLUNTEER', resourceType: 'USER', resourceId: userId, result: 'SUCCESS' });
      await tx.commit();
      const volunteer = await buildUserSession(pool, userId);
      return res.status(201).json({ success: true, volunteer, role: 'volunteer' });
    }

    if (role === 'organization') {
      const roleRes = await new sql.Request(tx).query(`SELECT role_id FROM dbo.roles WHERE role_code = 'ORGANIZER'`);
      const uRes = await new sql.Request(tx)
        .input('username', sql.VarChar(100), username)
        .input('hash', sql.VarChar(255), hash)
        .input('name', sql.NVarChar(100), pendingData.representative || pendingData.name)
        .input('email', sql.VarChar(254), emailClean)
        .input('phone', sql.VarChar(20), pendingData.phone || null)
        .query(`INSERT INTO dbo.users (username, password_hash, full_name, email, phone, status) OUTPUT INSERTED.user_id VALUES (@username, @hash, @name, @email, @phone, 'ACTIVE')`);
      const userId = uRes.recordset[0].user_id;

      await new sql.Request(tx).input('uid', sql.Int, userId).input('rid', sql.Int, roleRes.recordset[0].role_id)
        .query(`INSERT INTO dbo.user_roles (user_id, role_id) VALUES (@uid, @rid)`);

      const orgCode = (pendingData.licenseNumber || `ORG-${Date.now()}`).slice(0, 50);
      const oRes = await new sql.Request(tx)
        .input('code', sql.VarChar(50), orgCode)
        .input('name', sql.NVarChar(255), pendingData.name)
        .input('desc', sql.NVarChar(sql.MAX), pendingData.description || '')
        .input('email', sql.VarChar(254), emailClean)
        .input('phone', sql.VarChar(20), pendingData.phone || null)
        .query(`INSERT INTO dbo.organizations (organization_code, organization_name, description, contact_email, contact_phone, status) OUTPUT INSERTED.organization_id VALUES (@code, @name, @desc, @email, @phone, 'PENDING')`);
      const orgId = oRes.recordset[0].organization_id;

      await new sql.Request(tx)
        .input('oid', sql.Int, orgId).input('uid', sql.Int, userId).input('assigned_by', sql.Int, userId)
        .query(`INSERT INTO dbo.organization_members (organization_id, user_id, position_name, assigned_by, is_active, request_status) VALUES (@oid, @uid, N'Người phụ trách tổ chức', @assigned_by, 1, 'ACTIVE')`);

      const adminRes = await new sql.Request(tx).query(`SELECT TOP 1 u.user_id FROM dbo.user_roles ur JOIN dbo.roles r ON ur.role_id = r.role_id JOIN dbo.users u ON ur.user_id = u.user_id WHERE r.role_code = 'ADMIN'`);
      if (adminRes.recordset[0]) {
        await createNotificationSql(tx, {
          userId: adminRes.recordset[0].user_id,
          notificationType: 'SYSTEM',
          title: 'Tổ chức mới chờ phê duyệt',
          message: `Tổ chức "${pendingData.name}" vừa xác minh OTP và đang chờ Admin kích hoạt.`
        });
      }
      await writeAuditLog(tx, { actorId: userId, action: 'REGISTER_ORGANIZATION', resourceType: 'ORGANIZATION', resourceId: orgId, result: 'SUCCESS' });
      await tx.commit();
      return res.status(201).json({ success: true, organization: { id: orgId, name: pendingData.name, email: emailClean, status: 'PENDING' }, role: 'organization', pendingApproval: true });
    }

    await tx.rollback();
    return res.status(400).json({ success: false, error: 'Vai trò đăng ký không hợp lệ' });
  } catch (err) {
    await tx.rollback();
    return res.status(400).json({ success: false, error: err.message });
  }
});

// ==========================================
// 3. ORGANIZATION MEMBERS & COORDINATOR INVITE/REQUEST FLOW
// ==========================================
// Tổ chức mời tài khoản TNV làm Điều phối viên
app.post('/api/organization-members/invite', requireRole('organization', 'admin'), async (req, res) => {
  const { email, organizationId, positionName = 'Điều phối viên', note } = req.body;
  const pool = await getPool();
  const orgId = req.auth.role === 'organization' ? req.auth.id : Number(organizationId);

  try {
    const uRes = await pool.request()
      .input('email', sql.VarChar(254), (email || '').trim().toLowerCase())
      .query(`
        SELECT u.user_id, u.full_name, r.role_code
        FROM dbo.users u
        JOIN dbo.user_roles ur ON u.user_id = ur.user_id
        JOIN dbo.roles r ON ur.role_id = r.role_id
        WHERE LOWER(u.email) = @email
      `);
    const targetUser = uRes.recordset[0];
    if (!targetUser) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy tài khoản với email này!' });
    }
    if (targetUser.role_code !== 'VOLUNTEER' && targetUser.role_code !== 'COORDINATOR') {
      return res.status(400).json({ success: false, error: 'Chỉ có thể mời tài khoản Tình nguyện viên hoặc Điều phối viên!' });
    }

    const exists = await pool.request()
      .input('oid', sql.Int, orgId).input('uid', sql.Int, targetUser.user_id)
      .query(`SELECT member_id, is_active, request_status FROM dbo.organization_members WHERE organization_id = @oid AND user_id = @uid`);
    if (exists.recordset[0]?.is_active) {
      return res.status(400).json({ success: false, error: 'Người này đã là nhân sự đang hoạt động của tổ chức!' });
    }

    if (exists.recordset[0]) {
      await pool.request()
        .input('mid', sql.Int, exists.recordset[0].member_id)
        .input('pos', sql.NVarChar(100), positionName)
        .input('note', sql.NVarChar(500), note || 'Lời mời tham gia đội ngũ Điều phối viên')
        .input('by', sql.Int, req.auth.userId)
        .query(`UPDATE dbo.organization_members SET position_name = @pos, request_status = 'INVITED', request_note = @note, assigned_by = @by, is_active = 0, ended_at = NULL WHERE member_id = @mid`);
    } else {
      await pool.request()
        .input('oid', sql.Int, orgId).input('uid', sql.Int, targetUser.user_id)
        .input('pos', sql.NVarChar(100), positionName).input('by', sql.Int, req.auth.userId)
        .input('note', sql.NVarChar(500), note || 'Lời mời tham gia đội ngũ Điều phối viên')
        .query(`INSERT INTO dbo.organization_members (organization_id, user_id, position_name, assigned_by, is_active, request_status, request_note) VALUES (@oid, @uid, @pos, @by, 0, 'INVITED', @note)`);
    }

    await createNotificationSql(pool, {
      userId: targetUser.user_id,
      notificationType: 'SYSTEM',
      title: 'Lời mời làm Điều phối viên',
      message: `Bạn nhận được lời mời làm "${positionName}". Vui lòng kiểm tra mục Nhân sự Điều phối viên để xác nhận.`
    });
    await writeAuditLog(pool, { actorId: req.auth.userId, action: 'INVITE_COORDINATOR', resourceType: 'ORGANIZATION_MEMBER', resourceId: targetUser.user_id, result: 'SUCCESS' });
    res.json({ success: true, message: `Đã gửi lời mời điều phối viên tới ${targetUser.full_name}` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// TNV gửi đơn xin làm Điều phối viên cho 1 tổ chức
app.post('/api/organization-members/request', requireRole('volunteer', 'coordinator'), async (req, res) => {
  const { organizationId, positionName = 'Điều phối viên', note } = req.body;
  const pool = await getPool();
  try {
    const exists = await pool.request()
      .input('oid', sql.Int, Number(organizationId)).input('uid', sql.Int, req.auth.userId)
      .query(`SELECT member_id, is_active FROM dbo.organization_members WHERE organization_id = @oid AND user_id = @uid`);
    if (exists.recordset[0]?.is_active) {
      return res.status(400).json({ success: false, error: 'Bạn đã là nhân sự của tổ chức này rồi!' });
    }
    if (exists.recordset[0]) {
      await pool.request()
        .input('mid', sql.Int, exists.recordset[0].member_id)
        .input('pos', sql.NVarChar(100), positionName)
        .input('note', sql.NVarChar(500), note || 'Xin gia nhập đội ngũ Điều phối viên')
        .query(`UPDATE dbo.organization_members SET position_name = @pos, request_status = 'REQUESTED', request_note = @note, is_active = 0, ended_at = NULL WHERE member_id = @mid`);
    } else {
      await pool.request()
        .input('oid', sql.Int, Number(organizationId)).input('uid', sql.Int, req.auth.userId)
        .input('pos', sql.NVarChar(100), positionName).input('by', sql.Int, req.auth.userId)
        .input('note', sql.NVarChar(500), note || 'Xin gia nhập đội ngũ Điều phối viên')
        .query(`INSERT INTO dbo.organization_members (organization_id, user_id, position_name, assigned_by, is_active, request_status, request_note) VALUES (@oid, @uid, @pos, @by, 0, 'REQUESTED', @note)`);
    }
    res.json({ success: true, message: 'Đã gửi đơn đăng ký làm Điều phối viên tới tổ chức!' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Chấp nhận hoặc từ chối lời mời / đơn xin làm Điều phối viên
app.post('/api/organization-members/:id/respond', requireAuth, async (req, res) => {
  const { accept } = req.body; // true | false
  const memberId = Number(req.params.id);
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const mRes = await new sql.Request(tx).input('mid', sql.Int, memberId)
      .query(`SELECT * FROM dbo.organization_members WHERE member_id = @mid`);
    const mem = mRes.recordset[0];
    if (!mem) {
      await tx.rollback();
      return res.status(404).json({ success: false, error: 'Không tìm thấy yêu cầu nhân sự' });
    }

    // Kiểm tra quyền: INVITED -> chỉ chính user đó; REQUESTED -> chỉ ORGANIZER của tổ chức đó hoặc ADMIN
    if (mem.request_status === 'INVITED' && mem.user_id !== req.auth.userId) {
      await tx.rollback();
      return res.status(403).json({ success: false, error: 'Bạn không thể xác nhận lời mời của người khác!' });
    }
    if (mem.request_status === 'REQUESTED' && req.auth.role === 'organization' && mem.organization_id !== req.auth.id) {
      await tx.rollback();
      return res.status(403).json({ success: false, error: 'Bạn không thuộc tổ chức này!' });
    }

    if (accept) {
      await new sql.Request(tx).input('mid', sql.Int, memberId)
        .query(`UPDATE dbo.organization_members SET is_active = 1, request_status = 'ACTIVE', joined_at = SYSUTCDATETIME(), ended_at = NULL WHERE member_id = @mid`);

      // Nâng user_roles từ VOLUNTEER -> COORDINATOR (theo Chương III: 1 user 1 role)
      const coordRole = await new sql.Request(tx).query(`SELECT role_id FROM dbo.roles WHERE role_code = 'COORDINATOR'`);
      await new sql.Request(tx).input('uid', sql.Int, mem.user_id).input('rid', sql.Int, coordRole.recordset[0].role_id)
        .query(`UPDATE dbo.user_roles SET role_id = @rid, assigned_at = SYSUTCDATETIME() WHERE user_id = @uid`);

      await createNotificationSql(tx, {
        userId: mem.user_id,
        notificationType: 'SYSTEM',
        title: 'Đã kích hoạt quyền Điều phối viên',
        message: 'Bạn đã chính thức trở thành Điều phối viên của tổ chức và có thể điểm danh theo ca!'
      });
    } else {
      await new sql.Request(tx).input('mid', sql.Int, memberId)
        .query(`UPDATE dbo.organization_members SET is_active = 0, request_status = 'REJECTED' WHERE member_id = @mid`);
    }

    await writeAuditLog(tx, {
      actorId: req.auth.userId,
      action: accept ? 'APPROVE_COORDINATOR' : 'REJECT_COORDINATOR',
      resourceType: 'ORGANIZATION_MEMBER',
      resourceId: memberId,
      result: 'SUCCESS'
    });
    await tx.commit();
    res.json({ success: true });
  } catch (err) {
    await tx.rollback();
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 4. PROGRAMS & SHIFTS (Quy trình 3)
// ==========================================
app.post('/api/activities', requireRole('organization'), async (req, res) => {
  const { title, description, categoryId, locationName, specificAddress, startDate, endDate, registrationDeadline, volunteersNeeded, minHours, shifts = [], skillRequirements = [], publishNow = true } = req.body;
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const startDt = new Date(startDate);
    const endDt = new Date(endDate);
    const deadlineDt = registrationDeadline ? new Date(registrationDeadline) : new Date(startDt.getTime() - 24 * 3600 * 1000);
    if (!(endDt > startDt) || !(deadlineDt < startDt)) {
      await tx.rollback();
      return res.status(400).json({ success: false, error: 'Thời gian kết thúc phải sau bắt đầu và hạn đăng ký phải trước ngày bắt đầu!' });
    }

    const status = publishNow ? 'OPEN' : 'DRAFT';
    const progCode = `PRG-${Date.now()}`;
    const pRes = await new sql.Request(tx)
      .input('code', sql.VarChar(50), progCode)
      .input('name', sql.NVarChar(255), title)
      .input('desc', sql.NVarChar(sql.MAX), description)
      .input('org_id', sql.Int, req.auth.id)
      .input('cat_id', sql.Int, Number(categoryId))
      .input('loc', sql.NVarChar(255), specificAddress || locationName || 'TP. Hồ Chí Minh')
      .input('city', sql.NVarChar(100), locationName || 'TP. Hồ Chí Minh')
      .input('starts_at', sql.DateTime2, startDt)
      .input('ends_at', sql.DateTime2, endDt)
      .input('deadline', sql.DateTime2, deadlineDt)
      .input('cap', sql.Int, Number(volunteersNeeded) || 20)
      .input('min_h', sql.Decimal(7, 2), Number(minHours) || 2.0)
      .input('status', sql.VarChar(20), status)
      .input('created_by', sql.Int, req.auth.userId)
      .query(`
        INSERT INTO dbo.programs (program_code, program_name, description, organization_id, category_id, location, city, starts_at, ends_at, registration_deadline, capacity, min_hours, status, created_by)
        OUTPUT INSERTED.program_id
        VALUES (@code, @name, @desc, @org_id, @cat_id, @loc, @city, @starts_at, @ends_at, @deadline, @cap, @min_h, @status, @created_by)
      `);
    const programId = pRes.recordset[0].program_id;

    // Nếu không truyền ca, tự tạo 1 ca mặc định trùng lịch chương trình (Mục 2.2.1: ít nhất 1 ca hợp lệ)
    const shiftsToCreate = Array.isArray(shifts) && shifts.length > 0
      ? shifts
      : [{ shiftName: 'Ca chính', startsAt: startDate, endsAt: endDate, locationNote: specificAddress || '' }];

    for (const s of shiftsToCreate) {
      await new sql.Request(tx)
        .input('prog_id', sql.Int, programId)
        .input('name', sql.NVarChar(100), s.shiftName || 'Ca hoạt động')
        .input('starts_at', sql.DateTime2, new Date(s.startsAt || startDate))
        .input('ends_at', sql.DateTime2, new Date(s.endsAt || endDate))
        .input('loc_note', sql.NVarChar(255), s.locationNote || null)
        .input('instr', sql.NVarChar(1000), s.instructions || null)
        .input('created_by', sql.Int, req.auth.userId)
        .query(`INSERT INTO dbo.program_shifts (program_id, shift_name, starts_at, ends_at, location_note, instructions, created_by) VALUES (@prog_id, @name, @starts_at, @ends_at, @loc_note, @instr, @created_by)`);
    }

    for (const r of skillRequirements) {
      await new sql.Request(tx)
        .input('prog_id', sql.Int, programId)
        .input('skill_id', sql.Int, Number(r.skillId))
        .input('min_lvl', sql.TinyInt, Number(r.minimumLevel) || 1)
        .input('is_req', sql.Bit, r.isRequired ? 1 : 0)
        .input('desc', sql.NVarChar(500), r.description || null)
        .query(`INSERT INTO dbo.program_requirements (program_id, skill_id, minimum_level, is_required, description) VALUES (@prog_id, @skill_id, @min_lvl, @is_req, @desc)`);
    }

    await new sql.Request(tx)
      .input('prog_id', sql.Int, programId)
      .input('new_status', sql.VarChar(20), status)
      .input('event_type', sql.VarChar(50), publishNow ? 'PUBLISH' : 'CREATE')
      .input('actor_id', sql.Int, req.auth.userId)
      .query(`INSERT INTO dbo.program_status_history (program_id, old_status, new_status, event_type, actor_id) VALUES (@prog_id, NULL, @new_status, @event_type, @actor_id)`);

    await writeAuditLog(tx, { actorId: req.auth.userId, action: 'CREATE_PROGRAM', resourceType: 'PROGRAM', resourceId: programId, result: 'SUCCESS' });
    await tx.commit();
    res.status(201).json({ success: true, programId });
  } catch (err) {
    await tx.rollback();
    res.status(400).json({ success: false, error: err.message });
  }
});

// Chuyển trạng thái chương trình: PUBLISH (DRAFT->OPEN), CLOSE (OPEN->CLOSED), START (OPEN/CLOSED->ONGOING), COMPLETE (ONGOING->COMPLETED), CANCEL
const transitionProgram = async (req, res, { toStatus, eventType, reason = null }) => {
  const progId = Number(req.params.id);
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const pRes = await new sql.Request(tx).input('pid', sql.Int, progId).query(`SELECT * FROM dbo.programs WHERE program_id = @pid`);
    const prog = pRes.recordset[0];
    if (!prog) {
      await tx.rollback();
      return res.status(404).json({ success: false, error: 'Không tìm thấy chương trình' });
    }
    if (req.auth.role === 'organization' && prog.organization_id !== req.auth.id) {
      await tx.rollback();
      return res.status(403).json({ success: false, error: 'Bạn không thuộc tổ chức sở hữu chương trình này!' });
    }

    if (toStatus === 'COMPLETED') {
      // Tổng kết participation_records cho mọi đơn APPROVED (Mục 2.2.6)
      const appsRes = await new sql.Request(tx).input('pid', sql.Int, progId)
        .query(`SELECT application_id, volunteer_id FROM dbo.applications WHERE program_id = @pid AND status = 'APPROVED'`);

      for (const appRow of appsRes.recordset) {
        const hrsRes = await new sql.Request(tx).input('aid', sql.Int, appRow.application_id).query(`
          SELECT ISNULL(SUM(hc.confirmed_minutes), 0) AS total_mins,
                 COUNT(CASE WHEN hc.confirmed_minutes > 0 THEN 1 END) AS shift_cnt
          FROM dbo.attendance_records ar
          JOIN dbo.hour_confirmations hc ON ar.attendance_id = hc.attendance_id
          WHERE ar.application_id = @aid AND hc.status = 'CONFIRMED'
        `);
        const totalHours = Number(((hrsRes.recordset[0].total_mins || 0) / 60).toFixed(2));
        const shiftCnt = hrsRes.recordset[0].shift_cnt || 0;
        const result = totalHours >= Number(prog.min_hours) ? 'COMPLETED' : 'NOT_COMPLETED';
        const code = generateCertificateCode(appRow.application_id, progId, appRow.volunteer_id);

        const existingPart = await new sql.Request(tx).input('aid', sql.Int, appRow.application_id)
          .query(`SELECT participation_id FROM dbo.participation_records WHERE application_id = @aid`);
        if (existingPart.recordset[0]) {
          await new sql.Request(tx)
            .input('aid', sql.Int, appRow.application_id).input('hrs', sql.Decimal(9, 2), totalHours)
            .input('cnt', sql.Int, shiftCnt).input('res', sql.VarChar(20), result).input('by', sql.Int, req.auth.userId)
            .query(`UPDATE dbo.participation_records SET hours_confirmed = @hrs, attended_shifts = @cnt, result = @res, confirmed_by = @by, confirmed_at = SYSUTCDATETIME() WHERE application_id = @aid`);
        } else {
          await new sql.Request(tx)
            .input('aid', sql.Int, appRow.application_id).input('code', sql.VarChar(50), code)
            .input('hrs', sql.Decimal(9, 2), totalHours).input('cnt', sql.Int, shiftCnt)
            .input('res', sql.VarChar(20), result).input('by', sql.Int, req.auth.userId)
            .query(`INSERT INTO dbo.participation_records (application_id, confirmation_code, hours_confirmed, attended_shifts, result, confirmed_by) VALUES (@aid, @code, @hrs, @cnt, @res, @by)`);
        }
      }
    }

    await new sql.Request(tx).input('pid', sql.Int, progId).input('st', sql.VarChar(20), toStatus)
      .query(`UPDATE dbo.programs SET status = @st, updated_at = SYSUTCDATETIME() WHERE program_id = @pid`);

    await new sql.Request(tx)
      .input('pid', sql.Int, progId).input('old_st', sql.VarChar(20), prog.status)
      .input('new_st', sql.VarChar(20), toStatus).input('ev', sql.VarChar(50), eventType)
      .input('reason', sql.NVarChar(500), reason).input('actor', sql.Int, req.auth.userId)
      .query(`INSERT INTO dbo.program_status_history (program_id, old_status, new_status, event_type, reason, actor_id) VALUES (@pid, @old_st, @new_st, @ev, @reason, @actor)`);

    await writeAuditLog(tx, { actorId: req.auth.userId, action: `PROGRAM_${eventType}`, resourceType: 'PROGRAM', resourceId: progId, result: 'SUCCESS', reason });
    await tx.commit();
    res.json({ success: true, status: toStatus });
  } catch (err) {
    await tx.rollback();
    res.status(500).json({ success: false, error: err.message });
  }
};

app.post('/api/activities/:id/publish', requireRole('organization'), (req, res) => transitionProgram(req, res, { toStatus: 'OPEN', eventType: 'PUBLISH' }));
app.post('/api/activities/:id/toggle-recruiting', requireRole('organization'), async (req, res) => {
  const pool = await getPool();
  const r = await pool.request().input('pid', sql.Int, Number(req.params.id)).query(`SELECT status FROM dbo.programs WHERE program_id = @pid`);
  const cur = r.recordset[0]?.status;
  if (cur === 'OPEN') return transitionProgram(req, res, { toStatus: 'CLOSED', eventType: 'CLOSE' });
  return transitionProgram(req, res, { toStatus: 'OPEN', eventType: 'PUBLISH' });
});
app.post('/api/activities/:id/start', requireRole('organization'), (req, res) => transitionProgram(req, res, { toStatus: 'ONGOING', eventType: 'START' }));
app.post('/api/activities/:id/complete', requireRole('organization', 'admin'), (req, res) => transitionProgram(req, res, { toStatus: 'COMPLETED', eventType: 'COMPLETE' }));
app.post('/api/activities/:id/cancel', requireRole('organization', 'admin'), (req, res) => transitionProgram(req, res, { toStatus: 'CANCELLED', eventType: 'CANCEL', reason: req.body?.reason || 'Hủy bởi tổ chức' }));

// ==========================================
// 5. APPLICATIONS & REVIEWS (Quy trình 4 & 5)
// ==========================================
app.post('/api/registrations', requireRole('volunteer', 'coordinator'), async (req, res) => {
  const { activityId, message } = req.body;
  const progId = Number(activityId);
  const volId = req.auth.userId;
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const pRes = await new sql.Request(tx).input('pid', sql.Int, progId).query(`SELECT * FROM dbo.programs WHERE program_id = @pid`);
    const prog = pRes.recordset[0];
    if (!prog || prog.status !== 'OPEN') {
      await tx.rollback();
      return res.status(400).json({ success: false, error: 'Chương trình hiện không ở trạng thái mở đăng ký!' });
    }
    if (new Date() > new Date(prog.registration_deadline)) {
      await tx.rollback();
      return res.status(400).json({ success: false, error: 'Đã quá hạn đăng ký của chương trình!' });
    }

    const exRes = await new sql.Request(tx).input('pid', sql.Int, progId).input('vid', sql.Int, volId)
      .query(`SELECT * FROM dbo.applications WHERE program_id = @pid AND volunteer_id = @vid`);
    const existing = exRes.recordset[0];

    let appId;
    if (existing) {
      if (existing.status === 'WITHDRAWN') {
        await new sql.Request(tx).input('aid', sql.Int, existing.application_id).input('mot', sql.NVarChar(1000), message || existing.motivation)
          .query(`UPDATE dbo.applications SET status = 'PENDING', motivation = @mot, withdrawn_at = NULL, updated_at = SYSUTCDATETIME() WHERE application_id = @aid`);
        appId = existing.application_id;
      } else {
        await tx.rollback();
        return res.status(400).json({ success: false, error: 'Bạn đã có đơn đăng ký cho chương trình này rồi!' });
      }
    } else {
      const code = `APP-${Date.now()}`;
      const ins = await new sql.Request(tx)
        .input('code', sql.VarChar(50), code).input('pid', sql.Int, progId)
        .input('vid', sql.Int, volId).input('mot', sql.NVarChar(1000), message || 'Mong muốn tham gia đóng góp cho cộng đồng.')
        .query(`INSERT INTO dbo.applications (application_code, program_id, volunteer_id, motivation, status) OUTPUT INSERTED.application_id VALUES (@code, @pid, @vid, @mot, 'PENDING')`);
      appId = ins.recordset[0].application_id;
    }

    await createNotificationSql(tx, {
      userId: prog.created_by,
      programId: progId,
      applicationId: appId,
      notificationType: 'APPLICATION',
      title: 'Có đơn đăng ký TNV mới',
      message: `Có đơn đăng ký mới cho "${prog.program_name}".`
    });
    await writeAuditLog(tx, { actorId: volId, action: 'APPLY', resourceType: 'APPLICATION', resourceId: appId, result: 'SUCCESS' });
    await tx.commit();
    res.status(201).json({ success: true, applicationId: appId });
  } catch (err) {
    await tx.rollback();
    res.status(400).json({ success: false, error: err.message });
  }
});

// TNV bổ sung thông tin khi NEEDS_INFO (TNV10)
app.post('/api/registrations/:id/supplement', requireRole('volunteer', 'coordinator'), async (req, res) => {
  const { motivation } = req.body;
  const appId = Number(req.params.id);
  const pool = await getPool();
  await pool.request()
    .input('aid', sql.Int, appId).input('vid', sql.Int, req.auth.userId).input('mot', sql.NVarChar(1000), motivation)
    .query(`UPDATE dbo.applications SET motivation = @mot, status = 'PENDING', updated_at = SYSUTCDATETIME() WHERE application_id = @aid AND volunteer_id = @vid AND status = 'NEEDS_INFO'`);
  res.json({ success: true });
});

// TNV rút đơn (WITHDRAWN) (TNV08)
app.post('/api/registrations/:id/cancel', requireRole('volunteer', 'coordinator', 'admin'), async (req, res) => {
  const appId = Number(req.params.id);
  const pool = await getPool();
  const r = await pool.request().input('aid', sql.Int, appId).query(`SELECT a.*, p.starts_at FROM dbo.applications a JOIN dbo.programs p ON a.program_id = p.program_id WHERE a.application_id = @aid`);
  const appRow = r.recordset[0];
  if (!appRow) return res.status(404).json({ success: false, error: 'Không tìm thấy đơn' });
  if (req.auth.role !== 'admin' && appRow.volunteer_id !== req.auth.userId) {
    return res.status(403).json({ success: false, error: 'Không có quyền rút đơn của người khác!' });
  }
  await pool.request().input('aid', sql.Int, appId)
    .query(`UPDATE dbo.applications SET status = 'WITHDRAWN', withdrawn_at = SYSUTCDATETIME(), updated_at = SYSUTCDATETIME() WHERE application_id = @aid`);
  await writeAuditLog(pool, { actorId: req.auth.userId, action: 'WITHDRAW_APPLICATION', resourceType: 'APPLICATION', resourceId: appId, result: 'SUCCESS' });
  res.json({ success: true });
});

// Tổ chức duyệt đơn (với khóa giao dịch UPDLOCK kiểm tra capacity - Mục 2.2.4)
app.post('/api/registrations/:id/approve', requireRole('organization'), async (req, res) => {
  const appId = Number(req.params.id);
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const aRes = await new sql.Request(tx).input('aid', sql.Int, appId).query(`
      SELECT a.*, p.organization_id, p.capacity, p.program_name
      FROM dbo.applications a
      JOIN dbo.programs p WITH (UPDLOCK, HOLDLOCK) ON a.program_id = p.program_id
      WHERE a.application_id = @aid
    `);
    const appRow = aRes.recordset[0];
    if (!appRow) { await tx.rollback(); return res.status(404).json({ success: false, error: 'Không tìm thấy đơn' }); }
    if (appRow.organization_id !== req.auth.id) { await tx.rollback(); return res.status(403).json({ success: false, error: 'Không thuộc tổ chức của bạn!' }); }
    if (appRow.volunteer_id === req.auth.userId) { await tx.rollback(); return res.status(400).json({ success: false, error: 'Không được tự duyệt đơn của mình!' }); }

    const cntRes = await new sql.Request(tx).input('pid', sql.Int, appRow.program_id)
      .query(`SELECT COUNT(*) AS approved_cnt FROM dbo.applications WHERE program_id = @pid AND status = 'APPROVED'`);
    if (cntRes.recordset[0].approved_cnt >= appRow.capacity) {
      await tx.rollback();
      return res.status(400).json({ success: false, error: 'Chương trình đã đủ chỉ tiêu tối đa!' });
    }

    await new sql.Request(tx).input('aid', sql.Int, appId)
      .query(`UPDATE dbo.applications SET status = 'APPROVED', updated_at = SYSUTCDATETIME() WHERE application_id = @aid`);
    await new sql.Request(tx).input('aid', sql.Int, appId).input('rev', sql.Int, req.auth.userId)
      .query(`INSERT INTO dbo.application_reviews (application_id, reviewer_id, decision, reason) VALUES (@aid, @rev, 'APPROVED', N'Đạt yêu cầu tham gia')`);

    await createNotificationSql(tx, {
      userId: appRow.volunteer_id, programId: appRow.program_id, applicationId: appId,
      notificationType: 'REVIEW', title: 'Đơn đăng ký đã được DUYỆT!',
      message: `Đơn tham gia "${appRow.program_name}" của bạn đã được chấp thuận.`
    });
    await writeAuditLog(tx, { actorId: req.auth.userId, action: 'REVIEW_APPROVE', resourceType: 'APPLICATION', resourceId: appId, result: 'SUCCESS' });
    await tx.commit();
    res.json({ success: true });
  } catch (err) {
    await tx.rollback();
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/registrations/:id/reject', requireRole('organization'), async (req, res) => {
  const { reason } = req.body;
  if (!reason || !reason.trim()) return res.status(400).json({ success: false, error: 'Bắt buộc nhập lý do từ chối!' });
  const appId = Number(req.params.id);
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const aRes = await new sql.Request(tx).input('aid', sql.Int, appId)
      .query(`SELECT a.*, p.organization_id, p.program_name FROM dbo.applications a JOIN dbo.programs p ON a.program_id = p.program_id WHERE a.application_id = @aid`);
    const appRow = aRes.recordset[0];
    if (!appRow || appRow.organization_id !== req.auth.id) { await tx.rollback(); return res.status(403).json({ success: false, error: 'Không có quyền!' }); }

    await new sql.Request(tx).input('aid', sql.Int, appId).query(`UPDATE dbo.applications SET status = 'REJECTED', updated_at = SYSUTCDATETIME() WHERE application_id = @aid`);
    await new sql.Request(tx).input('aid', sql.Int, appId).input('rev', sql.Int, req.auth.userId).input('rsn', sql.NVarChar(1000), reason)
      .query(`INSERT INTO dbo.application_reviews (application_id, reviewer_id, decision, reason) VALUES (@aid, @rev, 'REJECTED', @rsn)`);

    await createNotificationSql(tx, {
      userId: appRow.volunteer_id, programId: appRow.program_id, applicationId: appId,
      notificationType: 'REVIEW', title: 'Đơn đăng ký bị từ chối',
      message: `Đơn tham gia "${appRow.program_name}" chưa được chấp thuận. Lý do: ${reason}`
    });
    await writeAuditLog(tx, { actorId: req.auth.userId, action: 'REVIEW_REJECT', resourceType: 'APPLICATION', resourceId: appId, result: 'SUCCESS', reason });
    await tx.commit();
    res.json({ success: true });
  } catch (err) {
    await tx.rollback();
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/registrations/:id/request-info', requireRole('organization'), async (req, res) => {
  const { reason } = req.body;
  if (!reason || !reason.trim()) return res.status(400).json({ success: false, error: 'Vui lòng nhập nội dung cần bổ sung!' });
  const appId = Number(req.params.id);
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const aRes = await new sql.Request(tx).input('aid', sql.Int, appId)
      .query(`SELECT a.*, p.organization_id, p.program_name FROM dbo.applications a JOIN dbo.programs p ON a.program_id = p.program_id WHERE a.application_id = @aid`);
    const appRow = aRes.recordset[0];
    if (!appRow || appRow.organization_id !== req.auth.id) { await tx.rollback(); return res.status(403).json({ success: false, error: 'Không có quyền!' }); }

    await new sql.Request(tx).input('aid', sql.Int, appId).query(`UPDATE dbo.applications SET status = 'NEEDS_INFO', updated_at = SYSUTCDATETIME() WHERE application_id = @aid`);
    await new sql.Request(tx).input('aid', sql.Int, appId).input('rev', sql.Int, req.auth.userId).input('rsn', sql.NVarChar(1000), reason)
      .query(`INSERT INTO dbo.application_reviews (application_id, reviewer_id, decision, reason) VALUES (@aid, @rev, 'NEEDS_INFO', @rsn)`);

    await createNotificationSql(tx, {
      userId: appRow.volunteer_id, programId: appRow.program_id, applicationId: appId,
      notificationType: 'REVIEW', title: 'Yêu cầu bổ sung hồ sơ đăng ký',
      message: `Tổ chức yêu cầu bổ sung thông tin cho "${appRow.program_name}": ${reason}`
    });
    await tx.commit();
    res.json({ success: true });
  } catch (err) {
    await tx.rollback();
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 6. ĐIỂM DANH THEO CA & XÁC NHẬN GIỜ (DP03-DP08 & TC12-TC13)
// ==========================================
app.post('/api/attendance/mark', requireRole('coordinator', 'organization'), async (req, res) => {
  const { applicationId, shiftId, status, checkIn, checkOut } = req.body;
  const appId = Number(applicationId);
  const sId = Number(shiftId);
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const infoRes = await new sql.Request(tx).input('aid', sql.Int, appId).input('sid', sql.Int, sId).query(`
      SELECT a.application_id, a.program_id, a.volunteer_id, a.status AS app_status,
             p.organization_id, p.status AS prog_status,
             ps.starts_at AS shift_start, ps.ends_at AS shift_end
      FROM dbo.applications a
      JOIN dbo.programs p ON a.program_id = p.program_id
      JOIN dbo.program_shifts ps ON ps.shift_id = @sid AND ps.program_id = a.program_id
      WHERE a.application_id = @aid
    `);
    const info = infoRes.recordset[0];
    if (!info) {
      await tx.rollback();
      return res.status(404).json({ success: false, error: 'Đơn đăng ký và ca hoạt động không cùng chương trình!' });
    }
    if (info.app_status !== 'APPROVED') {
      await tx.rollback();
      return res.status(400).json({ success: false, error: 'Chỉ điểm danh tình nguyện viên có đơn APPROVED!' });
    }

    // Kiểm tra quyền thành viên tổ chức (COORDINATOR hoặc ORGANIZER)
    const memCheck = await new sql.Request(tx).input('oid', sql.Int, info.organization_id).input('uid', sql.Int, req.auth.userId)
      .query(`SELECT member_id FROM dbo.organization_members WHERE organization_id = @oid AND user_id = @uid AND is_active = 1`);
    if (!memCheck.recordset[0]) {
      await tx.rollback();
      return res.status(403).json({ success: false, error: 'Bạn không phải nhân sự hoạt động của tổ chức này!' });
    }

    const cin = status === 'PRESENT' ? new Date(checkIn || info.shift_start) : null;
    const cout = status === 'PRESENT' && checkOut ? new Date(checkOut) : null;
    if (status === 'PRESENT' && cout && cout <= cin) {
      await tx.rollback();
      return res.status(400).json({ success: false, error: 'Giờ ra phải lớn hơn giờ vào!' });
    }

    const exAtt = await new sql.Request(tx).input('aid', sql.Int, appId).input('sid', sql.Int, sId)
      .query(`SELECT attendance_id FROM dbo.attendance_records WHERE application_id = @aid AND shift_id = @sid`);

    let attendanceId;
    if (exAtt.recordset[0]) {
      attendanceId = exAtt.recordset[0].attendance_id;
      await new sql.Request(tx)
        .input('att_id', sql.Int, attendanceId).input('st', sql.VarChar(10), status)
        .input('cin', sql.DateTime2, cin).input('cout', sql.DateTime2, cout).input('rec', sql.Int, req.auth.userId)
        .query(`UPDATE dbo.attendance_records SET status = @st, check_in = @cin, check_out = @cout, recorded_by = @rec, updated_at = SYSUTCDATETIME() WHERE attendance_id = @att_id`);
    } else {
      const ins = await new sql.Request(tx)
        .input('aid', sql.Int, appId).input('sid', sql.Int, sId).input('pid', sql.Int, info.program_id)
        .input('st', sql.VarChar(10), status).input('cin', sql.DateTime2, cin).input('cout', sql.DateTime2, cout).input('rec', sql.Int, req.auth.userId)
        .query(`INSERT INTO dbo.attendance_records (application_id, shift_id, program_id, status, check_in, check_out, recorded_by) OUTPUT INSERTED.attendance_id VALUES (@aid, @sid, @pid, @st, @cin, @cout, @rec)`);
      attendanceId = ins.recordset[0].attendance_id;
    }

    // Nếu PRESENT và đã có giờ ra -> tính proposed_minutes và tạo/cập nhật hour_confirmations PENDING (DP08)
    if (status === 'PRESENT' && cin && cout) {
      const proposedMinutes = computeOverlapMinutes(cin, cout, info.shift_start, info.shift_end);
      const exHour = await new sql.Request(tx).input('att_id', sql.Int, attendanceId)
        .query(`SELECT confirmation_id FROM dbo.hour_confirmations WHERE attendance_id = @att_id`);
      if (exHour.recordset[0]) {
        await new sql.Request(tx)
          .input('att_id', sql.Int, attendanceId).input('mins', sql.Int, proposedMinutes).input('by', sql.Int, req.auth.userId)
          .query(`UPDATE dbo.hour_confirmations SET proposed_minutes = @mins, confirmed_minutes = NULL, status = 'PENDING', proposed_by = @by, decided_by = NULL, decided_at = NULL, updated_at = SYSUTCDATETIME() WHERE attendance_id = @att_id`);
      } else {
        await new sql.Request(tx)
          .input('att_id', sql.Int, attendanceId).input('mins', sql.Int, proposedMinutes).input('by', sql.Int, req.auth.userId)
          .query(`INSERT INTO dbo.hour_confirmations (attendance_id, proposed_minutes, proposed_by, status) VALUES (@att_id, @mins, @by, 'PENDING')`);
      }
    }

    await writeAuditLog(tx, { actorId: req.auth.userId, action: 'ATTENDANCE', resourceType: 'ATTENDANCE', resourceId: attendanceId, result: 'SUCCESS' });
    await tx.commit();
    res.json({ success: true, attendanceId });
  } catch (err) {
    await tx.rollback();
    res.status(400).json({ success: false, error: err.message });
  }
});

// ĐPV đề xuất điều chỉnh điểm danh (DP06)
app.post('/api/attendance-adjustments', requireRole('coordinator', 'organization'), async (req, res) => {
  const { attendanceId, proposedCheckIn, proposedCheckOut, reason } = req.body;
  const pool = await getPool();
  try {
    await pool.request()
      .input('att_id', sql.Int, Number(attendanceId))
      .input('cin', sql.DateTime2, new Date(proposedCheckIn))
      .input('cout', sql.DateTime2, new Date(proposedCheckOut))
      .input('rsn', sql.NVarChar(1000), reason)
      .input('by', sql.Int, req.auth.userId)
      .query(`INSERT INTO dbo.attendance_adjustments (attendance_id, proposed_check_in, proposed_check_out, reason, requested_by, status) VALUES (@att_id, @cin, @cout, @rsn, @by, 'PENDING')`);
    res.status(201).json({ success: true });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Tổ chức duyệt/từ chối đề xuất điều chỉnh điểm danh (TC12)
app.post('/api/attendance-adjustments/:id/decide', requireRole('organization'), async (req, res) => {
  const { decision, decisionReason } = req.body; // 'APPROVED' | 'REJECTED'
  const adjId = Number(req.params.id);
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const r = await new sql.Request(tx).input('id', sql.Int, adjId).query(`
      SELECT adj.*, ar.shift_id, ps.starts_at AS shift_start, ps.ends_at AS shift_end
      FROM dbo.attendance_adjustments adj
      JOIN dbo.attendance_records ar ON adj.attendance_id = ar.attendance_id
      JOIN dbo.program_shifts ps ON ar.shift_id = ps.shift_id
      WHERE adj.adjustment_id = @id
    `);
    const adj = r.recordset[0];
    if (!adj) { await tx.rollback(); return res.status(404).json({ success: false, error: 'Không tìm thấy đề xuất' }); }

    await new sql.Request(tx)
      .input('id', sql.Int, adjId).input('st', sql.VarChar(20), decision)
      .input('by', sql.Int, req.auth.userId).input('rsn', sql.NVarChar(1000), decisionReason || null)
      .query(`UPDATE dbo.attendance_adjustments SET status = @st, decided_by = @by, decision_reason = @rsn, decided_at = SYSUTCDATETIME() WHERE adjustment_id = @id`);

    if (decision === 'APPROVED') {
      await new sql.Request(tx)
        .input('att_id', sql.Int, adj.attendance_id)
        .input('cin', sql.DateTime2, adj.proposed_check_in)
        .input('cout', sql.DateTime2, adj.proposed_check_out)
        .query(`UPDATE dbo.attendance_records SET status = 'PRESENT', check_in = @cin, check_out = @cout, updated_at = SYSUTCDATETIME() WHERE attendance_id = @att_id`);

      const proposedMinutes = computeOverlapMinutes(adj.proposed_check_in, adj.proposed_check_out, adj.shift_start, adj.shift_end);
      await new sql.Request(tx)
        .input('att_id', sql.Int, adj.attendance_id).input('mins', sql.Int, proposedMinutes)
        .query(`UPDATE dbo.hour_confirmations SET proposed_minutes = @mins, confirmed_minutes = NULL, status = 'PENDING', decided_by = NULL, decided_at = NULL, updated_at = SYSUTCDATETIME() WHERE attendance_id = @att_id`);
    }

    await tx.commit();
    res.json({ success: true });
  } catch (err) {
    await tx.rollback();
    res.status(400).json({ success: false, error: err.message });
  }
});

// Tổ chức xác nhận hoặc từ chối giờ tình nguyện (TC13)
app.post('/api/hour-confirmations/:id/decide', requireRole('organization'), async (req, res) => {
  const { decision, confirmedMinutes, reason } = req.body; // 'CONFIRMED' | 'REJECTED'
  const confId = Number(req.params.id);
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const hcRes = await new sql.Request(tx).input('id', sql.Int, confId).query(`
      SELECT hc.*, a.volunteer_id, a.program_id, p.program_name, p.organization_id
      FROM dbo.hour_confirmations hc
      JOIN dbo.attendance_records ar ON hc.attendance_id = ar.attendance_id
      JOIN dbo.applications a ON ar.application_id = a.application_id
      JOIN dbo.programs p ON a.program_id = p.program_id
      WHERE hc.confirmation_id = @id
    `);
    const hc = hcRes.recordset[0];
    if (!hc || hc.organization_id !== req.auth.id) {
      await tx.rollback();
      return res.status(403).json({ success: false, error: 'Không có quyền xác nhận giờ này!' });
    }

    // Kiểm tra còn điều chỉnh PENDING không (Mục 2.2.6)
    const adjPending = await new sql.Request(tx).input('att_id', sql.Int, hc.attendance_id)
      .query(`SELECT 1 FROM dbo.attendance_adjustments WHERE attendance_id = @att_id AND status = 'PENDING'`);
    if (adjPending.recordset.length > 0) {
      await tx.rollback();
      return res.status(400).json({ success: false, error: 'Còn đề xuất điều chỉnh điểm danh đang chờ duyệt!' });
    }

    if (decision === 'CONFIRMED') {
      const mins = confirmedMinutes != null ? Number(confirmedMinutes) : hc.proposed_minutes;
      await new sql.Request(tx)
        .input('id', sql.Int, confId).input('mins', sql.Int, mins).input('by', sql.Int, req.auth.userId)
        .query(`UPDATE dbo.hour_confirmations SET status = 'CONFIRMED', confirmed_minutes = @mins, decided_by = @by, decided_at = SYSUTCDATETIME(), updated_at = SYSUTCDATETIME() WHERE confirmation_id = @id`);

      await createNotificationSql(tx, {
        userId: hc.volunteer_id, programId: hc.program_id,
        notificationType: 'HOURS', title: `Xác nhận ${mins} phút tình nguyện`,
        message: `Tổ chức đã xác nhận ${(mins / 60).toFixed(2)} giờ công cho "${hc.program_name}".`
      });
    } else {
      if (!reason || !reason.trim()) { await tx.rollback(); return res.status(400).json({ success: false, error: 'Bắt buộc nhập lý do từ chối giờ!' }); }
      await new sql.Request(tx)
        .input('id', sql.Int, confId).input('by', sql.Int, req.auth.userId).input('rsn', sql.NVarChar(1000), reason)
        .query(`UPDATE dbo.hour_confirmations SET status = 'REJECTED', reason = @rsn, decided_by = @by, decided_at = SYSUTCDATETIME(), updated_at = SYSUTCDATETIME() WHERE confirmation_id = @id`);
    }

    await writeAuditLog(tx, { actorId: req.auth.userId, action: 'CONFIRM_HOURS', resourceType: 'HOUR_CONFIRMATION', resourceId: confId, result: 'SUCCESS' });
    await tx.commit();
    res.json({ success: true });
  } catch (err) {
    await tx.rollback();
    res.status(400).json({ success: false, error: err.message });
  }
});

// ==========================================
// 7. FEEDBACK / REVIEWS (TNV11)
// ==========================================
app.post('/api/reviews', requireRole('volunteer', 'coordinator'), async (req, res) => {
  const { activityId, rating, comment } = req.body;
  const progId = Number(activityId);
  const volId = req.auth.userId;
  const pool = await getPool();
  try {
    const check = await pool.request().input('pid', sql.Int, progId).input('vid', sql.Int, volId).query(`
      SELECT p.status,
             (SELECT ISNULL(SUM(hc.confirmed_minutes), 0)
              FROM dbo.applications a
              JOIN dbo.attendance_records ar ON a.application_id = ar.application_id
              JOIN dbo.hour_confirmations hc ON ar.attendance_id = hc.attendance_id
              WHERE a.program_id = @pid AND a.volunteer_id = @vid AND hc.status = 'CONFIRMED') AS confirmed_mins
      FROM dbo.programs p WHERE p.program_id = @pid
    `);
    const row = check.recordset[0];
    if (!row || row.status !== 'COMPLETED' || row.confirmed_mins <= 0) {
      return res.status(400).json({ success: false, error: 'Chỉ được đánh giá chương trình đã COMPLETED và có giờ xác nhận > 0!' });
    }
    await pool.request()
      .input('pid', sql.Int, progId).input('vid', sql.Int, volId)
      .input('rt', sql.TinyInt, Number(rating)).input('cmt', sql.NVarChar(1000), comment || '')
      .query(`INSERT INTO dbo.program_feedback (program_id, volunteer_id, rating, comment) VALUES (@pid, @vid, @rt, @cmt)`);
    res.status(201).json({ success: true });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// ==========================================
// 8. PROFILE, ADMIN MANAGEMENT, CATEGORIES, SKILLS, NOTIFICATIONS
// ==========================================
app.put('/api/volunteers/:id', requireRole('volunteer', 'coordinator', 'admin'), async (req, res) => {
  const targetUserId = req.auth.role === 'admin' ? Number(req.params.id) : req.auth.userId;
  const { fullName, phone, dob, city, district, bio, availability, skillIds } = req.body;
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    if (fullName || phone !== undefined) {
      await new sql.Request(tx)
        .input('uid', sql.Int, targetUserId)
        .input('name', sql.NVarChar(100), fullName)
        .input('phone', sql.VarChar(20), phone || null)
        .query(`UPDATE dbo.users SET full_name = COALESCE(@name, full_name), phone = @phone, updated_at = SYSUTCDATETIME() WHERE user_id = @uid`);
    }
    await new sql.Request(tx)
      .input('uid', sql.Int, targetUserId)
      .input('dob', sql.Date, dob || null)
      .input('city', sql.NVarChar(100), city || null)
      .input('dist', sql.NVarChar(100), district || null)
      .input('bio', sql.NVarChar(1000), bio || null)
      .input('avail', sql.NVarChar(500), availability || null)
      .query(`UPDATE dbo.volunteer_profiles SET date_of_birth = COALESCE(@dob, date_of_birth), city = @city, district = @dist, bio = @bio, availability = @avail, updated_at = SYSUTCDATETIME() WHERE user_id = @uid`);

    if (Array.isArray(skillIds)) {
      await new sql.Request(tx).input('uid', sql.Int, targetUserId).query(`DELETE FROM dbo.volunteer_skills WHERE user_id = @uid`);
      for (const sItem of skillIds) {
        const sId = typeof sItem === 'object' ? sItem.skillId : sItem;
        const prof = typeof sItem === 'object' ? sItem.proficiency || 3 : 3;
        await new sql.Request(tx).input('uid', sql.Int, targetUserId).input('sid', sql.Int, Number(sId)).input('prof', sql.TinyInt, Number(prof))
          .query(`INSERT INTO dbo.volunteer_skills (user_id, skill_id, proficiency) VALUES (@uid, @sid, @prof)`);
      }
    }
    await tx.commit();
    const updated = await buildUserSession(pool, targetUserId);
    res.json({ success: true, volunteer: updated });
  } catch (err) {
    await tx.rollback();
    res.status(400).json({ success: false, error: err.message });
  }
});

// Admin: Quản lý trạng thái User (ACTIVE / LOCKED / DISABLED)
app.post('/api/users/:id/status', requireRole('admin'), async (req, res) => {
  const { status } = req.body;
  const uid = Number(req.params.id);
  const pool = await getPool();
  await pool.request().input('uid', sql.Int, uid).input('st', sql.VarChar(20), status)
    .query(`UPDATE dbo.users SET status = @st, updated_at = SYSUTCDATETIME() WHERE user_id = @uid`);
  await writeAuditLog(pool, { actorId: req.auth.userId, action: `USER_STATUS_${status}`, resourceType: 'USER', resourceId: uid, result: 'SUCCESS' });
  res.json({ success: true });
});

// Admin: Đổi vai trò User (QT06)
app.post('/api/users/:id/role', requireRole('admin'), async (req, res) => {
  const { roleCode } = req.body;
  const uid = Number(req.params.id);
  const pool = await getPool();
  const rRes = await pool.request().input('code', sql.VarChar(30), roleCode).query(`SELECT role_id FROM dbo.roles WHERE role_code = @code`);
  if (!rRes.recordset[0]) return res.status(400).json({ success: false, error: 'Vai trò không hợp lệ' });
  await pool.request().input('uid', sql.Int, uid).input('rid', sql.Int, rRes.recordset[0].role_id)
    .query(`UPDATE dbo.user_roles SET role_id = @rid, assigned_at = SYSUTCDATETIME() WHERE user_id = @uid`);
  await writeAuditLog(pool, { actorId: req.auth.userId, action: 'CHANGE_ROLE', resourceType: 'USER', resourceId: uid, result: 'SUCCESS', eventData: { roleCode } });
  res.json({ success: true });
});

// Admin: Duyệt / Tạm ngưng Tổ chức
app.post('/api/organizations/:id/approve', requireRole('admin'), async (req, res) => {
  const oid = Number(req.params.id);
  const pool = await getPool();
  await pool.request().input('oid', sql.Int, oid).query(`UPDATE dbo.organizations SET status = 'ACTIVE', updated_at = SYSUTCDATETIME() WHERE organization_id = @oid`);
  await writeAuditLog(pool, { actorId: req.auth.userId, action: 'APPROVE_ORG', resourceType: 'ORGANIZATION', resourceId: oid, result: 'SUCCESS' });
  res.json({ success: true });
});

app.post('/api/organizations/:id/toggle-lock', requireRole('admin'), async (req, res) => {
  const oid = Number(req.params.id);
  const pool = await getPool();
  await pool.request().input('oid', sql.Int, oid)
    .query(`UPDATE dbo.organizations SET status = CASE WHEN status = 'SUSPENDED' THEN 'ACTIVE' ELSE 'SUSPENDED' END, updated_at = SYSUTCDATETIME() WHERE organization_id = @oid`);
  res.json({ success: true });
});

// Categories & Skills
app.post('/api/categories', requireRole('admin'), async (req, res) => {
  const { name, description } = req.body;
  const pool = await getPool();
  const code = `CAT-${Date.now()}`;
  await pool.request().input('code', sql.VarChar(50), code).input('name', sql.NVarChar(100), name).input('desc', sql.NVarChar(500), description || '').input('by', sql.Int, req.auth.userId)
    .query(`INSERT INTO dbo.program_categories (category_code, category_name, description, created_by) VALUES (@code, @name, @desc, @by)`);
  res.status(201).json({ success: true });
});

app.post('/api/skills', requireRole('admin'), async (req, res) => {
  const { name, description } = req.body;
  const pool = await getPool();
  const code = `SKL-${Date.now()}`;
  await pool.request().input('code', sql.VarChar(50), code).input('name', sql.NVarChar(100), name).input('desc', sql.NVarChar(500), description || '')
    .query(`INSERT INTO dbo.skills (skill_code, skill_name, description) VALUES (@code, @name, @desc)`);
  res.status(201).json({ success: true });
});

// Notifications
app.post('/api/notifications/:id/read', requireAuth, async (req, res) => {
  const pool = await getPool();
  await pool.request().input('nid', sql.Int, Number(req.params.id)).input('uid', sql.Int, req.auth.userId)
    .query(`UPDATE dbo.notifications SET is_read = 1, read_at = SYSUTCDATETIME() WHERE notification_id = @nid AND user_id = @uid AND is_read = 0`);
  res.json({ success: true });
});

app.post('/api/notifications/read-all', requireAuth, async (req, res) => {
  const pool = await getPool();
  await pool.request().input('uid', sql.Int, req.auth.userId)
    .query(`UPDATE dbo.notifications SET is_read = 1, read_at = SYSUTCDATETIME() WHERE user_id = @uid AND is_read = 0`);
  res.json({ success: true });
});

app.post('/api/notifications/broadcast', requireRole('admin'), async (req, res) => {
  const { title, message } = req.body;
  const pool = await getPool();
  const usersRes = await pool.request().query(`SELECT user_id FROM dbo.users WHERE status = 'ACTIVE'`);
  for (const u of usersRes.recordset) {
    await createNotificationSql(pool, { userId: u.user_id, notificationType: 'SYSTEM', title, message });
  }
  res.json({ success: true });
});

// ==========================================
// START SERVER AFTER DB INIT
// ==========================================
initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log('===============================================');
      console.log('V-Connect Backend REST API (SQL Server 23 bảng)');
      console.log(`👉 http://localhost:${PORT}`);
      console.log('===============================================');
    });
  })
  .catch((err) => {
    console.error('❌ Không thể kết nối SQL Server:', err);
    process.exit(1);
  });
