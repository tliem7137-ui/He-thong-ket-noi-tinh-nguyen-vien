import React, { useState } from 'react';
import { useApp } from '../context/useApp';
import { applicationStatus, canWithdraw } from '../data/participation';

export const RegistrationActions = ({ registration, activity }) => {
  const { cancelRegistration, supplementRegistration } = useApp();
  const [action, setAction] = useState(null);
  const [motivation, setMotivation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const needsInfo = applicationStatus(registration.status) === 'NEEDS_INFO';
  const mayWithdraw = canWithdraw(registration, activity);

  const submit = async (event) => {
    event.preventDefault();
    if (submitting || (action === 'supplement' && (!needsInfo || !motivation.trim()))) return;
    if (action === 'withdraw' && !mayWithdraw) return;

    setSubmitting(true);
    const result = action === 'supplement'
      ? await supplementRegistration(registration.id, motivation.trim())
      : await cancelRegistration(registration.id);
    if (result?.success) {
      setAction(null);
      setMotivation('');
    }
    setSubmitting(false);
  };

  if (!needsInfo && !mayWithdraw) return null;

  const isSupplement = action === 'supplement';
  const showForm = isSupplement ? needsInfo : action === 'withdraw' && mayWithdraw;

  return (
    <div className="space-y-2 text-xs">
      <div className="flex flex-wrap gap-2">
        {needsInfo && (
          <button type="button" disabled={submitting} onClick={() => setAction('supplement')} className="vv-btn-gold px-3 py-1.5 font-semibold disabled:opacity-50 cursor-pointer">
            Bổ Sung Thông Tin
          </button>
        )}
        {mayWithdraw && (
          <button type="button" disabled={submitting} onClick={() => setAction('withdraw')} className="rounded-full border border-rose-200 px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer">
            Hủy Đăng Ký
          </button>
        )}
      </div>
      {showForm && (
        <form onSubmit={submit} className="space-y-2 rounded-xl border border-[#0d530e]/15 bg-white p-3">
          {isSupplement ? (
            <label className="block font-semibold text-[#1f2d20]">
              Nội dung bổ sung
              <textarea required maxLength={1000} rows={3} value={motivation} onChange={(event) => setMotivation(event.target.value)} className="vv-input mt-1 block w-full p-2 font-normal" />
            </label>
          ) : (
            <p className="font-semibold text-rose-800">Bạn có chắc muốn rút đơn đăng ký hoạt động này?</p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={submitting} onClick={() => setAction(null)} className="vv-btn-outline px-3 py-1.5 font-semibold cursor-pointer">
              {isSupplement ? 'Đóng biểu mẫu' : 'Giữ Đăng Ký'}
            </button>
            <button type="submit" disabled={submitting || (isSupplement && !motivation.trim())} className={(isSupplement ? 'vv-btn-forest' : 'rounded-full bg-rose-700 text-white') + ' px-3 py-1.5 font-semibold disabled:opacity-50 cursor-pointer'}>
              {submitting ? 'Đang gửi...' : isSupplement ? 'Gửi Bổ Sung' : 'Xác Nhận Hủy Đăng Ký'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
