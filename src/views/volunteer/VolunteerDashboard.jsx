import { applicationStatus, applicationStatusLabel, applicationStatusColor, enumLabel, formatDateVN, formatTimeVN, isUpcoming, canPrintCertificate, recruitmentStatus } from '../../data/participation';
import React, { useState } from 'react';
import { useApp } from '../../context/useApp';
import { ActivityCard } from '../../components/ActivityCard';
import { RegistrationActions } from '../../components/RegistrationActions';
import { CertificateModal } from '../../components/CertificateModal';
import { DefaultAvatar } from '../../components/DefaultAvatar';
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquare,
  Star,
  User,
  Lock
} from 'lucide-react';

const VolunteerProfileSection = ({ currentUser, skills, onSaveProfile, onChangePassword }) => {
  const [editFullName, setEditFullName] = useState(currentUser?.fullName || '');
  const [editPhone, setEditPhone] = useState(currentUser?.phone || '');
  const [editCity, setEditCity] = useState(currentUser?.city || '');
  const [editDistrict, setEditDistrict] = useState(currentUser?.district || '');
  const [editBio, setEditBio] = useState(currentUser?.bio || '');
  const [editSkills, setEditSkills] = useState(currentUser?.skillDetails || []);
  const [newSkillInput, setNewSkillInput] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const availableSkills = skills.filter((skill) => skill.isActive && !editSkills.some((item) => item.skill_id === skill.id));

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);

  const handleAddSkill = () => {
    const skill = availableSkills.find((item) => String(item.id) === newSkillInput);
    if (!skill) return;
    setEditSkills([...editSkills, { skill_id: skill.id, skill_name: skill.name, proficiency: 3 }]);
    setNewSkillInput('');
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (profileSaving) return;
    setProfileSaving(true);
    try {
      await onSaveProfile(currentUser.id, {
        fullName: editFullName,
        phone: editPhone,
        city: editCity,
        district: editDistrict,
        bio: editBio,
        skillIds: editSkills.map((item) => ({ skillId: item.skill_id, proficiency: item.proficiency }))
      });
    } finally {
      setProfileSaving(false);
    }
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
            <User className="w-5 h-5 text-[#0d530e]" />
            Quản Lý Hồ Sơ Cá Nhân &amp; Kỹ Năng
          </h3>
          <p className="text-xs text-[#5a6b5c] mt-0.5">
            Hồ sơ đầy đủ giúp đơn vị tổ chức dễ dàng đánh giá mức độ phù hợp khi xét duyệt đăng ký
          </p>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4 text-xs max-w-2xl">
          <div>
            <label className="block font-semibold text-[#1f2d20] mb-1.5">Họ và tên</label>
            <input
              type="text"
              value={editFullName}
              onChange={(e) => setEditFullName(e.target.value)}
              className="vv-input w-full p-2.5"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#1f2d20] mb-1.5">Số điện thoại</label>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="vv-input w-full p-2.5"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#1f2d20] mb-1.5">Tỉnh / Thành phố</label>
              <input
                type="text"
                value={editCity}
                onChange={(e) => setEditCity(e.target.value)}
                className="vv-input w-full p-2.5"
              />
            </div>
          </div>

          <label className="block font-semibold text-[#1f2d20]">
            Quận / Huyện
            <input type="text" value={editDistrict} onChange={(e) => setEditDistrict(e.target.value)}
              className="vv-input mt-1.5 w-full p-2.5" />
          </label>

          <div>
            <label className="block font-semibold text-[#1f2d20] mb-1.5">Kỹ năng chuyên môn &amp; tình nguyện</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {editSkills.map((s) => (
                <span key={s.skill_id} className="bg-[#e8f2ed] text-[#0d530e] px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 border border-[#0d530e]/15">
                  {s.skill_name}
                  <button type="button" aria-label={'Xóa kỹ năng ' + s.skill_name} onClick={() => setEditSkills(editSkills.filter((item) => item.skill_id !== s.skill_id))} className="text-[#437b62] hover:text-[#0d530e] cursor-pointer">×</button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <select aria-label="Chọn kỹ năng" value={newSkillInput}
                onChange={(e) => setNewSkillInput(e.target.value)} className="vv-input flex-1 px-3 py-2">
                <option value="">Chọn kỹ năng</option>
                {availableSkills.map((skill) => <option key={skill.id} value={skill.id}>{skill.name}</option>)}
              </select>
              <button
                type="button"
                onClick={handleAddSkill}
                disabled={!newSkillInput}
                className="vv-btn-forest px-5 py-2 font-bold cursor-pointer"
              >
                Thêm
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#1f2d20] mb-1.5">Giới thiệu ngắn (Bio)</label>
            <textarea
              rows={3}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              className="vv-input w-full p-2.5"
            />
          </div>

          {currentUser?.interests?.length > 0 && (
            <p className="text-xs text-[#5a6b5c]"><strong>Lĩnh vực quan tâm</strong> · {currentUser.interests.join(', ')}</p>
          )}

          <button
            type="submit" disabled={profileSaving}
            className="vv-btn-primary px-7 py-2.5 font-bold shadow-sm cursor-pointer disabled:opacity-50"
          >
            {profileSaving ? 'Đang lưu...' : 'Lưu Thay Đổi Hồ Sơ'}
          </button>
        </form>
      </div>

      {/* Change Password Card */}
      <div className="vv-card p-6 sm:p-8 space-y-4">
        <div>
          <h3 className="font-bold text-[#0d530e] text-base flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#0d530e]" />
            Đổi Mật Khẩu Đăng Nhập
          </h3>
          <p className="text-xs text-[#5a6b5c] mt-0.5">Cập nhật mật khẩu định kỳ để bảo vệ tài khoản của bạn</p>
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

export const VolunteerDashboard = ({
  activeSubTab = 'overview',
  setActiveSubTab,
  onSelectActivity
}) => {
  const {
    currentUser,
    activities,
    registrations,
    organizations,
    organizationMembers,
    volunteerEvaluations,
    skills,
    confirmVolunteerAttendance,
    updateVolunteerProfile,
    changePassword,
    submitFeedback,
    requestCoordinatorRole,
    respondCoordinatorMember
  } = useApp();

  const [selectedCertReg, setSelectedCertReg] = useState(null);
  const [feedbackTitle, setFeedbackTitle] = useState('');
  const [feedbackSending, setFeedbackSending] = useState(false);
  const [feedbackContent, setFeedbackContent] = useState('');
  const [feedbackTarget, setFeedbackTarget] = useState('system');
  const [coordOrgId, setCoordOrgId] = useState('');
  const [coordNote, setCoordNote] = useState('');

  const myUserId = currentUser?.userId || currentUser?.id;

  // Lời mời & đơn xin làm Điều phối viên của TNV này
  const myInvites = organizationMembers.filter((m) => m.user_id === myUserId && m.request_status === 'INVITED');
  const myCoordRequests = organizationMembers.filter((m) => m.user_id === myUserId);

  // My registrations
  const myRegistrations = registrations.filter(
    (r) => r.volunteerId === myUserId && applicationStatus(r.status) !== 'WITHDRAWN'
  );

  const pendingRegs = myRegistrations.filter((r) => ['PENDING', 'NEEDS_INFO'].includes(applicationStatus(r.status)));
  const approvedRegs = myRegistrations.filter(
    (r) => applicationStatus(r.status) === 'APPROVED' && r.attendanceStatus !== 'present' && activities.some((activity) =>
      activity.id === r.activityId && isUpcoming(activity)
    )
  );
  const completedRegs = myRegistrations.filter(
    (r) => r.hoursConfirmed > 0 || r.attendanceStatus === 'present' || r.participation?.result === 'COMPLETED'
  );

  // Active calendar registrations (exclude rejected, sort by activity startDate)
  const calendarRegs = myRegistrations
    .filter((r) => ['PENDING', 'NEEDS_INFO', 'APPROVED'].includes(applicationStatus(r.status)))
    .sort((a, b) => {
      const actA = activities.find((act) => act.id === a.activityId);
      const actB = activities.find((act) => act.id === b.activityId);
      const timeA = actA ? new Date(actA.startDate).getTime() : 0;
      const timeB = actB ? new Date(actB.startDate).getTime() : 0;
      return timeA - timeB;
    });

  // Volunteer evaluations from organizations
  const eligibleCoordinatorOrganizations = organizations.filter((organization) => (
    organization.status?.toUpperCase() === 'ACTIVE' && !organizationMembers.some((member) => (
      member.user_id === myUserId && member.organization_id === organization.id &&
      ['ACTIVE', 'REQUESTED'].includes(member.request_status?.toUpperCase())
    ))
  ));
  const canRequestCoordinator = eligibleCoordinatorOrganizations.some((organization) => String(organization.id) === coordOrgId);

  const myEvaluations = volunteerEvaluations.filter((e) => e.volunteerId === myUserId);
  const evaluationAverage = myEvaluations.length
    ? (myEvaluations.reduce((sum, evaluation) => sum + Number(evaluation.rating), 0) / myEvaluations.length).toFixed(1)
    : null;

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    if (!feedbackTitle.trim() || !feedbackContent.trim() || feedbackSending) return;
    setFeedbackSending(true);
    const result = await submitFeedback(feedbackTitle, feedbackContent, feedbackTarget);
    setFeedbackSending(false);
    if (result.success) {
      setFeedbackTitle('');
      setFeedbackContent('');
    }
  };

  return (
    <div className="space-y-7 pb-16">
      {/* Lời mời làm Điều phối viên từ Tổ chức */}
      {myInvites.length > 0 && (
        <div className="bg-[#f5f9f7] border border-[#0d530e]/25 p-4 rounded-2xl space-y-3 text-xs">
          <h4 className="font-bold text-sm text-[#0d530e]">Bạn có lời mời làm Điều Phối Viên!</h4>
          {myInvites.map((inv) => (
            <div key={inv.member_id} className="bg-white p-3 rounded-xl border border-[#0d530e]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-bold text-[#1f2d20]">{inv.organization_name} — <span className="text-[#0d530e]">{inv.position_name}</span></p>
                {inv.request_note && <p className="text-[#5a6b5c] mt-0.5">{inv.request_note}</p>}
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => respondCoordinatorMember(inv.member_id, true)}
                  className="vv-btn-forest px-3.5 py-1.5 font-bold cursor-pointer"
                >
                  Chấp nhận
                </button>
                <button
                  onClick={() => respondCoordinatorMember(inv.member_id, false)}
                  className="px-3.5 py-1.5 rounded-full bg-[#f5f9f7] hover:bg-[#e8f2ed] text-[#445447] border border-[#0d530e]/15 font-bold cursor-pointer"
                >
                  Từ chối
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Account Pending Banner if user is not approved */}
      {currentUser?.status?.toUpperCase() === 'PENDING' && (
        <div className="bg-[#fef8e6] border border-[#eaae1a]/50 p-4 rounded-2xl flex items-start gap-3 text-[#735104] text-xs">
          <Clock className="w-5 h-5 text-[#d49b11] shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="font-bold text-sm text-[#735104]">Tài Khoản Đang Chờ Quản Trị Viên Phê Duyệt</h4>
            <p className="mt-0.5 text-[#6d4c05] leading-relaxed">
              Tài khoản của bạn vừa được khởi tạo và đang trong danh sách chờ duyệt bởi Ban Quản trị.
              Bạn có thể cập nhật hồ sơ cá nhân và tìm hiểu các hoạt động. Sau khi được duyệt, bạn sẽ có thể đăng ký tham gia các chiến dịch.
            </p>
          </div>
        </div>
      )}

      {/* Profile Header & KPI Cards */}
      <div className="vv-card overflow-hidden">
        <div className="h-1.5 w-full vv-cta-banner" />
        <div className="p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-[#e8f2ed]">
            <div className="flex min-w-0 items-center gap-4">
              <DefaultAvatar className="size-16 sm:size-20 bg-[#e8f2ed] text-[#0d530e] ring-2 ring-[#0d530e]/25" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold text-[#0d530e]">
                    {currentUser?.fullName}
                  </h1>
                  <span className={`text-[11px] font-bold px-3 py-0.5 rounded-full ${
                    ['ACTIVE', 'APPROVED'].includes(currentUser?.status?.toUpperCase())
                      ? 'bg-[#e8f2ed] text-[#0d530e] border border-[#0d530e]/20'
                      : 'bg-[#fef8e6] text-[#8a6100] border border-[#eaae1a]/40'
                  }`}>
                    {['ACTIVE', 'APPROVED'].includes(currentUser?.status?.toUpperCase()) ? '✓ Đã Xác Thực' : '⏳ Chờ Duyệt'}
                  </span>
                </div>
                <p className="text-xs text-[#5a6b5c] mt-1 break-words">{currentUser?.email} • {currentUser?.phone}</p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {currentUser?.skills?.map((s) => (
                    <span key={s} className="bg-[#f5f9f7] text-[#2d5543] border border-[#0d530e]/12 px-2.5 py-0.5 rounded-full text-[10px] font-semibold">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => setActiveSubTab('profile')}
                className="vv-btn-outline px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Chỉnh Sửa Hồ Sơ
              </button>
              <button
                onClick={() => setActiveSubTab('feedback')}
                className="vv-btn-primary px-4 py-2.5 text-xs font-bold shadow-xs cursor-pointer"
              >
                Gửi Phản Hồi
              </button>
            </div>
          </div>

          {/* 4 KPIs styled as Incredible Numbers */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6">
            <div className="vv-stat-card p-5">
              <div className="flex items-center justify-between text-[#5a6b5c] mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider">Tổng Giờ Công</span>
                <Award className="w-5 h-5 text-[#eaae1a]" />
              </div>
              <div className="text-3xl font-extrabold text-[#0d530e]">
                {currentUser?.totalHours || 0} <span className="text-sm font-semibold text-[#5a6b5c]">giờ</span>
              </div>
              <span className="text-[11px] text-[#437b62] mt-1 block">Đã được tổ chức xác nhận</span>
            </div>

            <div className="vv-stat-card p-5">
              <div className="flex items-center justify-between text-[#5a6b5c] mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider">Đã Hoàn Thành</span>
                <CheckCircle2 className="w-5 h-5 text-[#0d530e]" />
              </div>
              <div className="text-3xl font-extrabold text-[#0d530e]">
                {completedRegs.length} <span className="text-sm font-semibold text-[#5a6b5c]">hoạt động</span>
              </div>
              <span className="text-[11px] text-[#437b62] mt-1 block">Điểm danh có mặt đầy đủ</span>
            </div>

            <div className="vv-stat-card p-5">
              <div className="flex items-center justify-between text-[#5a6b5c] mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider">Đánh Giá Từ BTC</span>
                <Star className="w-5 h-5 text-[#eaae1a] fill-[#eaae1a]" />
              </div>
              <div className="text-3xl font-extrabold text-[#0d530e]">
                {evaluationAverage ? evaluationAverage + '/5.0' : 'Chưa có'}
              </div>
              <span className="text-[11px] text-[#437b62] mt-1 block">Từ {myEvaluations.length} lượt đánh giá</span>
            </div>

            <div className="vv-stat-card p-5">
              <div className="flex items-center justify-between text-[#5a6b5c] mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider">Đang Chờ / Sắp Tới</span>
                <Clock className="w-5 h-5 text-[#d49b11]" />
              </div>
              <div className="text-3xl font-extrabold text-[#0d530e]">
                {pendingRegs.length + approvedRegs.length} <span className="text-sm font-semibold text-[#5a6b5c]">chiến dịch</span>
              </div>
              <span className="text-[11px] text-[#437b62] mt-1 block">
                {approvedRegs.length} đã duyệt, {pendingRegs.length} chờ duyệt
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Sub Tabs Navigation */}
      <div className="vv-card p-1.5 flex flex-wrap text-xs font-semibold gap-1">
        <button
          onClick={() => setActiveSubTab('overview')}
          className={`px-4 py-2.5 rounded-full transition-all whitespace-nowrap cursor-pointer ${
            activeSubTab === 'overview' ? 'bg-[#0d530e] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e] hover:bg-[#f5f9f7]'
          }`}
        >
          Tổng Quan Hoạt Động
        </button>
        <button
          onClick={() => setActiveSubTab('my_activities')}
          className={`px-4 py-2.5 rounded-full transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeSubTab === 'my_activities' ? 'bg-[#0d530e] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e] hover:bg-[#f5f9f7]'
          }`}
        >
          <span>Đã Đăng Ký</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
            activeSubTab === 'my_activities' ? 'bg-[#eaae1a] text-[#14251c]' : 'bg-[#e8f2ed] text-[#0d530e]'
          }`}>
            {myRegistrations.length}
          </span>
        </button>
        <button
          onClick={() => setActiveSubTab('calendar')}
          className={`px-4 py-2.5 rounded-full transition-all whitespace-nowrap cursor-pointer ${
            activeSubTab === 'calendar' ? 'bg-[#0d530e] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e] hover:bg-[#f5f9f7]'
          }`}
        >
          Lịch Trình Tình Nguyện
        </button>
        <button
          onClick={() => setActiveSubTab('history_cert')}
          className={`px-4 py-2.5 rounded-full transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeSubTab === 'history_cert' ? 'bg-[#0d530e] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e] hover:bg-[#f5f9f7]'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>Chứng Nhận Giờ Công ({currentUser?.totalHours || 0}h)</span>
        </button>
        <button
          onClick={() => setActiveSubTab('profile')}
          className={`px-4 py-2.5 rounded-full transition-all whitespace-nowrap cursor-pointer ${
            activeSubTab === 'profile' ? 'bg-[#0d530e] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e] hover:bg-[#f5f9f7]'
          }`}
        >
          Hồ Sơ &amp; Kỹ Năng
        </button>
        <button
          onClick={() => setActiveSubTab('feedback')}
          className={`px-4 py-2.5 rounded-full transition-all whitespace-nowrap cursor-pointer ${
            activeSubTab === 'feedback' ? 'bg-[#0d530e] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e] hover:bg-[#f5f9f7]'
          }`}
        >
          Phản Hồi &amp; Khiếu Nại
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          {approvedRegs.length > 0 && (
            <div className="vv-section-mint rounded-2xl p-6 border border-[#0d530e]/20">
              <h3 className="font-bold text-[#0d530e] text-base mb-4 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#0d530e]" />
                Hoạt Động Sắp Tới Đã Được Chấp Thuận
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {approvedRegs.map((reg) => {
                  const act = activities.find((a) => a.id === reg.activityId);
                  return (
                    <div key={reg.id} className="bg-white p-4 rounded-2xl border border-[#0d530e]/15 shadow-xs space-y-3">
                      <div>
                        <span className="text-[11px] font-bold text-[#0d530e] bg-[#e8f2ed] px-2.5 py-0.5 rounded-full">
                          Đã Duyệt Tham Gia
                        </span>
                        <h4 className="font-bold text-sm text-[#1f2d20] mt-1.5 line-clamp-1">{reg.activityTitle}</h4>
                        <p className="text-xs text-[#5a6b5c] mt-0.5 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#d49b11]" />
                          <span>{act ? act.locationName : 'Việt Nam'} - {act?.specificAddress}</span>
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-xs pt-2.5 border-t border-[#e8f2ed]">
                        {reg.confirmedByVolunteer ? (
                          <span className="text-[#0d530e] font-semibold flex items-center gap-1 text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Đã xác nhận sẵn sàng
                          </span>
                        ) : (
                          <button
                            onClick={() => confirmVolunteerAttendance(reg.id)}
                            className="vv-btn-forest px-4 py-1.5 font-semibold text-xs cursor-pointer"
                          >
                            Xác nhận sẽ tham gia
                          </button>
                        )}

                        <button
                          onClick={() => act && onSelectActivity(act)}
                          className="text-xs text-[#0d530e] hover:text-[#d49b11] font-semibold underline cursor-pointer"
                        >
                          Xem chi tiết
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {myEvaluations.length > 0 && (
            <div className="vv-card p-6">
              <h3 className="font-bold text-[#0d530e] text-base mb-4 flex items-center gap-2">
                <Star className="w-5 h-5 text-[#eaae1a] fill-[#eaae1a]" />
                Nhận Xét &amp; Đánh Giá Từ Đơn Vị Tổ Chức ({myEvaluations.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {myEvaluations.map((ev) => (
                  <div key={ev.id} className="p-4 rounded-2xl bg-[#f7f9f7] border border-[#0d530e]/15 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0d530e]">Đơn vị tổ chức đánh giá</span>
                      <div className="flex gap-0.5">
                        {Array.from({ length: ev.rating }).map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5 fill-[#eaae1a] text-[#eaae1a]" />
                        ))}
                      </div>
                    </div>
                    <p className="text-[#555555] italic">&quot;{ev.feedback}&quot;</p>
                    <span className="text-[10px] text-[#609f84] block pt-1">{formatDateVN(ev.createdAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Đăng ký làm Điều phối viên cho Tổ chức */}
          <div className="vv-card p-6 space-y-4">
            <div>
              <h3 className="font-bold text-[#0d530e] text-base">Đăng Ký Tham Gia Nhân Sự Điều Phối Viên</h3>
              <p className="text-xs text-[#5a6b5c] mt-0.5">
                Tài khoản tình nguyện viên có thể gửi đơn xin làm Điều phối viên (hỗ trợ điểm danh theo ca) cho một tổ chức hoạt động.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 text-xs">
              <select
                value={canRequestCoordinator ? coordOrgId : ''}
                onChange={(e) => setCoordOrgId(e.target.value)}
                className="vv-input min-w-0 p-2.5 flex-1"
              >
                <option value="">-- Chọn Tổ chức muốn xin làm Điều phối viên --</option>
                {eligibleCoordinatorOrganizations
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
              </select>
              <input
                type="text"
                value={coordNote}
                onChange={(e) => setCoordNote(e.target.value)}
                placeholder="Lời nhắn / Kinh nghiệm điều phối..."
                className="vv-input min-w-0 p-2.5 flex-1"
              />
              <button
                type="button"
                disabled={!canRequestCoordinator}
                onClick={async () => {
                  const res = await requestCoordinatorRole({ organizationId: coordOrgId, note: coordNote });
                  if (res?.success) {
                    setCoordOrgId('');
                    setCoordNote('');
                  }
                }}
                className="vv-btn-primary px-5 py-2.5 font-bold disabled:opacity-50 cursor-pointer shrink-0"
              >
                Gửi Đơn Điều Phối Viên
              </button>
            </div>
            {myCoordRequests.length > 0 && (
              <div className="space-y-1.5 pt-2">
                {myCoordRequests.map((m) => (
                  <div key={m.member_id} className="text-xs flex items-center justify-between bg-[#f5f9f7] px-3 py-2 rounded-xl border border-[#0d530e]/10">
                    <span className="font-semibold text-[#1f2d20]">{m.organization_name} ({m.position_name})</span>
                    <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-white border border-slate-200">{enumLabel(m.request_status)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-bold text-[#0d530e] text-lg">Hoạt Động Gợi Ý Cho Bạn</h3>
                <p className="text-xs text-[#5a6b5c]">Dựa trên các lĩnh vực quan tâm và kỹ năng trong hồ sơ</p>
              </div>
              <button
                onClick={() => setActiveSubTab('explore')}
                className="text-xs text-[#0d530e] hover:text-[#d49b11] font-bold cursor-pointer transition-colors"
              >
                Xem tất cả hoạt động →
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {activities
                .filter((a) => !a.archived && recruitmentStatus(a) === 'open')
                .slice(0, 3)
                .map((act) => (
                  <ActivityCard key={act.id} activity={act} onSelect={onSelectActivity} />
                ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MY REGISTRATIONS */}
      {activeSubTab === 'my_activities' && (
        <div className="vv-card p-6 sm:p-8 space-y-6">
          <div>
            <h3 className="font-bold text-[#0d530e] text-lg">Danh Sách Hoạt Động Của Bạn</h3>
            <p className="text-xs text-[#5a6b5c] mt-0.5">
              Theo dõi các đơn đăng ký và phản hồi từ ban tổ chức.
            </p>
          </div>

          <div className="space-y-3">
            {myRegistrations.length === 0 ? (
              <div className="text-center py-12 text-[#5a6b5c] text-xs">
                Bạn chưa đăng ký hoạt động nào. Hãy khám phá và tham gia ngay!
              </div>
            ) : (
              myRegistrations.map((reg) => {
                const act = activities.find((a) => a.id === reg.activityId);
                return (
                  <div
                    key={reg.id}
                    className="p-4 rounded-2xl border border-[#e8f2ed] bg-[#f7f9f7] hover:bg-[#f2f7f4] transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${applicationStatusColor(reg.status)}`}>
                          {applicationStatusLabel(reg.status)}
                        </span>
                        {reg.attendanceStatus === 'present' && (
                          <span className="text-[11px] font-bold bg-[#0d530e] text-white px-2.5 py-0.5 rounded-full">
                            ✓ Có Mặt (+{reg.hoursConfirmed}h)
                          </span>
                        )}
                        <span className="text-[11px] text-[#5a6b5c]">Đăng ký ngày {formatDateVN(reg.registeredDate)}</span>
                      </div>

                      <h4 className="font-bold text-sm text-[#1f2d20]">{reg.activityTitle}</h4>
                      <p className="text-xs text-[#555555]">Lời nhắn: &quot;{reg.message}&quot;</p>
                      {applicationStatus(reg.status) === 'NEEDS_INFO' && reg.orgRejectReason && (
                        <p className="text-[11px] text-orange-900 font-medium">Yêu cầu bổ sung: {reg.orgRejectReason}</p>
                      )}
                      <RegistrationActions registration={reg} activity={act} />
                      {applicationStatus(reg.status) === 'REJECTED' && reg.orgRejectReason && (
                        <p className="text-[11px] text-rose-600 font-medium">Lý do từ chối: {reg.orgRejectReason}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-end sm:self-center shrink-0">

                      {canPrintCertificate(reg, act) && (
                        <button
                          onClick={() => setSelectedCertReg(reg)}
                          className="vv-btn-gold px-3.5 py-1.5 text-xs font-bold shadow-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>Xem Chứng Nhận</span>
                        </button>
                      )}

                      <button
                        onClick={() => act && onSelectActivity(act)}
                        className="px-4 py-1.5 text-xs bg-white hover:bg-[#e8f2ed] text-[#0d530e] rounded-full font-semibold border border-[#0d530e]/25 transition-colors cursor-pointer"
                      >
                        Chi Tiết
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CALENDAR */}
      {activeSubTab === 'calendar' && (
        <div className="vv-card p-6 sm:p-8 space-y-6">
          <div>
            <h3 className="font-bold text-[#0d530e] text-lg flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#0d530e]" />
              Lịch Trình Hoạt Động Đã Đăng Ký
            </h3>
            <p className="text-xs text-[#5a6b5c] mt-0.5">
              Giúp bạn quản lý thời gian biểu và phòng ngừa xung đột lịch trình
            </p>
          </div>

          {calendarRegs.length === 0 ? (
            <div className="text-center py-12 text-[#5a6b5c] text-xs">
              Chưa có hoạt động nào trong lịch trình sắp tới.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {calendarRegs.map((reg) => {
                const act = activities.find((a) => a.id === reg.activityId);
                return (
                  <div key={reg.id} className="p-4 rounded-2xl border border-[#0d530e]/15 bg-[#f7f9f7] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#0d530e] flex items-center gap-1.5">
                        <Calendar className="w-4 h-4" />
                        {act ? formatDateVN(act.startDate) : 'Đang cập nhật'}
                      </span>
                      <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${applicationStatusColor(reg.status)}`}>
                        {applicationStatusLabel(reg.status)}
                      </span>
                    </div>
                    <h4 className="font-bold text-sm text-[#1f2d20]">{reg.activityTitle}</h4>
                    <div className="text-xs text-[#555555] space-y-1">
                      <p>📍 {act?.locationName} - {act?.specificAddress}</p>
                      <p>⏰ {act ? `${formatTimeVN(act.startDate)} - ${formatTimeVN(act.endDate)}` : ''}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: HISTORY & CERTIFICATE */}
      {activeSubTab === 'history_cert' && (
        <div className="vv-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-[#0d530e] text-lg flex items-center gap-2">
                <Award className="w-5 h-5 text-[#d49b11]" />
                Hồ Sơ Giờ Công &amp; Giấy Chứng Nhận Điện Tử
              </h3>
              <p className="text-xs text-[#5a6b5c] mt-0.5">
                Lưu trữ minh bạch toàn bộ các hoạt động đã tham gia và được điểm danh
              </p>
            </div>
            <div className="bg-[#fef8e6] border border-[#eaae1a]/45 px-4 py-2 rounded-full text-xs font-bold text-[#735104]">
              Tổng tích lũy: {currentUser?.totalHours || 0} Giờ Công
            </div>
          </div>

          {completedRegs.length === 0 ? (
            <div className="text-center py-12 text-[#5a6b5c] text-xs">
              Chưa có hoạt động nào được xác nhận hoàn thành. Hãy tham gia và nhận điểm danh từ Ban tổ chức!
            </div>
          ) : (
            <div className="space-y-3">
              {completedRegs.map((reg) => {
                const act = activities.find((a) => a.id === reg.activityId);
                return (
                  <div
                    key={reg.id}
                    className="p-4 rounded-2xl border border-[#0d530e]/20 bg-[#f5f9f7] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[11px] font-bold bg-[#0d530e] text-white px-2.5 py-0.5 rounded-full">
                          +{reg.hoursConfirmed} Giờ Công
                        </span>
                        <span className="text-xs text-[#5a6b5c]">{act?.organizationName}</span>
                      </div>
                      <h4 className="font-bold text-sm text-[#1f2d20]">{reg.activityTitle}</h4>
                      <span className="text-[11px] text-[#5a6b5c]">Tham gia thành công vào {formatDateVN(reg.registeredDate)}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {canPrintCertificate(reg, act) ? (
                      <button
                        onClick={() => setSelectedCertReg(reg)}
                        className="vv-btn-gold px-5 py-2 font-bold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Award className="w-4 h-4" />
                        <span>Xem &amp; In Giấy Chứng Nhận</span>
                      </button>
                      ) : (
                        <span className="text-xs text-[#5a6b5c]">{act?.status?.toUpperCase() === 'COMPLETED' ? 'Chưa đủ điều kiện cấp chứng nhận' : 'Chờ tổng kết chương trình'}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: PROFILE EDIT & PASSWORD */}
      {activeSubTab === 'profile' && (
        <VolunteerProfileSection
          key={currentUser?.id || 'vol-profile'}
          currentUser={currentUser}
          skills={skills}
          onSaveProfile={updateVolunteerProfile}
          onChangePassword={changePassword}
        />
      )}

      {/* TAB 6: FEEDBACK & COMPLAINTS */}
      {activeSubTab === 'feedback' && (
        <div className="vv-card p-6 sm:p-8 space-y-6">
          <div>
            <h3 className="font-bold text-[#0d530e] text-lg flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-[#0d530e]" />
              Gửi Ý Kiến Phản Hồi / Khiếu Nại
            </h3>
            <p className="text-xs text-[#5a6b5c] mt-0.5">
              Góp ý về hệ thống, phản ánh chất lượng tổ chức hoặc báo cáo vấn đề trong quá trình tham gia hoạt động
            </p>
          </div>

          <form onSubmit={handleFeedbackSubmit} className="space-y-4 text-xs max-w-xl">
            <div>
              <label className="block font-semibold text-[#1f2d20] mb-1.5">Loại phản ánh:</label>
              <select
                value={feedbackTarget}
                onChange={(e) => setFeedbackTarget(e.target.value)}
                className="vv-input w-full p-2.5"
              >
                <option value="system">Góp ý phát triển hệ thống V-Connect</option>
                <option value="organization">Phản ánh về Đơn vị tổ chức</option>
                <option value="activity">Khiếu nại về công tác tổ chức / điểm danh</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#1f2d20] mb-1.5">Tiêu đề phản ánh *</label>
              <input
                type="text"
                required
                value={feedbackTitle}
                onChange={(e) => setFeedbackTitle(e.target.value)}
                placeholder="VD: Cần cập nhật lại số giờ công hoạt động..."
                className="vv-input w-full p-2.5"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#1f2d20] mb-1.5">Nội dung chi tiết *</label>
              <textarea
                rows={4}
                required
                value={feedbackContent}
                onChange={(e) => setFeedbackContent(e.target.value)}
                placeholder="Mô tả cụ thể sự việc, thời gian và đề xuất hướng xử lý..."
                className="vv-input w-full p-2.5"
              />
            </div>

            <button
              type="submit" disabled={feedbackSending}
              className="vv-btn-primary px-7 py-2.5 font-bold shadow-sm cursor-pointer"
            >
              {feedbackSending ? 'Đang gửi…' : 'Gửi Phản Hồi Tới Ban Quản Trị'}
            </button>
          </form>
        </div>
      )}

      {/* Certificate Modal */}
      {selectedCertReg && (
        <CertificateModal
          registration={selectedCertReg}
          activity={activities.find((a) => a.id === selectedCertReg.activityId)}
          volunteer={currentUser}
          isOpen={!!selectedCertReg}
          onClose={() => setSelectedCertReg(null)}
        />
      )}
    </div>
  );
};
