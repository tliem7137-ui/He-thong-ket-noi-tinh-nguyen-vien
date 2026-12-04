import React, { useState, useCallback, useRef } from 'react';
import { useApp } from '../context/useApp';
import { useModalClose } from '../hooks/useModalClose';
import {
  X, User, Building2, AlertCircle, KeyRound, ArrowRight, CheckCircle2, Lock
} from 'lucide-react';

// screen: 'form' | 'otp' | 'success'
const SCREEN = { FORM: 'form', OTP: 'otp', SUCCESS: 'success' };

export const RegisterModal = ({ isOpen, onClose, onSwitchToLogin }) => {
  const { categories, skills } = useApp();

  const [accountType, setAccountType] = useState('volunteer');
  const [errorMsg, setErrorMsg] = useState('');
  const [errorField, setErrorField] = useState('');
  const [loading, setLoading] = useState(false);
  const [screen, setScreen] = useState(SCREEN.FORM);
  const [successInfo, setSuccessInfo] = useState(null);

  // OTP state
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [pendingData, setPendingData] = useState(null);

  // Shared password fields
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Volunteer fields
  const [volFullName, setVolFullName] = useState('');
  const [volEmail, setVolEmail] = useState('');
  const [volPhone, setVolPhone] = useState('');
  const [volDob, setVolDob] = useState('');
  const [volAddress, setVolAddress] = useState('');
  const [volSkills, setVolSkills] = useState([]);
  const [volNewSkill, setVolNewSkill] = useState('');
  const [volInterests, setVolInterests] = useState([]);
  const [volBio, setVolBio] = useState('');

  // Organization fields
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState('Tổ chức phi lợi nhuận (NGO)');
  const [orgRepresentative, setOrgRepresentative] = useState('');
  const [orgLicense, setOrgLicense] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [orgPhone, setOrgPhone] = useState('');
  const [orgAddress, setOrgAddress] = useState('');
  const [orgWebsite, setOrgWebsite] = useState('');
  const [orgDescription, setOrgDescription] = useState('');

  const resetAll = useCallback(() => {
    setScreen(SCREEN.FORM);
    setErrorMsg('');
    setErrorField('');
    setOtp('');
    setOtpError('');
    setPendingData(null);
    setSuccessInfo(null);
    setLoading(false);
    setOtpLoading(false);
    setPassword('');
    setConfirmPassword('');
  }, []);

  const handleClose = useCallback(() => {
    resetAll();
    onClose();
  }, [resetAll, onClose]);

  const { handleBackdropClick } = useModalClose(isOpen, handleClose);

  const formRef = useRef(null);
  const changeAccountType = (type) => {
    if (type === accountType) return;
    setAccountType(type);
    setErrorMsg('');
    setErrorField('');
    setPassword('');
    setConfirmPassword('');
    if (formRef.current) formRef.current.scrollTop = 0;
  };

  if (!isOpen) return null;

  const availableSkills = skills.filter((skill) => skill.isActive && !volSkills.some((selected) => selected.id === skill.id));

  const handleAddSkill = () => {
    const skill = availableSkills.find(({ id }) => String(id) === volNewSkill);
    if (!skill) return;
    setVolSkills([...volSkills, skill]);
    setVolNewSkill('');
  };

  const handleRemoveSkill = (id) => setVolSkills(volSkills.filter((skill) => skill.id !== id));

  const toggleInterest = (id) => {
    if (volInterests.includes(id)) {
      setVolInterests(volInterests.filter((i) => i !== id));
    } else {
      setVolInterests([...volInterests, id]);
    }
  };

  const fieldError = (field) => errorField === field ? (
    <p id={`register-error-${field}`} role="alert" className="mt-1 text-xs text-rose-700">{errorMsg}</p>
  ) : null;

  const fieldErrorProps = (field) => errorField === field
    ? { 'aria-invalid': true, 'aria-describedby': `register-error-${field}` }
    : {};

  // Step 1: Validate form then go to OTP screen
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setErrorField('');

    if (password.length < 6) {
      setErrorMsg('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Mật khẩu xác nhận không khớp!');
      return;
    }

    setLoading(true);

    const formData = accountType === 'volunteer'
      ? {
          fullName: volFullName,
          email: volEmail,
          password,
          phone: volPhone,
          dob: volDob,
          address: volAddress,
          skillIds: volSkills.map((skill) => skill.id),
          interestIds: volInterests,
          bio: volBio
        }
      : {
          name: orgName,
          type: orgType,
          representative: orgRepresentative,
          licenseNumber: orgLicense,
          email: orgEmail,
          password,
          phone: orgPhone,
          address: orgAddress,
          website: orgWebsite,
          description: orgDescription
        };

    try {
      const endpoint = accountType === 'volunteer' ? '/api/auth/register-volunteer' : '/api/auth/register-organization';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      setLoading(false);
      if (res.ok && data.success) {
        setPendingData(formData);
        setScreen(SCREEN.OTP);
      } else {
        setErrorField(data.field || '');
        setErrorMsg(data.error || 'Vui lòng kiểm tra lại thông tin đăng ký.');
      }
    } catch {
      setLoading(false);
      setErrorMsg('Không thể kết nối tới máy chủ Backend. Vui lòng thử lại.');
    }
  };

  // Step 2: Verify OTP and register
  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    setOtpError('');
    setOtpLoading(true);

    try {
      const res = await fetch('/api/auth/verify-register-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp, pendingData, role: accountType })
      });
      const data = await res.json();
      setOtpLoading(false);
      if (res.ok && data.success) {
        if (accountType === 'volunteer' && data.volunteer) {
          setSuccessInfo({ type: 'volunteer', name: data.volunteer.fullName, email: data.volunteer.email });
        } else {
          setSuccessInfo({ type: 'organization', name: pendingData.name, email: pendingData.email });
        }
        setScreen(SCREEN.SUCCESS);
      } else if (data.field) {
        setErrorField(data.field);
        setErrorMsg(data.error);
        setOtp('');
        setScreen(SCREEN.FORM);
      } else {
        setOtpError(
          data.error === 'invalid_otp'
            ? 'Mã xác minh không đúng. Vui lòng nhập mã thử nghiệm: 111111.'
            : (data.error || 'Có lỗi xảy ra.')
        );
      }
    } catch {
      setOtpLoading(false);
      setOtpError('Không thể kết nối tới máy chủ để xác minh OTP.');
    }
  };

  return (
    <div onClick={handleBackdropClick} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0d1f16]/65 backdrop-blur-xs overflow-y-auto">
      <div role="dialog" aria-modal="true" aria-labelledby="register-title" className="bg-white rounded-3xl shadow-[0_24px_60px_rgba(13,31,22,0.28)] border border-[#0d530e]/12 max-w-lg w-full overflow-hidden animate-scale-up my-auto">
        {/* Header */}
        <div className="p-5 border-b border-[#e8f2ed] flex items-center justify-between bg-[#f5f9f7]">
          <div>
            <h3 id="register-title" className="font-bold text-[#0d530e] text-lg">
              {screen === SCREEN.FORM && 'Đăng Ký Tài Khoản Mới'}
              {screen === SCREEN.OTP && 'Xác Minh Email'}
              {screen === SCREEN.SUCCESS && 'Đăng Ký Thành Công!'}
            </h3>
            <p className="text-xs text-[#5a6b5c]">Gia nhập cộng đồng tình nguyện V-Connect</p>
          </div>
          <button onClick={handleClose} aria-label="Đóng" className="p-1.5 text-[#5a6b5c] hover:text-[#0d530e] rounded-full hover:bg-[#e8f2ed] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ===== MÀN OTP ===== */}
        {screen === SCREEN.OTP && (
          <form onSubmit={handleOtpSubmit} className="p-6 space-y-4">
            <div className="p-3.5 rounded-xl bg-[#f5f9f7] border border-[#0d530e]/20 text-[#1f2d20] text-xs flex items-start gap-2">
              <KeyRound className="w-4 h-4 text-[#0d530e] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#0d530e]">Mã xác minh đã được gửi!</p>
                <p className="mt-0.5 text-[#555555]">Vui lòng kiểm tra hộp thư của email <span className="font-bold text-[#1c1c1c]">{pendingData?.email}</span> và nhập mã 6 chữ số.</p>
                <p className="mt-1 text-[#0d530e] font-medium">📌 Demo: Mã xác minh mặc định là <span className="font-mono font-bold bg-[#e8f2ed] px-1.5 py-0.5 rounded">111111</span></p>
              </div>
            </div>

            {otpError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{otpError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#1f2d20] mb-1.5">Mã xác minh (6 chữ số):</label>
              <input
                type="text"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="_ _ _ _ _ _"
                className="vv-input w-full text-center text-2xl font-mono font-bold py-3 tracking-[0.5em]"
              />
            </div>

            {accountType === 'organization' && (
              <div className="p-3.5 rounded-xl bg-[#fef8e6] border border-[#eaae1a]/40 text-[#735104] text-xs">
                ⚠️ Lưu ý: Với Đơn vị Tổ chức, sau khi xác minh mã OTP, hồ sơ pháp lý vẫn sẽ ở trạng thái <strong>Chờ Ban Quản trị phê duyệt</strong> trước khi có thể đăng tải hoạt động.
              </div>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => { setScreen(SCREEN.FORM); setOtp(''); setOtpError(''); }}
                className="flex-1 py-2.5 rounded-full text-xs font-bold text-[#5a6b5c] bg-[#f5f9f7] hover:bg-[#e8f2ed] border border-[#0d530e]/15 transition-all cursor-pointer"
              >
                Quay Lại
              </button>
              <button
                type="submit"
                disabled={otpLoading || otp.length < 6}
                className="vv-btn-primary flex-1 py-2.5 text-xs font-bold disabled:opacity-50 shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{otpLoading ? 'Đang xác minh...' : 'Xác Nhận & Hoàn Tất'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* ===== MÀN SUCCESS ===== */}
        {screen === SCREEN.SUCCESS && successInfo && (
          <div className="p-6 text-center space-y-4">
            <div className="w-16 h-16 bg-[#e8f2ed] text-[#0d530e] border border-[#0d530e]/20 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h4 className="text-lg font-bold text-[#0d530e]">Đăng Ký Thành Công!</h4>
            <div className={`p-4 rounded-2xl border text-xs text-left space-y-2 ${
              successInfo.type === 'volunteer'
                ? 'bg-[#f5f9f7] border-[#0d530e]/20 text-[#1f2d20]'
                : 'bg-[#fef8e6] border-[#eaae1a]/40 text-[#735104]'
            }`}>
              <p className="font-semibold">Chào mừng {successInfo.name}!</p>
              <ul className="list-disc pl-4 space-y-1 text-[#445447]">
                {successInfo.type === 'volunteer' ? (
                  <>
                    <li>Tài khoản Tình nguyện viên đã được kích hoạt thành công.</li>
                    <li>Email: <strong>{successInfo.email}</strong></li>
                    <li>Bạn có thể đăng nhập ngay bằng mật khẩu vừa đăng ký để tham gia các hoạt động thiện nguyện.</li>
                  </>
                ) : (
                  <>
                    <li>Hồ sơ tổ chức đã xác minh email thành công.</li>
                    <li>Email: <strong>{successInfo.email}</strong></li>
                    <li>Tài khoản đang ở trạng thái <strong>&quot;Chờ duyệt&quot;</strong> bởi Ban Quản trị để xác minh pháp lý. Sau khi Admin phê duyệt, tổ chức có thể đăng nhập để quản lý hoạt động.</li>
                  </>
                )}
              </ul>
            </div>
            <button
              onClick={onSwitchToLogin}
              className="vv-btn-primary w-full py-3 text-xs font-bold shadow-sm cursor-pointer"
            >
              Đi Đến Trang Đăng Nhập
            </button>
          </div>
        )}

        {/* ===== MÀN FORM ĐĂNG KÝ ===== */}
        {screen === SCREEN.FORM && (
          <div>
            {/* Account Type Selector */}
            <div className="flex bg-[#f5f9f7] border border-[#0d530e]/12 p-1 m-5 rounded-full text-xs font-semibold">
              <button
                type="button"
                onClick={() => changeAccountType('volunteer')}
                className={`flex-1 min-w-0 px-1 py-2 rounded-full flex items-center justify-center gap-1 text-[11px] sm:text-xs transition-all cursor-pointer ${
                  accountType === 'volunteer' ? 'bg-[#0d530e] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e]'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Tình Nguyện Viên</span>
              </button>
              <button
                type="button"
                onClick={() => changeAccountType('organization')}
                className={`flex-1 min-w-0 px-1 py-2 rounded-full flex items-center justify-center gap-1 text-[11px] sm:text-xs transition-all cursor-pointer ${
                  accountType === 'organization' ? 'bg-[#1b5e3a] text-white shadow-xs' : 'text-[#5a6b5c] hover:text-[#0d530e]'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Đơn Vị / Tổ Chức</span>
              </button>
            </div>

            {errorMsg && !['email', 'phone', 'licenseNumber'].includes(errorField) && (
              <div className="mx-5 mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Form */}
            <form ref={formRef} onSubmit={handleSubmit} className="p-5 pt-0 max-h-[60vh] overflow-y-auto space-y-3.5 text-xs">
              {accountType === 'volunteer' ? (
                <>
                  <div>
                    <label className="block font-semibold text-[#1f2d20] mb-1">Họ và tên *</label>
                    <input
                      type="text"
                      required
                      value={volFullName}
                      onChange={(e) => setVolFullName(e.target.value)}
                      placeholder="Nguyễn Văn A"
                      className="vv-input w-full p-2.5"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Email *</label>
                      <input
                        type="email"
                        required
                        {...fieldErrorProps('email')}
                        value={volEmail}
                        onChange={(e) => setVolEmail(e.target.value)}
                        placeholder="email@example.com"
                        className="vv-input w-full p-2.5"
                      />
                      {fieldError('email')}
                    </div>
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Số điện thoại *</label>
                      <input
                        type="tel"
                        required
                        {...fieldErrorProps('phone')}
                        value={volPhone}
                        onChange={(e) => setVolPhone(e.target.value)}
                        placeholder="0987654321"
                        className="vv-input w-full p-2.5"
                      />
                      {fieldError('phone')}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Mật khẩu *</label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-[#609f84] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Tối thiểu 6 ký tự"
                          className="vv-input w-full pl-8 pr-2.5 py-2.5"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Xác nhận mật khẩu *</label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-[#609f84] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Nhập lại mật khẩu"
                          className="vv-input w-full pl-8 pr-2.5 py-2.5"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Ngày sinh</label>
                      <input
                        type="date"
                        value={volDob}
                        onChange={(e) => setVolDob(e.target.value)}
                        className="vv-input w-full p-2.5"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Địa chỉ thường trú</label>
                      <input
                        type="text"
                        value={volAddress}
                        onChange={(e) => setVolAddress(e.target.value)}
                        placeholder="Quận/Huyện, Tỉnh/TP"
                        className="vv-input w-full p-2.5"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#1f2d20] mb-1">Kỹ năng sở trường</label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {volSkills.map(({ id, name }) => (
                        <span key={id} className="bg-[#e8f2ed] text-[#0d530e] px-2.5 py-0.5 rounded-full text-[11px] font-semibold flex items-center gap-1 border border-[#0d530e]/15">
                          {name}
                          <button type="button" aria-label={`Bỏ kỹ năng ${name}`} onClick={() => handleRemoveSkill(id)} className="text-[#437b62] hover:text-[#0d530e] cursor-pointer">×</button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <select
                        aria-label="Chọn kỹ năng"
                        value={volNewSkill}
                        onChange={(e) => setVolNewSkill(e.target.value)}
                        className="vv-input min-w-0 flex-1 px-3 py-2 text-xs"
                      >
                        <option value="">Chọn kỹ năng</option>
                        {availableSkills.map((skill) => <option key={skill.id} value={skill.id}>{skill.name}</option>)}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddSkill}
                        disabled={!volNewSkill}
                        className="vv-btn-forest px-4 py-2 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Thêm
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#1f2d20] mb-1">Lĩnh vực thiện nguyện quan tâm</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {categories.filter((category) => category.isActive).map((c) => (
                        <label
                          key={c.id}
                          className={`p-2 rounded-xl border text-[11px] font-medium flex items-center gap-2 cursor-pointer transition-colors ${
                            volInterests.includes(c.id)
                              ? 'bg-[#e8f2ed] border-[#0d530e]/35 text-[#0d530e]'
                              : 'bg-[#fbfbfd] border-[#d2d2d7] text-[#555555]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={volInterests.includes(c.id)}
                            onChange={() => toggleInterest(c.id)}
                            className="rounded accent-[#0d530e]"
                          />
                          <span className="truncate">{c.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#1f2d20] mb-1">Giới thiệu ngắn (Bio)</label>
                    <textarea
                      rows={2}
                      value={volBio}
                      onChange={(e) => setVolBio(e.target.value)}
                      placeholder="Chia sẻ lý do và mong muốn tham gia các hoạt động thiện nguyện..."
                      className="vv-input w-full p-2.5"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block font-semibold text-[#1f2d20] mb-1">Tên tổ chức / Đơn vị *</label>
                    <input
                      type="text"
                      required
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="VD: Quỹ Vì Tầm Vóc Việt, CLB Tình Nguyện Trẻ..."
                      className="vv-input w-full p-2.5"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Loại hình tổ chức</label>
                      <select
                        value={orgType}
                        onChange={(e) => setOrgType(e.target.value)}
                        className="vv-input w-full p-2.5"
                      >
                        <option>Tổ chức phi lợi nhuận (NGO)</option>
                        <option>Tổ chức xã hội - nhân đạo</option>
                        <option>Câu lạc bộ sinh viên / Đoàn hội</option>
                        <option>Doanh nghiệp xã hội (CSR)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Số giấy phép / Quyết định *</label>
                      <input
                        type="text"
                        required
                        {...fieldErrorProps('licenseNumber')}
                        value={orgLicense}
                        onChange={(e) => setOrgLicense(e.target.value)}
                        placeholder="GP-892/BNV-2021 hoặc QĐ-CLB..."
                        className="vv-input w-full p-2.5"
                      />
                      {fieldError('licenseNumber')}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Người đại diện pháp lý *</label>
                      <input
                        type="text"
                        required
                        value={orgRepresentative}
                        onChange={(e) => setOrgRepresentative(e.target.value)}
                        placeholder="Họ tên người đại diện"
                        className="vv-input w-full p-2.5"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Số điện thoại liên hệ *</label>
                      <input
                        type="tel"
                        required
                        {...fieldErrorProps('phone')}
                        value={orgPhone}
                        onChange={(e) => setOrgPhone(e.target.value)}
                        placeholder="02839998888"
                        className="vv-input w-full p-2.5"
                      />
                      {fieldError('phone')}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Email tổ chức *</label>
                      <input
                        type="email"
                        required
                        {...fieldErrorProps('email')}
                        value={orgEmail}
                        onChange={(e) => setOrgEmail(e.target.value)}
                        placeholder="contact@organization.org"
                        className="vv-input w-full p-2.5"
                      />
                      {fieldError('email')}
                    </div>
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Website / Fanpage</label>
                      <input
                        type="url"
                        value={orgWebsite}
                        onChange={(e) => setOrgWebsite(e.target.value)}
                        placeholder="https://organization.vn"
                        className="vv-input w-full p-2.5"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Mật khẩu *</label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-[#609f84] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Tối thiểu 6 ký tự"
                          className="vv-input w-full pl-8 pr-2.5 py-2.5"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#1f2d20] mb-1">Xác nhận mật khẩu *</label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-[#609f84] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Nhập lại mật khẩu"
                          className="vv-input w-full pl-8 pr-2.5 py-2.5"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#1f2d20] mb-1">Địa chỉ trụ sở chính *</label>
                    <input
                      type="text"
                      required
                      value={orgAddress}
                      onChange={(e) => setOrgAddress(e.target.value)}
                      placeholder="Số nhà, đường, quận/huyện, tỉnh/thành phố"
                      className="vv-input w-full p-2.5"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[#1f2d20] mb-1">Mô tả tôn chỉ hoạt động</label>
                    <textarea
                      rows={2}
                      value={orgDescription}
                      onChange={(e) => setOrgDescription(e.target.value)}
                      placeholder="Giới thiệu sứ mệnh, các chương trình thiện nguyện đã và đang thực hiện..."
                      className="vv-input w-full p-2.5"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="vv-btn-primary w-full py-3 font-bold shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Đang gửi...' : 'Tiếp Tục Xác Minh Mã OTP'}
              </button>
            </form>

            {/* Footer */}
            <div className="p-4 bg-[#f5f9f7] border-t border-[#e8f2ed] text-center text-xs text-[#5a6b5c]">
              Đã có tài khoản?{' '}
              <button
                type="button"
                onClick={onSwitchToLogin}
                className="text-[#0d530e] hover:text-[#d49b11] font-bold underline cursor-pointer transition-colors"
              >
                Đăng nhập ngay
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
