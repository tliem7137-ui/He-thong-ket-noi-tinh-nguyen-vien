const applicationStatuses = {
  PENDING: 'Chờ xét duyệt',
  NEEDS_INFO: 'Cần bổ sung thông tin',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  WITHDRAWN: 'Đã rút đơn'
};

export const applicationStatus = (value) => {
  const status = typeof value === 'string' ? value.trim().toUpperCase() : undefined;
  return status === 'CANCELLED' ? 'WITHDRAWN' : status;
};

export const applicationStatusLabel = (value) => applicationStatuses[applicationStatus(value)] || 'Chưa xác định';

const statusLabels = {
  ...applicationStatuses,
  OPEN: 'Đang mở đăng ký',
  RECRUITING: 'Đang mở đăng ký',
  FULL: 'Đã đủ chỗ',
  ONGOING: 'Đang diễn ra',
  COMPLETED: 'Đã hoàn thành',
  NOT_COMPLETED: 'Chưa hoàn thành',
  CLOSED: 'Đã đóng đăng ký',
  DRAFT: 'Bản nháp',
  CANCELLED: 'Đã hủy',
  PENDING_APPROVAL: 'Chờ phê duyệt',
  CONFIRMED: 'Đã xác nhận',
  ACTIVE: 'Đang hoạt động',
  REQUESTED: 'Đã gửi yêu cầu',
  INVITED: 'Đã mời',
  DECLINED: 'Đã từ chối lời mời',
  REMOVED: 'Đã ngừng tham gia',
  LOCKED: 'Đã khóa',
  DISABLED: 'Đã vô hiệu hóa',
  SUSPENDED: 'Đã đình chỉ',
  PRESENT: 'Có mặt',
  ABSENT: 'Vắng mặt',
  VOLUNTEER: 'Tình nguyện viên',
  COORDINATOR: 'Điều phối viên',
  ORGANIZER: 'Đơn vị tổ chức',
  ORGANIZATION: 'Đơn vị tổ chức',
  ADMIN: 'Quản trị viên'
};

export const enumLabel = (value) => statusLabels[String(value ?? '').toUpperCase()] || 'Chưa xác định';

const applicationColors = {
  APPROVED: 'bg-[#e8f2ed] text-[#0d530e]',
  PENDING: 'bg-[#fef8e6] text-[#8a6100]',
  NEEDS_INFO: 'bg-orange-100 text-orange-900',
  REJECTED: 'bg-rose-100 text-rose-800'
};

export const applicationStatusColor = (value) => applicationColors[applicationStatus(value)] || 'bg-slate-100 text-slate-700';

const dateOptions = { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' };
const timeOptions = { timeZone: dateOptions.timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
const dateFormatter = new Intl.DateTimeFormat('vi-VN', dateOptions);
const dateTimeFormatter = new Intl.DateTimeFormat('vi-VN', { ...dateOptions, ...timeOptions });
const timeFormatter = new Intl.DateTimeFormat('vi-VN', timeOptions);

const formatVN = (value, formatter) => {
  const input = typeof value === 'string' ? value.trim() : value;
  if (input == null || input === '') return '—';
  const localISO = typeof input === 'string' ? input.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?))?$/) : null;
  const date = new Date(localISO ? localISO[1] + 'T' + (localISO[2] || '00:00:00') + '+07:00' : input);
  return Number.isNaN(date.getTime()) ? '—' : formatter.format(date);
};

export const formatDateVN = (value) => formatVN(value, dateFormatter);
export const formatDateTimeVN = (value) => formatVN(value, dateTimeFormatter);
export const formatTimeVN = (value) => formatVN(value, timeFormatter);

export const isUpcoming = (activity, now = Date.now()) => (
  ['OPEN', 'CLOSED', 'RECRUITING', 'FULL'].includes(activity?.status?.toUpperCase()) &&
  new Date(activity.startDate).getTime() > now && !activity.archived
);

export const canWithdraw = (registration, activity) => (
  ['PENDING', 'NEEDS_INFO', 'APPROVED'].includes(applicationStatus(registration.status)) &&
  registration.attendanceStatus?.toUpperCase() !== 'PRESENT' &&
  isUpcoming(activity)
);

export const recruitmentStatus = (activity, now = Date.now()) => {
  if (activity?.archived) return 'closed';
  const status = activity?.status?.toUpperCase();
  switch (status) {
    case 'OPEN':
    case 'RECRUITING':
    case 'FULL':
      if (new Date(activity.registrationDeadline || activity.startDate).getTime() <= now ||
          new Date(activity.startDate).getTime() <= now) return 'expired';
      if (status === 'FULL' || (activity.volunteersApproved ?? 0) >= activity.volunteersNeeded) return 'full';
      return 'open';
    case 'ONGOING': return 'ongoing';
    case 'COMPLETED': return 'completed';
    case 'CANCELLED': return 'cancelled';
    case 'DRAFT':
    case 'PENDING_APPROVAL': return 'draft';
    default: return 'closed';
  }
};

export const recruitmentLabels = {
  open: 'Đang mở đăng ký',
  full: 'Đã đủ chỗ',
  expired: 'Đã hết hạn đăng ký',
  closed: 'Đã đóng đăng ký',
  ongoing: 'Đang diễn ra',
  completed: 'Đã kết thúc',
  cancelled: 'Đã hủy',
  draft: 'Chưa công bố'
};

export const canPrintCertificate = (registration, activity) => Boolean(
  activity?.status?.toUpperCase() === 'COMPLETED' &&
  registration?.participation?.result === 'COMPLETED' &&
  registration.certificateCode
);
