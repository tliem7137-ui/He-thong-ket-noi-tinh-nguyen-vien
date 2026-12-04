import sql from 'mssql/msnodesqlv8.js';

const normalizedPhone = (phone) => phone.replace(/[\s().-]/g, '').replace(/^\+84(?=\d)/, '0');
const error = (field, message) => ({ field, error: message });

export const validateRegistration = (input, role) => {
  const read = (field) => typeof input?.[field] === 'string' ? input[field].trim() : '';
  const email = read('email').toLowerCase();
  const phone = normalizedPhone(read('phone'));
  const password = input?.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return error('email', 'Vui lòng nhập địa chỉ email hợp lệ.');
  }
  if (!/^\+?\d{8,15}$/.test(phone)) return error('phone', 'Vui lòng nhập số điện thoại hợp lệ.');
  if (typeof password !== 'string' || password.length < 6) {
    return error('password', 'Mật khẩu phải có ít nhất 6 ký tự.');
  }

  if (role === 'volunteer') {
    const fullName = read('fullName');
    const dob = read('dob');
    const address = read('address');
    const bio = read('bio');
    const skillChoices = input.skillIds ?? input.skills ?? [];
    const interestChoices = input.interestIds ?? input.interests ?? [];
    if (!fullName || fullName.length > 100) return error('fullName', 'Vui lòng nhập họ tên tối đa 100 ký tự.');
    if (dob) {
      const birthDate = new Date(dob);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(+birthDate) || birthDate.toISOString().slice(0, 10) !== dob || birthDate > new Date()) {
        return error('dob', 'Vui lòng nhập ngày sinh hợp lệ.');
      }
    }
    if (address.length > 100 || bio.length > 1000 || !Array.isArray(skillChoices) || !Array.isArray(interestChoices)) {
      return error('profile', 'Vui lòng kiểm tra địa chỉ, giới thiệu, kỹ năng và lĩnh vực quan tâm.');
    }
    return { email, phone, password, fullName, dob, address, bio, skillChoices, interestChoices };
  }

  if (role !== 'organization') return error('role', 'Vai trò đăng ký không hợp lệ.');
  const name = read('name');
  const representative = read('representative');
  const licenseNumber = read('licenseNumber');
  const address = read('address');
  const website = read('website');
  const type = read('type');
  if (!name || name.length > 255 || !representative || representative.length > 100) {
    return error('name', 'Vui lòng kiểm tra tên tổ chức và họ tên người đại diện.');
  }
  if (!licenseNumber || licenseNumber.length > 50) return error('licenseNumber', 'Vui lòng nhập giấy phép tối đa 50 ký tự.');
  if (address.length > 255 || website.length > 2048 || type.length > 100) {
    return error('profile', 'Vui lòng kiểm tra địa chỉ, website và loại hình tổ chức.');
  }
  return { email, phone, password, name, representative, licenseNumber, address, website, type, description: read('description') };
};

export const findRegistrationConflict = async (executor, registration) => {
  const result = await executor.request()
    .input('email', sql.VarChar(254), registration.email)
    .input('phone', sql.VarChar(20), registration.phone)
    .input('license', sql.VarChar(50), registration.licenseNumber ?? null)
    .query(`SELECT
      CASE WHEN EXISTS (SELECT 1 FROM dbo.users WHERE LOWER(email) = @email) THEN 1 ELSE 0 END AS email_taken,
      CASE WHEN EXISTS (
        SELECT 1 FROM dbo.users u
        CROSS APPLY (VALUES (REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(u.phone, ' ', ''), '-', ''), '.', ''), '(', ''), ')', ''))) p(value)
        WHERE CASE WHEN p.value LIKE '+84%' THEN '0' + SUBSTRING(p.value, 4, 20) ELSE p.value END = @phone
      ) THEN 1 ELSE 0 END AS phone_taken,
      CASE WHEN EXISTS (SELECT 1 FROM dbo.organizations WHERE organization_code = @license) THEN 1 ELSE 0 END AS license_taken`);
  const taken = result.recordset[0];
  if (taken.email_taken) return error('email', 'Email này đã được sử dụng trên hệ thống.');
  if (taken.phone_taken) return error('phone', 'Số điện thoại này đã được sử dụng trên hệ thống.');
  if (taken.license_taken) return error('licenseNumber', 'Số giấy phép này đã được sử dụng trên hệ thống.');
  return null;
};

export const registrationSelections = async (executor, { skillChoices, interestChoices }) => {
  const { recordsets: [skills, interests] } = await executor.request().query(`
    SELECT skill_id AS id, skill_name AS name FROM dbo.skills WHERE is_active = 1;
    SELECT category_id AS id, category_name AS name FROM dbo.program_categories WHERE is_active = 1;
  `);
  const idsFor = (choices, catalog) => {
    const ids = new Map(catalog.flatMap(({ id, name }) => [[String(id), id], [name.toLowerCase(), id]]));
    return [...new Set(choices.map((choice) => ids.get(String(choice).trim().toLowerCase())))];
  };
  const skillIds = idsFor(skillChoices, skills);
  const interestIds = idsFor(interestChoices, interests);
  if (skillIds.includes(undefined) || interestIds.includes(undefined)) {
    return error('profile', 'Một kỹ năng hoặc lĩnh vực đã thay đổi. Vui lòng chọn lại từ danh mục.');
  }
  return { skillIds, interestIds };
};
