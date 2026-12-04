import { applicationStatus, applicationStatusColor, applicationStatusLabel, enumLabel, formatDateVN, formatDateTimeVN } from '../../data/participation';
import React, { useState } from 'react';
import { useApp } from '../../context/useApp';
import { useModalClose } from '../../hooks/useModalClose';
import { useCurrentTime } from '../../hooks/useCurrentTime';
import { DefaultAvatar } from '../../components/DefaultAvatar';
import {
  Building,
  PlusCircle,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  Send,
  Star,
  FileText,
  TrendingUp,
  Lock,
  Edit3,
  Search,
  AlertTriangle
} from 'lucide-react';

const OrgProfileSection = ({ currentUser, onSaveProfile, onChangePassword }) => {
  const [editName, setEditName] = useState(currentUser?.name || '');
  const [editPhone, setEditPhone] = useState(currentUser?.phone || '');
  const [editAddress, setEditAddress] = useState(currentUser?.address || '');
  const [editRepresentative, setEditRepresentative] = useState(currentUser?.representative || '');
  const [editWebsite, setEditWebsite] = useState(currentUser?.website || '');
  const [editDescription, setEditDescription] = useState(currentUser?.description || '');

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);

  const [profileSaving, setProfileSaving] = useState(false);

  const handleOrgProfileSave = async (e) => {
    e.preventDefault();
    if (profileSaving) return;
    setProfileSaving(true);
    await onSaveProfile(currentUser.id, {
      name: editName,
      phone: editPhone,
      address: editAddress,
      representative: editRepresentative,
      website: editWebsite,
      description: editDescription
    });
    setProfileSaving(false);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdError('');
    if (newPassword.length < 6) {
      setPwdError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setPwdSaving(true);
    const res = await onChangePassword(oldPassword, newPassword);
    setPwdSaving(false);
    if (res?.success) {
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } else if (res?.error) {
      setPwdError(res.error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="vv-card p-6 sm:p-8 space-y-6">
        <div>
          <h3 className="font-bold text-[#0d530e] text-lg flex items-center gap-2">
            <Building className="w-5 h-5 text-[#1b5e3a]" />
            Thông Tin Đơn Vị Tổ Chức
          </h3>
          <p className="text-xs text-[#5a6b5c] mt-0.5">
            Thông tin công khai giúp tạo dựng uy tín với cộng đồng tình nguyện viên
          </p>
        </div>

        <form onSubmit={handleOrgProfileSave} className="space-y-4 text-xs max-w-2xl">
          <div>
            <label className="block font-semibold text-[#1f2d20] mb-1.5">Tên tổ chức</label>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="vv-input w-full p-2.5"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#1f2d20] mb-1.5">Người đại diện</label>
              <input
                type="text"
                value={editRepresentative}
                onChange={(e) => setEditRepresentative(e.target.value)}
                className="vv-input w-full p-2.5"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#1f2d20] mb-1.5">Số điện thoại liên hệ</label>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="vv-input w-full p-2.5"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#1f2d20] mb-1.5">Địa chỉ trụ sở</label>
            <input
              type="text"
              value={editAddress}
              onChange={(e) => setEditAddress(e.target.value)}
              className="vv-input w-full p-2.5"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#1f2d20] mb-1.5">Website</label>
            <input
              type="text"
              value={editWebsite}
              onChange={(e) => setEditWebsite(e.target.value)}
              className="vv-input w-full p-2.5"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#1f2d20] mb-1.5">Mô tả tôn chỉ &amp; mục tiêu</label>
            <textarea
              rows={3}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              className="vv-input w-full p-2.5"
            />
          </div>

          <button
            type="submit" disabled={profileSaving}
            className="vv-btn-primary px-7 py-2.5 font-bold shadow-sm cursor-pointer disabled:opacity-50"
          >
            {profileSaving ? 'Đang lưu...' : 'Lưu Thông Tin Tổ Chức'}
          </button>
        </form>
      </div>

      {/* Change Password Card */}
      <div className="vv-card p-6 sm:p-8 space-y-4">
        <div>
          <h3 className="font-bold text-[#0d530e] text-base flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#1b5e3a]" />
            Đổi Mật Khẩu Tài Khoản Tổ Chức
          </h3>
          <p className="text-xs text-[#5a6b5c] mt-0.5">Bảo vệ tài khoản quản lý chiến dịch của đơn vị</p>
        </div>

        {pwdError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs max-w-md">
            {pwdError}
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-3.5 text-xs max-w-md">
          <div>
            <label className="block font-semibold text-[#1f2d20] mb-1">Mật khẩu hiện tại *</label>
            <input
              type="password"
              required
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              placeholder="••••••••"
              className="vv-input w-full p-2.5"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#1f2d20] mb-1">Mật khẩu mới *</label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                className="vv-input w-full p-2.5"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#1f2d20] mb-1">Xác nhận mật khẩu *</label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu"
                className="vv-input w-full p-2.5"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={pwdSaving}
            className="vv-btn-forest px-6 py-2.5 font-bold disabled:opacity-50 shadow-sm cursor-pointer"
          >
            {pwdSaving ? 'Đang cập nhật...' : 'Cập Nhật Mật Khẩu'}
          </button>
        </form>
      </div>
    </div>
  );
};

export const OrgDashboard = ({
  activeSubTab = 'overview',
  setActiveSubTab,
  onOpenCreateActivity,
  onEditActivity,
  onSelectActivity
}) => {
  const {
    currentUser,
    activities,
    registrations,
    volunteers,
    reviews,
    organizationMembers,
    hourConfirmations,
    attendanceAdjustments,
    cancelActivity,
    toggleActivityRecruiting,
    publishActivity,
    startActivity,
    approveRegistration,
    rejectRegistration,
    requestRegistrationInfo,
    markShiftAttendance,
    completeActivity,
    submitVolunteerEvaluation,
    updateOrgProfile,
    changePassword,
    sendActivityNotificationToVolunteers,
    inviteCoordinator,
    respondCoordinatorMember,
    removeCoordinator,
    decideHourConfirmation,
    decideAttendanceAdjustment
  } = useApp();

  const [coordInviteEmail, setCoordInviteEmail] = useState('');
  const [coordInvitePos, setCoordInvitePos] = useState('Điều phối viên hiện trường');
  const [coordInviteNote, setCoordInviteNote] = useState('');
  const [coordinatorToRemove, setCoordinatorToRemove] = useState(null);
  const [removingCoordinator, setRemovingCoordinator] = useState(false);

  // Selected state for dialogs
  const [attendanceProgramId, setAttendanceProgramId] = useState('');
  const [attendanceShiftId, setAttendanceShiftId] = useState('');
  const [selectedVolForEval, setSelectedVolForEval] = useState(null);
  const [evalRating, setEvalRating] = useState(5);
  const [evalComment, setEvalComment] = useState('Bạn tham gia rất nhiệt tình và trách nhiệm.');

  const [selectedActForNotify, setSelectedActForNotify] = useState(null);
  const [notifyTitle, setNotifyTitle] = useState('');
  const [notifyContent, setNotifyContent] = useState('');

  const [registrationDecision, setRegistrationDecision] = useState(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [decisionSaving, setDecisionSaving] = useState(false);
  const isInfoRequest = registrationDecision?.requestInfo === true;

  const [cancelModalAct, setCancelModalAct] = useState(null);
  const [cancelReason, setCancelReason] = useState('');

  // Search & filter state for Registrations tab
  const [regSearch, setRegSearch] = useState('');
  const [regActivityFilter, setRegActivityFilter] = useState('all');
  const [regStatusFilter, setRegStatusFilter] = useState('all');

  const closeRegistrationDecision = () => {
    if (decisionSaving) return;
    setRegistrationDecision(null);
    setDecisionReason('');
  };

  const closeCancelModal = () => {
    setCancelModalAct(null);
    setCancelReason('');
  };

  const closeNotifyModal = () => {
    setSelectedActForNotify(null);
    setNotifyTitle('');
    setNotifyContent('');
  };

  const closeEvalModal = () => {
    setSelectedVolForEval(null);
    setEvalComment('Bạn tham gia rất nhiệt tình và trách nhiệm.');
  };

  const closeRemoveCoordinator = () => {
    if (!removingCoordinator) setCoordinatorToRemove(null);
  };

  const confirmRemoveCoordinator = async () => {
    if (!coordinatorToRemove || removingCoordinator) return;
    setRemovingCoordinator(true);
    const result = await removeCoordinator(coordinatorToRemove.member_id);
    setRemovingCoordinator(false);
    if (result.success) setCoordinatorToRemove(null);
  };

  const { handleBackdropClick: handleDecisionBackdrop } = useModalClose(!!registrationDecision, closeRegistrationDecision);
  const { handleBackdropClick: handleCancelBackdrop } = useModalClose(!!cancelModalAct, closeCancelModal);
  const { handleBackdropClick: handleNotifyBackdrop } = useModalClose(!!selectedActForNotify, closeNotifyModal);
  const { handleBackdropClick: handleEvalBackdrop } = useModalClose(!!selectedVolForEval, closeEvalModal);
  const { handleBackdropClick: handleRemoveCoordinatorBackdrop } = useModalClose(!!coordinatorToRemove, closeRemoveCoordinator);
  const now = useCurrentTime();

  // Filter activities belonging to current organization
  const orgActivities = activities.filter((a) => a.organizationId === currentUser?.id && !a.archived);
  const attendanceProgram = orgActivities.find((a) => String(a.id) === attendanceProgramId);
  const attendanceShift = attendanceProgram?.shifts?.find((shift) => String(shift.shift_id) === attendanceShiftId)
    || attendanceProgram?.shifts?.[0];
  const orgActivityIds = orgActivities.map((a) => a.id);

  // Filter registrations belonging to this organization's activities
  const orgRegistrations = registrations.filter((r) => orgActivityIds.includes(r.activityId));
  const canDecideRegistration = (registration) => (
    ['PENDING', 'NEEDS_INFO'].includes(applicationStatus(registration.status)) &&
    orgActivities.some((activity) => activity.id === registration.activityId && ['OPEN', 'CLOSED', 'ONGOING'].includes(activity.status?.toUpperCase()))
  );
  const pendingRegs = orgRegistrations.filter(canDecideRegistration);
  const approvedRegs = orgRegistrations.filter((r) => applicationStatus(r.status) === 'APPROVED');
  const presentRegs = orgRegistrations.filter((r) => r.hoursConfirmed > 0 || r.attendanceStatus === 'present');

  // Nhân sự tổ chức (Điều phối viên)
  const myOrgMembers = organizationMembers.filter((m) => m.organization_id === currentUser?.id);
  const myOrgHourConfirmations = hourConfirmations.filter((h) => h.organization_id === currentUser?.id);
  const myOrgAdjustments = attendanceAdjustments.filter((adj) => orgActivityIds.includes(adj.program_id));
  const unfinishedPrograms = new Set([
    ...myOrgHourConfirmations.filter((item) => item.status === 'PENDING').map((item) => item.program_id),
    ...myOrgAdjustments.filter((item) => item.status === 'PENDING').map((item) => item.program_id),
    ...orgRegistrations.filter((reg) => reg.attendanceRecords?.some((record) => record.status === 'PRESENT' && !record.check_out))
      .map((reg) => reg.activityId)
  ]);

  const filteredOrgRegistrations = orgRegistrations.filter((reg) => {
    const q = regSearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      (reg.volunteerName || '').toLowerCase().includes(q) ||
      (reg.volunteerEmail || '').toLowerCase().includes(q) ||
      (reg.volunteerPhone || '').toLowerCase().includes(q) ||
      (reg.activityTitle || '').toLowerCase().includes(q);
    const matchActivity = regActivityFilter === 'all' || String(reg.activityId) === regActivityFilter;
    const matchStatus = regStatusFilter === 'all' || applicationStatus(reg.status) === regStatusFilter;
    return matchSearch && matchActivity && matchStatus;
  });

  // Reviews received by this organization
  const orgReviews = reviews.filter((r) => r.organizationId === currentUser?.id);
  const orgAvgRating = orgReviews.length
    ? (orgReviews.reduce((acc, r) => acc + r.rating, 0) / orgReviews.length).toFixed(1)
    : null;

  const approvalRate = orgRegistrations.length
    ? Math.round((approvedRegs.length / orgRegistrations.length) * 100)
    : 0;

  const getActivityStatusBadge = (act) => {
    const text = enumLabel(act.status);
    switch (act.status?.toUpperCase()) {
      case 'OPEN':
      case 'RECRUITING':
        return { text, cls: 'bg-[#e8f2ed] text-[#0d530e]' };
      case 'ONGOING':
        return { text, cls: 'bg-indigo-50 text-indigo-800' };
      case 'DRAFT':
        return { text: act.approvalStatus === 'need_edit' ? 'Cần chỉnh sửa' : act.approvalStatus === 'rejected' ? 'Đã bị từ chối' : 'Chờ duyệt', cls: 'bg-[#fef8e6] text-[#8a6100]' };

      case 'COMPLETED':
        return { text, cls: 'bg-[#f5f9f7] text-[#5a6b5c] border border-[#d2d2d7]' };
      case 'CANCELLED':
        return { text, cls: 'bg-rose-50 text-rose-700 border border-rose-200' };
      case 'PENDING_APPROVAL':
        return { text, cls: 'bg-[#fef8e6] text-[#8a6100] border border-[#eaae1a]/45' };
      case 'REJECTED':
        return { text, cls: 'bg-rose-50 text-rose-700 border border-rose-200' };
      default:
        return { text, cls: 'bg-[#fef8e6] text-[#8a6100] border border-[#eaae1a]/45' };
    }
  };



  const handleSendNotification = async (e) => {
    e.preventDefault();
    if (!notifyTitle.trim() || !notifyContent.trim() || !selectedActForNotify) return;
    const result = await sendActivityNotificationToVolunteers(selectedActForNotify.id, notifyTitle, notifyContent);
    if (result.success) closeNotifyModal();
  };

  const submitRegistrationDecision = async () => {
    if (!registrationDecision || !decisionReason.trim() || decisionSaving) return;
    setDecisionSaving(true);
    const decide = isInfoRequest ? requestRegistrationInfo : rejectRegistration;
    const result = await decide(registrationDecision.regId, decisionReason.trim());
    setDecisionSaving(false);
    if (result?.success) {
      if (isInfoRequest && regStatusFilter === 'PENDING') {
        setRegStatusFilter('all');
      }
      closeRegistrationDecision();
    }
  };

  const handleConfirmCancelActivity = async () => {
    if (!cancelModalAct || !cancelReason.trim()) return;
    const result = await cancelActivity(cancelModalAct.id, cancelReason.trim());
    if (result.success) closeCancelModal();
  };

  const recordAttendance = (registration, record, status) => {
    const end = new Date(attendanceShift.ends_at).getTime();
    const checkout = record?.check_out || (end <= now || record?.status === 'PRESENT'
      ? new Date(Math.min(end, now)).toISOString()
      : null);
    return markShiftAttendance({
      applicationId: registration.id,
      shiftId: attendanceShift.shift_id,
      status,
      checkIn: status === 'PRESENT' ? record?.check_in || attendanceShift.starts_at : null,
      checkOut: status === 'PRESENT' ? checkout : null
    });
  };

  const handleEvalSubmit = async (e) => {
    e.preventDefault();
    if (!selectedVolForEval) return;
    const res = await submitVolunteerEvaluation(
      selectedVolForEval.activityId,
      selectedVolForEval.volunteer.id,
      evalRating,
      evalComment
    );
    if (res?.success) {
      closeEvalModal();
    }
  };

  return (
    <div className="space-y-7 pb-16">
      {/* Account Pending Banner if Org is not verified */}
      {currentUser?.status?.toUpperCase() === 'PENDING' && (
        <div className="bg-[#fef8e6] border border-[#eaae1a]/50 p-4 rounded-2xl flex items-start gap-3 text-[#735104] text-xs">
          <Clock className="w-5 h-5 text-[#d49b11] shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="font-bold text-sm text-[#735104]">Hồ Sơ Tổ Chức Đang Chờ Admin Xác Minh Pháp Lý</h4>
            <p className="mt-0.5 text-[#6d4c05] leading-relaxed">
              Đơn vị tổ chức cần được Admin kiểm tra giấy chứng nhận/giấy phép thành lập ({currentUser?.licenseNumber})
              để đảm bảo tính pháp lý trước khi các hoạt động tạo ra được phê duyệt công khai.
            </p>
          </div>
        </div>
      )}

      {/* Org Header Card */}
      <div className="vv-card overflow-hidden">
        <div className="h-1.5 w-full vv-gold-underline" />
        <div className="p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-[#e8f2ed]">
            <div className="flex min-w-0 items-center gap-4">
              <DefaultAvatar organization className="size-16 sm:size-20 bg-[#e8f2ed] text-[#1b5e3a] ring-2 ring-[#1b5e3a]/25" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold text-[#0d530e]">
                    {currentUser?.name}
                  </h1>
                  <span className={`text-[11px] font-bold px-3 py-0.5 rounded-full ${
                    currentUser?.status?.toUpperCase() === 'ACTIVE'
                      ? 'bg-[#e8f2ed] text-[#0d530e] border border-[#0d530e]/20'
                      : 'bg-[#fef8e6] text-[#8a6100] border border-[#eaae1a]/45'
                  }`}>
                    {currentUser?.status?.toUpperCase() === 'ACTIVE' ? '✓ Đã Xác Minh' : '⏳ Chờ Duyệt'}
                  </span>
                </div>
                <p className="text-xs text-[#5a6b5c] mt-1">
                  Đại diện: <strong className="text-[#1f2d20]">{currentUser?.representative}</strong> • Giấy phép: {currentUser?.licenseNumber}
                </p>
                <p className="text-xs text-[#555555] mt-1 line-clamp-1">{currentUser?.description}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={onOpenCreateActivity}
                className="vv-btn-primary px-5 py-2.5 text-xs font-bold shadow-sm flex items-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Tạo Hoạt Động Mới</span>
              </button>
              <button
                onClick={() => setActiveSubTab('profile')}
                className="vv-btn-outline px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Sửa Thông Tin
              </button>
            </div>
          </div>

          {/* 4 KPIs for Organization */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6">
            <div className="vv-stat-card p-5">
              <div className="flex items-center justify-between text-[#5a6b5c] mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider">Tổng Hoạt Động</span>
                <FileText className="w-5 h-5 text-[#1b5e3a]" />
              </div>
              <div className="text-3xl font-extrabold text-[#0d530e]">
                {orgActivities.length} <span className="text-sm font-semibold text-[#5a6b5c]">chiến dịch</span>
              </div>
              <span className="text-[11px] text-[#437b62] mt-1 block">Do đơn vị khởi xướng</span>
            </div>

            <div className="vv-stat-card p-5">
              <div className="flex items-center justify-between text-[#5a6b5c] mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider">Lượt TNV Đăng Ký</span>
                <Users className="w-5 h-5 text-[#0d530e]" />
              </div>
              <div className="text-3xl font-extrabold text-[#0d530e]">
                {orgRegistrations.length} <span className="text-sm font-semibold text-[#5a6b5c]">lượt</span>
              </div>
              <span className="text-[11px] text-[#437b62] mt-1 block">
                {pendingRegs.length} lượt đang chờ duyệt
              </span>
            </div>

            <div className="vv-stat-card p-5">
              <div className="flex items-center justify-between text-[#5a6b5c] mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider">Tỷ Lệ Duyệt &amp; Tham Gia</span>
                <TrendingUp className="w-5 h-5 text-[#437b62]" />
              </div>
              <div className="text-3xl font-extrabold text-[#0d530e]">
                {approvalRate}% <span className="text-sm font-semibold text-[#5a6b5c]">duyệt</span>
              </div>
              <span className="text-[11px] text-[#437b62] mt-1 block">
                {presentRegs.length} TNV đã điểm danh có mặt
              </span>
            </div>

            <div className="vv-stat-card p-5">
              <div className="flex items-center justify-between text-[#5a6b5c] mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider">Điểm Đánh Giá TB</span>
                <Star className="w-5 h-5 text-[#eaae1a] fill-[#eaae1a]" />
              </div>
              <div className="text-3xl font-extrabold text-[#0d530e]">
                {orgAvgRating ? `${orgAvgRating}/5.0` : 'Chưa có'}
              </div>
              <span className="text-[11px] text-[#437b62] mt-1 block">Từ {orgReviews.length} lượt nhận xét TNV</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sub Tabs */}
      <div className="vv-card p-1.5 flex flex-wrap text-xs font-semibold gap-1">
        <button
          onClick={() => setActiveSubTab('overview')}
          className={`px-4 py-2.5 rounded-full transition-all whitespace-nowrap cursor-pointer ${
            activeSubTab === 'overview' ? 'bg-[#1b5e3a] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e] hover:bg-[#f5f9f7]'
          }`}
        >
          Tổng Quan
        </button>
        <button
          onClick={() => setActiveSubTab('activities')}
          className={`px-4 py-2.5 rounded-full transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeSubTab === 'activities' ? 'bg-[#1b5e3a] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e] hover:bg-[#f5f9f7]'
          }`}
        >
          <span>Danh Sách Hoạt Động</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
            activeSubTab === 'activities' ? 'bg-[#eaae1a] text-[#14251c]' : 'bg-[#e8f2ed] text-[#0d530e]'
          }`}>
            {orgActivities.length}
          </span>
        </button>
        <button
          onClick={() => setActiveSubTab('registrations')}
          className={`px-4 py-2.5 rounded-full transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeSubTab === 'registrations' ? 'bg-[#1b5e3a] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e] hover:bg-[#f5f9f7]'
          }`}
        >
          <span>Xét Duyệt TNV</span>
          {pendingRegs.length > 0 && (
            <span className="bg-[#eaae1a] text-[#14251c] font-extrabold px-2 py-0.2 rounded-full text-[10px]">
              {pendingRegs.length} cần xử lý
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveSubTab('attendance')}
          className={`px-4 py-2.5 rounded-full transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeSubTab === 'attendance' ? 'bg-[#1b5e3a] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e] hover:bg-[#f5f9f7]'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Điểm Danh &amp; Xác Nhận Giờ Công</span>
        </button>
        <button
          onClick={() => setActiveSubTab('coordinators')}
          className={`px-4 py-2.5 rounded-full transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeSubTab === 'coordinators' ? 'bg-[#1b5e3a] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e] hover:bg-[#f5f9f7]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Điều Phối Viên ({myOrgMembers.length})</span>
        </button>
        <button
          onClick={() => setActiveSubTab('profile')}
          className={`px-4 py-2.5 rounded-full transition-all whitespace-nowrap cursor-pointer ${
            activeSubTab === 'profile' ? 'bg-[#1b5e3a] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e] hover:bg-[#f5f9f7]'
          }`}
        >
          Thông Tin Tổ Chức
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          {pendingRegs.length > 0 && (
            <div className="bg-[#fef8e6]/80 p-6 rounded-2xl border border-[#eaae1a]/45">
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-[#d49b11]" />
                  <h3 className="font-bold text-[#735104] text-base">
                    Có {pendingRegs.length} Yêu Cầu Đăng Ký Đang Chờ Xét Duyệt
                  </h3>
                </div>
                <button
                  onClick={() => setActiveSubTab('registrations')}
                  className="text-xs font-bold text-[#0d530e] hover:text-[#d49b11] underline cursor-pointer"
                >
                  Xử lý tất cả →
                </button>
              </div>

              <div className="space-y-2.5">
                {pendingRegs.slice(0, 3).map((reg) => (
                  <div
                    key={reg.id}
                    className="bg-white p-4 rounded-2xl border border-[#eaae1a]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#1f2d20]">{reg.volunteerName} ({reg.volunteerEmail})</div>
                      <div className="text-[#5a6b5c]">Hoạt động: <strong className="text-[#0d530e]">{reg.activityTitle}</strong></div>
                      <div className="text-[#555555] italic mt-0.5">&quot;{reg.message}&quot;</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => approveRegistration(reg.id)}
                        className="vv-btn-forest px-4 py-1.5 font-bold cursor-pointer"
                      >
                        Duyệt
                      </button>
                      <button
                        onClick={() => {
                          setDecisionReason('');
                          setRegistrationDecision({ regId: reg.id, volName: reg.volunteerName });
                        }}
                        className="px-4 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-full border border-rose-200 cursor-pointer"
                      >
                        Từ chối
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {orgReviews.length > 0 && (
            <div className="vv-card p-6">
              <h3 className="font-bold text-[#0d530e] text-base mb-4 flex items-center gap-2">
                <Star className="w-5 h-5 text-[#eaae1a] fill-[#eaae1a]" />
                Đánh Giá Gần Đây Từ Tình Nguyện Viên
              </h3>
              <div className="space-y-3">
                {orgReviews.map((r) => (
                  <div key={r.id} className="p-4 rounded-2xl bg-[#f7f9f7] border border-[#e8f2ed] text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0d530e]">{r.volunteerName}</span>
                      <div className="flex gap-0.5">
                        {Array.from({ length: r.rating }).map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5 fill-[#eaae1a] text-[#eaae1a]" />
                        ))}
                      </div>
                    </div>
                    <span className="text-[11px] text-[#609f84] block">{r.activityTitle} • {formatDateTimeVN(r.createdAt)}</span>
                    <p className="text-[#555555] italic pt-1">&quot;{r.comment}&quot;</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ACTIVITIES MANAGEMENT */}
      {activeSubTab === 'activities' && (
        <div className="vv-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-[#0d530e] text-lg">Quản Lý Các Hoạt Động Đã Tạo</h3>
              <p className="text-xs text-[#5a6b5c] mt-0.5">
                Thêm, chỉnh sửa, hủy hoạt động, đóng/mở đăng ký sớm và gửi thông báo tới TNV
              </p>
            </div>
            <button
              onClick={onOpenCreateActivity}
              className="vv-btn-primary px-5 py-2.5 font-bold text-xs flex items-center gap-1.5 self-start cursor-pointer shadow-xs"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Tạo Mới</span>
            </button>
          </div>

          <div className="space-y-4">
            {orgActivities.length === 0 ? (
              <div className="text-center py-12 text-[#5a6b5c] text-xs">
                Tổ chức chưa tạo hoạt động nào. Hãy bấm &quot;Tạo Mới&quot; để đăng tải chiến dịch!
              </div>
            ) : (
              orgActivities.map((act) => {
                const hasStarted = new Date(act.startDate).getTime() <= now;
                const hasEnded = new Date(act.endDate).getTime() <= now;
                const registrationExpired = new Date(act.registrationDeadline).getTime() <= now;
                const hasUnfinishedAttendance = unfinishedPrograms.has(act.id);
                const statusBadge = getActivityStatusBadge(act);
                const canEdit = ['DRAFT', 'OPEN', 'CLOSED'].includes(act.status);

                return (
                  <div
                    key={act.id}
                    className="p-5 rounded-2xl border border-[#0d530e]/15 bg-[#f7f9f7] hover:bg-[#f2f7f4] transition-colors flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">

                        <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${statusBadge.cls}`}>
                          {statusBadge.text}
                        </span>

                        <span className="text-xs text-[#5a6b5c]">
                          {act.categoryName} • <strong className="text-[#0d530e]">+{act.hoursEarned}h công</strong>
                        </span>
                      </div>

                      <h4
                        onClick={() => onSelectActivity(act)}
                        className="font-bold text-base text-[#0d530e] hover:text-[#d49b11] transition-colors cursor-pointer"
                      >
                        {act.title}
                      </h4>

                      <div className="text-xs text-[#555555] flex flex-wrap gap-4">
                        <span>📅 {formatDateVN(act.startDate)}</span>
                        <span>📍 {act.locationName} - {act.specificAddress}</span>
                        <span>👥 Đã đăng ký: <strong className="text-[#1f2d20]">{act.volunteersRegistered}/{act.volunteersNeeded} TNV</strong></span>
                      </div>

                      {act.editReason && (
                        <div className="mt-2 p-3 rounded-xl bg-[#fef8e6] border border-[#eaae1a]/45 text-[#735104] text-xs flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-[#d49b11] shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">Yêu cầu chỉnh sửa từ Admin: </span>
                            <span>{act.editReason}</span>
                          </div>
                        </div>
                      )}

                      {act.rejectReason && (
                        <div className="mt-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2">
                          <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">Lý do từ chối từ Admin: </span>
                            <span>{act.rejectReason}</span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canEdit && (
                        <button
                          onClick={() => onEditActivity?.(act)}
                          className={`px-3.5 py-1.5 text-xs font-bold rounded-full flex items-center gap-1 cursor-pointer transition-all ${
                            act.approvalStatus === 'need_edit'
                              ? 'vv-btn-gold shadow-xs'
                              : 'bg-white hover:bg-[#e8f2ed] text-[#0d530e] border border-[#0d530e]/25'
                          }`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{act.approvalStatus === 'need_edit' ? 'Sửa & Gửi Duyệt Lại' : 'Chỉnh Sửa'}</span>
                        </button>
                      )}

                      {act.status === 'DRAFT' && act.approvalStatus === 'approved' && (
                        <button
                          onClick={() => publishActivity(act.id)}
                          className="px-3.5 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-full cursor-pointer"
                        >
                          Công Bố
                        </button>
                      )}

                      {(act.status === 'OPEN' || act.status === 'CLOSED') && (
                        <>
                          <button
                            onClick={() => toggleActivityRecruiting(act.id)}
                            disabled={act.status === 'CLOSED' && registrationExpired}
                            className="px-3.5 py-1.5 text-xs bg-white hover:bg-[#f5f9f7] text-[#445447] font-semibold rounded-full border border-[#d2d2d7] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {act.status === 'OPEN' ? 'Đóng Đăng Ký' : registrationExpired ? 'Đã hết hạn đăng ký' : 'Mở Lại'}
                          </button>
                          <button
                            onClick={() => startActivity(act.id)}
                            disabled={!hasStarted}
                            className="px-3.5 py-1.5 text-xs bg-[#1b5e3a] hover:bg-[#0d530e] text-white font-bold rounded-full cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {hasStarted ? 'Bắt Đầu' : 'Chưa tới giờ bắt đầu'}
                          </button>
                        </>
                      )}

                      {act.status === 'ONGOING' && (
                        <button
                          onClick={() => completeActivity(act.id)}
                          disabled={!hasEnded || hasUnfinishedAttendance}
                          className="px-3.5 py-1.5 text-xs bg-[#0d530e] hover:bg-[#1b5e3a] text-white font-bold rounded-full cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {!hasEnded ? 'Chưa tới giờ kết thúc' : hasUnfinishedAttendance ? 'Còn giờ công cần xử lý' : 'Tổng Kết'}
                        </button>
                      )}

                      {['OPEN', 'CLOSED', 'ONGOING'].includes(act.status) && (
                        <button
                          onClick={() => setSelectedActForNotify(act)}
                          className="px-3.5 py-1.5 text-xs bg-white text-[#0d530e] border border-[#0d530e]/25 font-semibold rounded-full cursor-pointer"
                        >
                          Gửi thông báo
                        </button>
                      )}

                      {!['COMPLETED', 'CANCELLED'].includes(act.status?.toUpperCase()) && (
                        <button
                          onClick={() => {
                            setCancelReason('');
                            setCancelModalAct(act);
                          }}
                          className="px-3.5 py-1.5 text-xs bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold rounded-full border border-rose-200 cursor-pointer"
                        >
                          Hủy Hoạt Động
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: REGISTRATIONS MANAGEMENT */}
      {activeSubTab === 'registrations' && (
        <div className="vv-card p-6 sm:p-8 space-y-6">
          <div>
            <h3 className="font-bold text-[#0d530e] text-lg">Quản Lý Đăng Ký &amp; Xét Duyệt TNV</h3>
            <p className="text-xs text-[#5a6b5c] mt-0.5">
              Đánh giá hồ sơ tình nguyện viên, xem kỹ năng, lịch sử và quyết định duyệt hoặc từ chối
            </p>
          </div>

          {orgRegistrations.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="relative">
                <Search className="w-4 h-4 text-[#437b62] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={regSearch}
                  onChange={(e) => setRegSearch(e.target.value)}
                  placeholder="Tìm theo tên, email, SĐT TNV..."
                  className="vv-input w-full pl-10 pr-3 py-2.5"
                />
              </div>

              <select
                value={regActivityFilter}
                onChange={(e) => setRegActivityFilter(e.target.value)}
                className="vv-input p-2.5 font-medium"
              >
                <option value="all">Tất cả chiến dịch ({orgActivities.length})</option>
                {orgActivities.map((act) => (
                  <option key={act.id} value={act.id}>{act.title}</option>
                ))}
              </select>

              <select
                value={regStatusFilter}
                onChange={(e) => setRegStatusFilter(e.target.value)}
                className="vv-input p-2.5 font-medium"
              >
                <option value="all">Tất cả trạng thái ({orgRegistrations.length})</option>
                <option value="PENDING">Chờ duyệt</option>
                <option value="NEEDS_INFO">Cần bổ sung</option>
                <option value="APPROVED">Đã duyệt</option>
                <option value="REJECTED">Bị từ chối</option>
                <option value="WITHDRAWN">TNV đã hủy</option>
              </select>
            </div>
          )}

          <div className="space-y-3">
            {orgRegistrations.length === 0 ? (
              <div className="text-center py-12 text-[#5a6b5c] text-xs">
                Chưa có tình nguyện viên nào đăng ký vào các hoạt động của bạn.
              </div>
            ) : filteredOrgRegistrations.length === 0 ? (
              <div className="text-center py-10 text-[#5a6b5c] text-xs space-y-2">
                <p>Không tìm thấy lượt đăng ký phù hợp với bộ lọc hiện tại.</p>
                <button
                  type="button"
                  onClick={() => {
                    setRegSearch('');
                    setRegActivityFilter('all');
                    setRegStatusFilter('all');
                  }}
                  className="text-[#0d530e] hover:text-[#d49b11] hover:underline font-semibold cursor-pointer"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            ) : (
              filteredOrgRegistrations.map((reg) => {
                const vol = volunteers.find((v) => v.id === reg.volunteerId);
                const status = applicationStatus(reg.status);
                return (
                  <div
                    key={reg.id}
                    className="p-4 rounded-2xl border border-[#0d530e]/15 bg-[#f7f9f7] hover:bg-[#f2f7f4] transition-colors flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${applicationStatusColor(status)}`}>
                          {applicationStatusLabel(status)}
                        </span>
                        <span className="font-bold text-sm text-[#1f2d20]">{reg.volunteerName}</span>
                        <span className="text-xs text-[#5a6b5c]">({reg.volunteerEmail} • {reg.volunteerPhone})</span>
                      </div>

                      <div className="text-xs text-[#445447]">
                        Hoạt động: <strong className="text-[#0d530e]">{reg.activityTitle}</strong>
                      </div>

                      <div className="text-xs text-[#555555]">
                        Lời nhắn: <em>&quot;{reg.message}&quot;</em>
                      </div>

                      {vol && (
                        <div className="flex flex-wrap gap-1.5 mt-1.5 items-center">
                          <span className="text-[10px] text-[#5a6b5c] mr-0.5">Kỹ năng:</span>
                          {vol.skills?.map((s) => (
                            <span key={s} className="bg-white border border-[#0d530e]/15 text-[#2d5543] px-2 py-0.5 rounded-full text-[10px] font-medium">
                              {s}
                            </span>
                          ))}
                          <span className="text-[10px] text-[#0d530e] font-bold ml-1">
                            (Đã tích lũy {vol.totalHours || 0}h công)
                          </span>
                        </div>
                      )}

                      {status === 'NEEDS_INFO' && reg.orgRejectReason && (
                        <p className="text-[11px] text-orange-900 font-medium">Yêu cầu bổ sung: {reg.orgRejectReason}</p>
                      )}
                      {status === 'REJECTED' && reg.orgRejectReason && (
                        <p className="text-[11px] text-rose-600 font-medium">Lý do từ chối: {reg.orgRejectReason}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap justify-end items-center gap-2 self-end md:self-center">
                      {canDecideRegistration(reg) && (
                        <>
                          <button
                            onClick={() => approveRegistration(reg.id)}
                            className="vv-btn-forest px-5 py-2 font-bold text-xs shadow-xs cursor-pointer"
                          >
                            Duyệt
                          </button>
                          {status === 'PENDING' && (
                            <button
                              type="button"
                              onClick={() => setRegistrationDecision({ regId: reg.id, volName: reg.volunteerName, requestInfo: true })}
                              className="vv-btn-gold px-4 py-2 font-bold text-xs cursor-pointer"
                            >
                              Yêu cầu bổ sung
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setDecisionReason('');
                              setRegistrationDecision({ regId: reg.id, volName: reg.volunteerName });
                            }}
                            className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-full text-xs border border-rose-200 cursor-pointer"
                          >
                            Từ Chối
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: ATTENDANCE & HOURS CONFIRMATION */}
      {activeSubTab === 'attendance' && (
        <div className="vv-card p-6 sm:p-8 space-y-6">
          <div>
            <h3 className="font-bold text-[#0d530e] text-lg flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#0d530e]" />
              Điểm Danh &amp; Xác Nhận Giờ Công Tình Nguyện
            </h3>
            <p className="text-xs text-[#5a6b5c] mt-0.5">
              Chọn chương trình và ca để điểm danh. Khi đánh dấu Có mặt, thời gian ca được dùng làm giờ vào và giờ ra đề xuất. Giờ công được cộng sau khi xác nhận.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-[#1f2d20]">
              Chương trình
              <select value={attendanceProgramId} onChange={(e) => {
                setAttendanceProgramId(e.target.value);
                setAttendanceShiftId('');
              }} className="vv-input mt-1.5 w-full p-2.5">
                <option value="">Chọn chương trình</option>
                {orgActivities.filter((act) => act.shifts?.length).map((act) => (
                  <option key={act.id} value={act.id}>{act.title}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-[#1f2d20]">
              Ca hoạt động
              <select value={attendanceShift?.shift_id || ''} onChange={(e) => setAttendanceShiftId(e.target.value)}
                disabled={!attendanceProgram} className="vv-input mt-1.5 w-full p-2.5">
                <option value="" disabled>Chọn ca hoạt động</option>
                {attendanceProgram?.shifts.map((shift) => (
                  <option key={shift.shift_id} value={shift.shift_id}>{shift.shift_name}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-3">
            {attendanceProgram && !approvedRegs.some((reg) => reg.activityId === attendanceProgram.id) && (
              <p className="text-xs text-[#5a6b5c]">Chương trình chưa có tình nguyện viên được duyệt.</p>
            )}
            {approvedRegs
              .filter((reg) => attendanceShift && reg.activityId === attendanceProgram.id)
              .map((reg) => {
                const vol = volunteers.find((v) => v.id === reg.volunteerId) || {
                  id: reg.volunteerId,
                  fullName: reg.volunteerName
                };
                const record = reg.attendanceRecords?.find((item) => item.shift_id === attendanceShift.shift_id);
                const shiftHasStarted = new Date(attendanceShift.starts_at).getTime() <= now;
                const isAttendanceLocked = attendanceProgram.status !== 'ONGOING' || !shiftHasStarted || record?.hourConfirmation?.status === 'CONFIRMED';
                const isPresent = record?.status === 'PRESENT';
                const isAbsent = record?.status === 'ABSENT';

                return (
                  <div
                    key={reg.id}
                    className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                      isPresent ? 'bg-[#f5f9f7] border-[#0d530e]/25' :
                      isAbsent ? 'bg-rose-50/70 border-rose-200' : 'bg-[#f7f9f7] border-[#e8f2ed]'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[#1f2d20]">{reg.volunteerName}</span>
                        {reg.confirmedByVolunteer && (
                          <span className="text-[10px] bg-[#e8f2ed] text-[#0d530e] font-bold px-2.5 py-0.5 rounded-full">
                            Đã xác nhận sẵn sàng
                          </span>
                        )}
                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          isPresent ? 'bg-[#0d530e] text-white' :
                          isAbsent ? 'bg-rose-600 text-white' : 'bg-[#e8f2ed] text-[#5a6b5c]'
                        }`}>
                          {isPresent ? '✓ Có mặt' :
                           isAbsent ? '✗ Vắng Mặt' : 'Chưa điểm danh'}
                        </span>
                      </div>
                      <p className="text-xs text-[#445447] mt-1">Chiến dịch: <strong className="text-[#0d530e]">{reg.activityTitle}</strong></p>
                      <p className="text-xs text-[#5a6b5c]">SĐT: {reg.volunteerPhone} • Email: {reg.volunteerEmail}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isAttendanceLocked ? (
                        <span className="px-4 py-2 rounded-full text-xs font-semibold bg-white text-[#5a6b5c] border border-[#d2d2d7] flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-[#5a6b5c]" />
                          <span>{record?.hourConfirmation?.status === 'CONFIRMED' ? 'Giờ ca đã xác nhận' : !shiftHasStarted ? 'Chưa tới giờ ca' : 'Chỉ điểm danh khi đang diễn ra'}</span>
                        </span>
                      ) : (
                        <>
                          <button
                            onClick={() => recordAttendance(reg, record, 'PRESENT')}
                            className={`px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                              isPresent
                                ? 'bg-[#0d530e] text-white shadow-sm ring-2 ring-[#437b62]/40'
                                : 'bg-white hover:bg-[#e8f2ed] text-[#0d530e] border border-[#0d530e]/35'
                            }`}
                          >
                            {isPresent && !record?.check_out ? 'Ghi giờ ra' : '✓ Có Mặt'}
                          </button>

                          <button
                            onClick={() => recordAttendance(reg, record, 'ABSENT')}
                            className={`px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                              isAbsent
                                ? 'bg-rose-600 text-white shadow-sm ring-2 ring-rose-400'
                                : 'bg-white hover:bg-rose-50 text-rose-700 border border-rose-300'
                            }`}
                          >
                            ✗ Vắng Mặt
                          </button>
                        </>
                      )}

                      {reg.attendanceStatus === 'present' && (
                        reg.ratedByOrg ? (
                          <span className="px-3.5 py-2 rounded-full text-xs font-bold bg-[#fef8e6] text-[#8a6100] border border-[#eaae1a]/45">
                            ✓ Đã Đánh Giá
                          </span>
                        ) : (
                          <button
                            onClick={() => setSelectedVolForEval({ volunteer: vol, activityId: reg.activityId })}
                            className="vv-btn-gold px-4 py-2 text-xs font-bold shadow-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5" />
                            <span>Đánh Giá TNV</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB 4B: XÁC NHẬN GIỜ & ĐIỀU CHỈNH TỪ ĐIỀU PHỐI VIÊN */}
      {activeSubTab === 'attendance' && (myOrgHourConfirmations.length > 0 || myOrgAdjustments.length > 0) && (
        <div className="vv-card p-6 space-y-5 border-2 border-[#0d530e]/20">
          <div>
            <h3 className="font-bold text-[#0d530e] text-base">Xác Nhận Giờ &amp; Duyệt Điều Chỉnh Từ Điều Phối Viên</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Giờ công chỉ được cộng vào hồ sơ tình nguyện viên sau khi tổ chức xác nhận.
            </p>
          </div>

          {myOrgAdjustments.filter((a) => a.status === 'PENDING').length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-amber-800 uppercase">Đề xuất điều chỉnh điểm danh chờ quyết định</h4>
              {myOrgAdjustments
                .filter((a) => a.status === 'PENDING')
                .map((adj) => (
                  <div key={adj.adjustment_id} className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-slate-900">{adj.volunteer_name} — {adj.program_name} ({adj.shift_name})</p>
                      <p className="text-slate-600">Đề xuất bởi {adj.requested_by_name}: {adj.reason}</p>
                      <p className="text-slate-500 text-[11px]">
                        Giờ đề xuất: {formatDateTimeVN(adj.proposed_check_in)} → {formatDateTimeVN(adj.proposed_check_out)}
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => decideAttendanceAdjustment(adj.adjustment_id, 'APPROVED')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        Chấp thuận sửa
                      </button>
                      <button
                        onClick={() => decideAttendanceAdjustment(adj.adjustment_id, 'REJECTED', 'Không đủ căn cứ điều chỉnh')}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                      >
                        Từ chối
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}

          {myOrgHourConfirmations.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#0d530e] uppercase">Hàng chờ xác nhận giờ theo ca</h4>
              {myOrgHourConfirmations.map((hc) => (
                <div key={hc.confirmation_id} className="p-3 rounded-xl bg-[#f5f9f7] border border-[#0d530e]/15 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-900">{hc.volunteer_name} — {hc.program_name} ({hc.shift_name})</p>
                    <p className="text-slate-600">
                      ĐPV đề xuất: <strong>{hc.proposed_minutes} phút</strong> ({(hc.proposed_minutes / 60).toFixed(2)}h) • Trạng thái: <strong>{enumLabel(hc.status)}</strong>
                    </p>
                  </div>
                  {hc.status === 'PENDING' && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => decideHourConfirmation(hc.confirmation_id, 'CONFIRMED', hc.proposed_minutes)}
                        className="px-3 py-1.5 rounded-lg bg-[#0d530e] text-white font-bold cursor-pointer"
                      >
                        ✓ Xác nhận {hc.proposed_minutes}p
                      </button>
                      <button
                        onClick={() => decideHourConfirmation(hc.confirmation_id, 'REJECTED', null, 'Cần điều chỉnh lại giờ vào/ra')}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                      >
                        Từ chối
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: NHÂN SỰ ĐIỀU PHỐI VIÊN */}
      {activeSubTab === 'coordinators' && (
        <div className="vv-card p-6 sm:p-8 space-y-6">
          <div>
            <h3 className="font-bold text-[#0d530e] text-lg">Quản Lý Nhân Sự &amp; Điều Phối Viên</h3>
            <p className="text-xs text-[#5a6b5c] mt-0.5">
              Mời Tình nguyện viên làm Điều phối viên qua email hoặc xét duyệt đơn xin gia nhập nhân sự của Tổ chức.
            </p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await inviteCoordinator({
                email: coordInviteEmail,
                positionName: coordInvitePos,
                note: coordInviteNote
              });
              if (res?.success) {
                setCoordInviteEmail('');
                setCoordInviteNote('');
              }
            }}
            className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-[#f5f9f7] p-4 rounded-2xl border border-[#0d530e]/15 text-xs"
          >
            <input
              type="email"
              required
              value={coordInviteEmail}
              onChange={(e) => setCoordInviteEmail(e.target.value)}
              placeholder="Email tài khoản TNV (VD: nguyenvanan@gmail.com)"
              className="vv-input p-2.5"
            />
            <input
              type="text"
              value={coordInvitePos}
              onChange={(e) => setCoordInvitePos(e.target.value)}
              placeholder="Vị trí (VD: Điều phối viên ca sáng)"
              className="vv-input p-2.5"
            />
            <input
              type="text"
              value={coordInviteNote}
              onChange={(e) => setCoordInviteNote(e.target.value)}
              placeholder="Lời mời / Ghi chú..."
              className="vv-input p-2.5"
            />
            <button type="submit" className="vv-btn-primary px-4 py-2.5 font-bold cursor-pointer">
              + Gửi Lời Mời ĐPV
            </button>
          </form>

          <div className="space-y-2.5">
            {myOrgMembers.map((m) => (
              <div key={m.member_id} className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">{m.full_name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#e8f2ed] text-[#0d530e] font-bold text-[10px]">{enumLabel(m.role_code)}</span>
                    <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                      m.request_status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' :
                      m.request_status === 'REQUESTED' ? 'bg-amber-100 text-amber-800' :
                      'bg-slate-100 text-slate-600'
                    }`}>
                      {enumLabel(m.request_status)}
                    </span>
                  </div>
                  <p className="text-slate-500 mt-0.5">{m.email} • Nhiệm vụ: <strong>{m.position_name}</strong></p>
                  {m.request_note && <p className="text-slate-600 italic mt-0.5">&quot;{m.request_note}&quot;</p>}
                </div>
                {m.request_status === 'REQUESTED' && (
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => respondCoordinatorMember(m.member_id, true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Chấp nhận
                    </button>
                    <button
                      onClick={() => respondCoordinatorMember(m.member_id, false)}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                    >
                      Từ chối
                    </button>
                  </div>
                )}
                {m.role_code === 'COORDINATOR' && m.request_status === 'ACTIVE' && m.is_active && (
                  <button
                    type="button"
                    onClick={() => setCoordinatorToRemove(m)}
                    className="self-start sm:self-auto shrink-0 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 font-bold cursor-pointer"
                  >
                    Gỡ điều phối viên
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: ORG PROFILE & PASSWORD */}
      {activeSubTab === 'profile' && (
        <OrgProfileSection
          key={currentUser?.id || 'org-profile'}
          currentUser={currentUser}
          onSaveProfile={updateOrgProfile}
          onChangePassword={changePassword}
        />
      )}

      {coordinatorToRemove && (
        <div onClick={handleRemoveCoordinatorBackdrop} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0d1f16]/65 backdrop-blur-xs">
          <div role="dialog" aria-modal="true" aria-labelledby="remove-coordinator-title" aria-describedby="remove-coordinator-description" className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl border border-[#0d530e]/15 space-y-4 text-xs animate-scale-up">
            <h4 id="remove-coordinator-title" className="font-bold text-sm text-[#1f2d20]">Gỡ điều phối viên</h4>
            <p id="remove-coordinator-description" className="text-[#5a6b5c]">
              <strong>{coordinatorToRemove.full_name}</strong> sẽ mất quyền điều phối tại tổ chức của bạn và nhận thông báo trong V-Connect.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={removingCoordinator} onClick={closeRemoveCoordinator} className="px-4 py-2 text-[#5a6b5c] hover:text-[#1f2d20] font-semibold cursor-pointer disabled:opacity-50">
                Hủy
              </button>
              <button type="button" disabled={removingCoordinator} onClick={confirmRemoveCoordinator} className="px-4 py-2 rounded-full bg-rose-700 hover:bg-rose-800 text-white font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                {removingCoordinator ? 'Đang gỡ...' : 'Xác nhận gỡ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Registration Decision Modal */}
      {registrationDecision && (
        <div
          onClick={handleDecisionBackdrop}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0d1f16]/65 backdrop-blur-xs"
        >
          <div role="dialog" aria-modal="true" aria-labelledby="registration-decision-title" className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-[#0d530e]/15 space-y-4 text-xs animate-scale-up">
            <h4 id="registration-decision-title" className="font-bold text-sm text-[#1f2d20]">
              {isInfoRequest ? 'Yêu cầu bổ sung thông tin' : 'Nhập lý do từ chối'} · {registrationDecision.volName}
            </h4>
            <p className="text-[#5a6b5c]">
              Nội dung sẽ được gửi đến hộp thư thông báo của tình nguyện viên.
            </p>
            <div>
              <textarea
                rows={3}
                aria-label={isInfoRequest ? 'Nội dung yêu cầu bổ sung' : 'Lý do từ chối'}
                maxLength={1000}
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                placeholder={isInfoRequest ? 'VD: Vui lòng mô tả kinh nghiệm làm việc nhóm.' : 'Nhập lý do từ chối đơn.'}
                className="vv-input w-full p-3"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closeRegistrationDecision}
                disabled={decisionSaving}
                className="px-4 py-2 text-[#5a6b5c] hover:text-[#1f2d20] font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={submitRegistrationDecision}
                disabled={decisionSaving || !decisionReason.trim()}
                className={(isInfoRequest ? 'vv-btn-forest' : 'bg-rose-700 hover:bg-rose-800 text-white rounded-full') + ' px-5 py-2 font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'}
              >
                {decisionSaving ? 'Đang gửi...' : isInfoRequest ? 'Gửi Yêu Cầu' : 'Xác Nhận Từ Chối'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Activity Modal */}
      {cancelModalAct && (
        <div
          onClick={handleCancelBackdrop}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0d1f16]/65 backdrop-blur-xs"
        >
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-[#0d530e]/15 space-y-4 text-xs animate-scale-up">
            <div className="flex justify-between items-start gap-2">
              <h4 className="font-bold text-sm text-[#1f2d20] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Hủy Hoạt Động: {cancelModalAct.title}</span>
              </h4>
              <button type="button" onClick={closeCancelModal} className="cursor-pointer">
                <XCircle className="w-5 h-5 text-[#5a6b5c]" />
              </button>
            </div>
            <p className="text-[#5a6b5c]">
              Hệ thống sẽ tự động gửi thông báo hủy kèm lý do này đến toàn bộ tình nguyện viên đã đăng ký.
            </p>
            <div>
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="VD: Điều kiện thời tiết xấu không đảm bảo an toàn cho TNV..."
                className="vv-input w-full p-3"
              />
              {!cancelReason.trim() && (
                <p className="text-[11px] text-rose-600 mt-1">Vui lòng nhập lý do hủy hoạt động trước khi xác nhận.</p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closeCancelModal}
                className="px-4 py-2 text-[#5a6b5c] hover:text-[#1f2d20] font-semibold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelActivity}
                disabled={!cancelReason.trim()}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 disabled:cursor-not-allowed text-white font-bold rounded-full cursor-pointer"
              >
                Xác Nhận Hủy Hoạt Động
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send Notification Modal */}
      {selectedActForNotify && (
        <div
          onClick={handleNotifyBackdrop}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0d1f16]/65 backdrop-blur-xs"
        >
          <form onSubmit={handleSendNotification} className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-[#0d530e]/15 space-y-4 text-xs animate-scale-up">
            <div className="flex justify-between items-center">
              <h4 className="font-bold text-sm text-[#0d530e] flex items-center gap-1.5">
                <Send className="w-4 h-4 text-[#0d530e]" />
                Gửi Thông Báo Tới TNV Hoạt Động
              </h4>
              <button type="button" onClick={closeNotifyModal} className="cursor-pointer">
                <XCircle className="w-5 h-5 text-[#5a6b5c]" />
              </button>
            </div>
            <p className="text-[#5a6b5c]">
              Chiến dịch: <strong className="text-[#1f2d20]">{selectedActForNotify.title}</strong>
            </p>
            <div>
              <label className="block font-semibold text-[#1f2d20] mb-1">Tiêu đề thông báo *</label>
              <input
                type="text"
                required
                value={notifyTitle}
                onChange={(e) => setNotifyTitle(e.target.value)}
                placeholder="VD: Dặn dò giờ giấc tập trung, trang phục..."
                className="vv-input w-full p-2.5"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#1f2d20] mb-1">Nội dung chi tiết *</label>
              <textarea
                rows={4}
                required
                value={notifyContent}
                onChange={(e) => setNotifyContent(e.target.value)}
                placeholder="Nội dung nhắc nhở, hướng dẫn cụ thể..."
                className="vv-input w-full p-2.5"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeNotifyModal}
                className="px-4 py-2 text-[#5a6b5c] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="vv-btn-primary px-6 py-2 font-bold shadow-xs cursor-pointer"
              >
                Phát Thông Báo
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Evaluate Volunteer Modal */}
      {selectedVolForEval && (
        <div
          onClick={handleEvalBackdrop}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0d1f16]/65 backdrop-blur-xs"
        >
          <form onSubmit={handleEvalSubmit} className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-[#0d530e]/15 space-y-4 text-xs animate-scale-up">
            <h4 className="font-bold text-sm text-[#0d530e] flex items-center gap-1.5">
              <Star className="w-4 h-4 text-[#eaae1a] fill-[#eaae1a]" />
              Đánh Giá Tình Nguyện Viên {selectedVolForEval.volunteer?.fullName}
            </h4>
            <p className="text-[#5a6b5c]">
              Đánh giá này sẽ được lưu trữ vĩnh viễn vào hồ sơ uy tín của tình nguyện viên.
            </p>

            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#1f2d20]">Chấm điểm:</span>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setEvalRating(star)}
                    className="hover:scale-110 transition-transform cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 ${star <= evalRating ? 'fill-[#eaae1a] text-[#eaae1a]' : 'text-[#d2d2d7]'}`}
                    />
                  </button>
                ))}
              </div>
              <span className="font-bold text-[#8a6100]">({evalRating}/5 sao)</span>
            </div>

            <div>
              <label className="block font-semibold text-[#1f2d20] mb-1">Nhận xét về thái độ, tinh thần đóng góp *</label>
              <textarea
                rows={3}
                required
                value={evalComment}
                onChange={(e) => setEvalComment(e.target.value)}
                className="vv-input w-full p-2.5"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeEvalModal}
                className="px-4 py-2 text-[#5a6b5c] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="vv-btn-gold px-6 py-2 font-bold shadow-xs cursor-pointer"
              >
                Lưu Đánh Giá
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
