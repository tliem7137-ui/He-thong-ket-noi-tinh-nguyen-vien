import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/useApp';
import {
  ClipboardCheck,
  Clock,
  Calendar,
  Building2,
  CheckCircle2,
  XCircle,
  Edit3,
  AlertCircle,
  UserCheck,
  Users
} from 'lucide-react';
import { VolunteerDashboard } from '../volunteer/VolunteerDashboard';

export const CoordinatorDashboard = ({ activeSubTab = 'overview', setActiveSubTab, onSelectActivity }) => {
  const {
    currentUser,
    activities,
    registrations,
    organizationMembers,
    hourConfirmations,
    attendanceAdjustments,
    markShiftAttendance,
    requestAttendanceAdjustment
  } = useApp();

  const [selectedProgramId, setSelectedProgramId] = useState('');
  const [selectedShiftId, setSelectedShiftId] = useState('');
  const [timeInputs, setTimeInputs] = useState({});
  const [adjustModal, setAdjustModal] = useState(null);
  const [adjForm, setAdjForm] = useState({ checkIn: '', checkOut: '', reason: '' });

  // Các tổ chức mà Điều phối viên này đang hoạt động
  const myMemberships = useMemo(
    () =>
      organizationMembers.filter(
        (m) => m.user_id === currentUser?.userId && m.is_active
      ),
    [organizationMembers, currentUser]
  );

  const myOrgIds = useMemo(() => new Set(myMemberships.map((m) => m.organization_id)), [myMemberships]);

  // Các chương trình thuộc tổ chức được phân công (DP01)
  const assignedPrograms = useMemo(
    () => activities.filter((a) => myOrgIds.has(a.organizationId)),
    [activities, myOrgIds]
  );

  const activeProgram = useMemo(() => {
    if (selectedProgramId) {
      return assignedPrograms.find((p) => String(p.id) === String(selectedProgramId)) || assignedPrograms[0] || null;
    }
    return assignedPrograms.find((p) => p.status === 'ONGOING') || assignedPrograms[0] || null;
  }, [assignedPrograms, selectedProgramId]);

  const activeShift = useMemo(() => {
    if (!activeProgram?.shifts?.length) return null;
    if (selectedShiftId) {
      return activeProgram.shifts.find((s) => String(s.shift_id) === String(selectedShiftId)) || activeProgram.shifts[0];
    }
    return activeProgram.shifts[0];
  }, [activeProgram, selectedShiftId]);

  // Danh sách đơn APPROVED của chương trình đang chọn (DP02)
  const approvedApps = useMemo(() => {
    if (!activeProgram) return [];
    return registrations.filter((r) => r.activityId === activeProgram.id && r.status === 'APPROVED');
  }, [registrations, activeProgram]);

  const myAdjustments = useMemo(
    () => attendanceAdjustments.filter((adj) => adj.requested_by === currentUser?.userId),
    [attendanceAdjustments, currentUser]
  );

  const myProposedHours = useMemo(
    () => hourConfirmations.filter((hc) => myOrgIds.has(hc.organization_id)),
    [hourConfirmations, myOrgIds]
  );

  if (activeSubTab === 'volunteer_mode') {
    return (
      <div className="space-y-4">
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-3 flex items-center justify-between text-xs text-indigo-800">
          <span>Bạn đang xem chế độ <strong>Hồ sơ Tình nguyện viên cá nhân</strong> của tài khoản Điều phối viên.</span>
          <button
            onClick={() => setActiveSubTab('overview')}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 cursor-pointer"
          >
            Quay lại Điểm danh Ca
          </button>
        </div>
        <VolunteerDashboard activeSubTab="overview" setActiveSubTab={() => {}} onSelectActivity={onSelectActivity} />
      </div>
    );
  }

  const formatLocalInput = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const handleMark = async (reg, status) => {
    if (!activeShift) return;
    const key = `${reg.id}_${activeShift.shift_id}`;
    const custom = timeInputs[key] || {};
    await markShiftAttendance({
      applicationId: reg.id,
      shiftId: activeShift.shift_id,
      status,
      checkIn: status === 'PRESENT' ? custom.checkIn || activeShift.starts_at : null,
      checkOut: status === 'PRESENT' ? custom.checkOut || activeShift.ends_at : null
    });
  };

  const openAdjust = (att) => {
    setAdjustModal(att);
    setAdjForm({
      checkIn: formatLocalInput(att.check_in || att.shift_starts_at),
      checkOut: formatLocalInput(att.check_out || att.shift_ends_at),
      reason: ''
    });
  };

  const submitAdjust = async (e) => {
    e.preventDefault();
    if (!adjustModal) return;
    const res = await requestAttendanceAdjustment({
      attendanceId: adjustModal.attendance_id,
      proposedCheckIn: adjForm.checkIn,
      proposedCheckOut: adjForm.checkOut,
      reason: adjForm.reason
    });
    if (res.success) {
      setAdjustModal(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Banner Header */}
      <div className="bg-gradient-to-r from-indigo-700 via-indigo-600 to-blue-600 rounded-3xl p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 bg-white/15 px-3 py-1 rounded-full text-xs font-semibold mb-2">
            <UserCheck className="w-3.5 h-3.5" />
            <span>Vai trò Điều Phối Viên (COORDINATOR)</span>
          </div>
          <h1 className="text-2xl font-bold">{currentUser?.fullName}</h1>
          <p className="text-indigo-100 text-xs mt-1">
            Thuộc tổ chức: {myMemberships.map((m) => m.organization_name).join(' • ') || 'Chưa gán tổ chức'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveSubTab('overview')}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              activeSubTab === 'overview' ? 'bg-white text-indigo-700 shadow' : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            Điểm Danh Theo Ca
          </button>
          <button
            onClick={() => setActiveSubTab('adjustments')}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              activeSubTab === 'adjustments' ? 'bg-white text-indigo-700 shadow' : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            Đề Xuất & Giờ Đã Gửi ({myProposedHours.length})
          </button>
          <button
            onClick={() => setActiveSubTab('volunteer_mode')}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-white cursor-pointer transition-all"
          >
            Hồ Sơ TNV Cá Nhân
          </button>
        </div>
      </div>

      {/* Thống kê nhanh */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Chương trình được phân công</p>
            <p className="text-lg font-bold text-slate-900">{assignedPrograms.length}</p>
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">TNV đã duyệt tại chương trình</p>
            <p className="text-lg font-bold text-slate-900">{approvedApps.length}</p>
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Giờ chờ Tổ chức xác nhận</p>
            <p className="text-lg font-bold text-slate-900">
              {myProposedHours.filter((h) => h.status === 'PENDING').length}
            </p>
          </div>
        </div>
      </div>

      {activeSubTab === 'adjustments' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Danh sách giờ đã gửi */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-600" />
              Trạng thái Giờ Tình Nguyện đã đề xuất (DP09)
            </h3>
            {myProposedHours.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">Chưa có bản ghi đề xuất giờ nào.</p>
            ) : (
              <div className="space-y-2.5">
                {myProposedHours.map((hc) => (
                  <div key={hc.confirmation_id} className="p-3 rounded-xl border border-slate-100 bg-slate-50 text-xs flex items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-slate-800">{hc.volunteer_name}</p>
                      <p className="text-slate-500">{hc.program_name} • {hc.shift_name}</p>
                      <p className="text-slate-600 mt-1">
                        Đề xuất: <strong>{hc.proposed_minutes} phút</strong> ({(hc.proposed_minutes / 60).toFixed(2)} giờ)
                        {hc.confirmed_minutes != null && (
                          <> • Chốt: <strong className="text-emerald-700">{hc.confirmed_minutes} phút</strong></>
                        )}
                      </p>
                      {hc.reason && <p className="text-rose-600 mt-0.5">Lý do: {hc.reason}</p>}
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full font-bold text-[11px] shrink-0 ${
                        hc.status === 'CONFIRMED'
                          ? 'bg-emerald-100 text-emerald-700'
                          : hc.status === 'REJECTED'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {hc.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Danh sách đề xuất điều chỉnh */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-amber-600" />
              Đề xuất điều chỉnh điểm danh đã gửi (DP06)
            </h3>
            {myAdjustments.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">Chưa có đề xuất điều chỉnh nào.</p>
            ) : (
              <div className="space-y-2.5">
                {myAdjustments.map((adj) => (
                  <div key={adj.adjustment_id} className="p-3 rounded-xl border border-slate-100 bg-slate-50 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">{adj.volunteer_name} — {adj.shift_name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          adj.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : adj.status === 'REJECTED'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {adj.status}
                      </span>
                    </div>
                    <p className="text-slate-600">Lý do: {adj.reason}</p>
                    {adj.decision_reason && <p className="text-rose-600">Phản hồi Tổ chức: {adj.decision_reason}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Tab Điểm danh theo ca */
        <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-indigo-600" />
                Điểm Danh Tình Nguyện Viên Theo Ca (DP02 – DP08)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Lưu ý: Điều phối viên chỉ ghi nhận giờ vào/ra và gửi đề xuất; Người phụ trách tổ chức sẽ kiểm tra và xác nhận giờ cuối cùng.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                value={activeProgram?.id || ''}
                onChange={(e) => {
                  setSelectedProgramId(e.target.value);
                  setSelectedShiftId('');
                }}
                className="text-xs border border-slate-200 rounded-xl px-3 py-2 bg-slate-50 font-semibold"
              >
                {assignedPrograms.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.status}] {p.title}
                  </option>
                ))}
              </select>

              {activeProgram?.shifts?.length > 0 && (
                <select
                  value={activeShift?.shift_id || ''}
                  onChange={(e) => setSelectedShiftId(e.target.value)}
                  className="text-xs border border-indigo-200 rounded-xl px-3 py-2 bg-indigo-50 text-indigo-800 font-semibold"
                >
                  {activeProgram.shifts.map((s) => (
                    <option key={s.shift_id} value={s.shift_id}>
                      {s.shift_name} ({new Date(s.starts_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} – {new Date(s.ends_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {!activeProgram ? (
            <div className="text-center py-10 text-xs text-slate-400">Tổ chức chưa có chương trình nào được phân công.</div>
          ) : approvedApps.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-400">Chưa có tình nguyện viên nào được duyệt (APPROVED) cho chương trình này.</div>
          ) : (
            <div className="space-y-3">
              {approvedApps.map((reg) => {
                const att = reg.attendanceRecords?.find((a) => a.shift_id === activeShift?.shift_id);
                const key = `${reg.id}_${activeShift?.shift_id}`;
                const custom = timeInputs[key] || {};
                const defaultIn = formatLocalInput(att?.check_in || activeShift?.starts_at);
                const defaultOut = formatLocalInput(att?.check_out || activeShift?.ends_at);

                return (
                  <div key={reg.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">{reg.volunteerName}</span>
                        <span className="text-[11px] font-mono bg-slate-200 text-slate-700 px-2 py-0.5 rounded">{reg.code}</span>
                        {att && (
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              att.status === 'PRESENT' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {att.status === 'PRESENT' ? 'CÓ MẶT' : 'VẮNG MẶT'}
                          </span>
                        )}
                        {att?.hourConfirmation && (
                          <span className="text-[11px] font-semibold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                            Giờ: {att.hourConfirmation.proposed_minutes}p ({att.hourConfirmation.status})
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-1">{reg.volunteerEmail} • {reg.volunteerPhone}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500">Vào:</span>
                        <input
                          type="datetime-local"
                          value={custom.checkIn ?? defaultIn}
                          onChange={(e) => setTimeInputs({ ...timeInputs, [key]: { ...custom, checkIn: e.target.value } })}
                          className="border border-slate-200 rounded-lg px-2 py-1 bg-white text-[11px]"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500">Ra:</span>
                        <input
                          type="datetime-local"
                          value={custom.checkOut ?? defaultOut}
                          onChange={(e) => setTimeInputs({ ...timeInputs, [key]: { ...custom, checkOut: e.target.value } })}
                          className="border border-slate-200 rounded-lg px-2 py-1 bg-white text-[11px]"
                        />
                      </div>

                      <button
                        onClick={() => handleMark(reg, 'PRESENT')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Có mặt</span>
                      </button>
                      <button
                        onClick={() => handleMark(reg, 'ABSENT')}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Vắng</span>
                      </button>
                      {att && (
                        <button
                          onClick={() => openAdjust(att)}
                          className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Đề xuất sửa</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal đề xuất điều chỉnh điểm danh */}
      {adjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60">
          <form onSubmit={submitAdjust} className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-500" />
              Đề Xuất Điều Chỉnh Điểm Danh (DP06)
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Giờ vào đề xuất:</label>
                <input
                  type="datetime-local"
                  required
                  value={adjForm.checkIn}
                  onChange={(e) => setAdjForm({ ...adjForm, checkIn: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Giờ ra đề xuất:</label>
                <input
                  type="datetime-local"
                  required
                  value={adjForm.checkOut}
                  onChange={(e) => setAdjForm({ ...adjForm, checkOut: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Lý do điều chỉnh *</label>
                <textarea
                  required
                  rows={3}
                  value={adjForm.reason}
                  onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })}
                  placeholder="VD: Ghi nhầm giờ check-out khi TNV về trễ..."
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setAdjustModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
              >
                Gửi Đề Xuất
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
