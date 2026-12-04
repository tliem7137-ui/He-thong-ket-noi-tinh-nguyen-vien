import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  initialCategories,
  initialLocations,
  initialOrganizations,
  initialActivities,
  initialSystemSettings
} from '../data/initialData';
import { AppContext } from './useApp';
import { enumLabel } from '../data/participation';

const STORAGE_KEYS = {
  CURRENT_USER: 'vconnect_current_user',
  CURRENT_ROLE: 'vconnect_current_role',
  AUTH_TOKEN: 'vconnect_auth_token',
  SESSION_VERSION: 'vconnect_v3_token_session'
};

const getStored = (key, fallback) => {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
};

const setStored = (key, val) => {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore storage quota errors
  }
};

const loadInitialSession = () => {
  try {
    const versionOk = localStorage.getItem(STORAGE_KEYS.SESSION_VERSION);
    if (!versionOk) {
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      localStorage.removeItem(STORAGE_KEYS.CURRENT_ROLE);
      localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
      localStorage.setItem(STORAGE_KEYS.SESSION_VERSION, 'true');
      return { role: 'guest', user: null, token: '' };
    }
    const savedUser = getStored(STORAGE_KEYS.CURRENT_USER, null);
    const savedRole = getStored(STORAGE_KEYS.CURRENT_ROLE, 'guest');
    const savedToken = getStored(STORAGE_KEYS.AUTH_TOKEN, '');
    if (!savedUser || !savedToken || savedRole === 'guest') {
      return { role: 'guest', user: null, token: '' };
    }
    const { avatar: _avatar, logo: _logo, members: _members, ...user } = savedUser;
    return { role: savedRole, user, token: savedToken };
  } catch {
    return { role: 'guest', user: null, token: '' };
  }
};

// API base path (proxied by Vite to http://localhost:5000 in dev)
const API_BASE = '/api';

export const AppProvider = ({ children }) => {
  const [categories, setCategories] = useState(initialCategories);
  const [locations, setLocations] = useState(initialLocations);
  const [organizations, setOrganizations] = useState(() => initialOrganizations
    .filter((org) => org.status === 'active')
    .map(({ id, name, licenseNumber, type, description, email, website, address, status }) =>
      ({ id, name, licenseNumber, type, description, email, website, address, status })));
  const [volunteers, setVolunteers] = useState([]);
  const [activities, setActivities] = useState(() => initialActivities.filter((activity) => activity.approvalStatus === 'approved'));
  const [registrations, setRegistrations] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [volunteerEvaluations, setVolunteerEvaluations] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [settings, setSettings] = useState(initialSystemSettings);
  const [skills, setSkills] = useState([]);
  const [roles, setRoles] = useState([]);
  const [users, setUsers] = useState([]);
  const [organizationMembers, setOrganizationMembers] = useState([]);
  const [hourConfirmations, setHourConfirmations] = useState([]);
  const [attendanceAdjustments, setAttendanceAdjustments] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [backendOnline, setBackendOnline] = useState(false);

  const [initialSession] = useState(loadInitialSession);
  const [userRole, setUserRole] = useState(initialSession.role);
  const [sessionUser, setSessionUser] = useState(initialSession.user);
  const [authToken, setAuthToken] = useState(initialSession.token);
  const sessionToken = useRef(initialSession.token);
  const bootstrapRequest = useRef(null);

  // Derive synced currentUser without cascading setState-in-effect
  const currentUser = useMemo(() => {
    if (!sessionUser) return null;
    if (userRole === 'volunteer' || userRole === 'coordinator') {
      const matched = volunteers.find((v) => v.userId === sessionUser.userId || v.id === sessionUser.id);
      return matched ? { ...sessionUser, ...matched } : sessionUser;
    }
    if (userRole === 'organization') {
      const matched = organizations.find((o) => o.id === sessionUser.id);
      return matched ? { ...sessionUser, ...matched } : sessionUser;
    }
    return sessionUser;
  }, [sessionUser, userRole, volunteers, organizations]);

  const applyBootstrapData = useCallback((data) => {
    setCategories(data.categories ?? initialCategories);
    setLocations(data.locations ?? initialLocations);
    setOrganizations(data.organizations ?? []);
    setVolunteers(data.volunteers ?? []);
    setActivities(data.activities ?? []);
    setRegistrations(data.registrations ?? []);
    setReviews(data.reviews ?? []);
    setVolunteerEvaluations(data.volunteerEvaluations ?? []);
    setNotifications(data.notifications ?? []);
    setFeedbacks(data.feedbacks ?? []);
    setSettings({ ...initialSystemSettings, ...data.settings });
    setSkills(data.skills ?? []);
    setRoles(data.roles ?? []);
    setUsers(data.users ?? []);
    setOrganizationMembers(data.organizationMembers ?? []);
    setHourConfirmations(data.hourConfirmations ?? []);
    setAttendanceAdjustments(data.attendanceAdjustments ?? []);
    setAuditLogs(data.auditLogs ?? []);
  }, []);

  const setSession = useCallback((role, user, token = '') => {
    bootstrapRequest.current?.abort();
    sessionToken.current = token;
    setBackendOnline(false);
    applyBootstrapData({});
    setUserRole(role);
    setSessionUser(user);
    setAuthToken(token);
  }, [applyBootstrapData]);

  // UI helpers: Toasts
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Sync session to localStorage
  useEffect(() => {
    setStored(STORAGE_KEYS.CURRENT_ROLE, userRole);
  }, [userRole]);
  useEffect(() => {
    setStored(STORAGE_KEYS.CURRENT_USER, sessionUser);
  }, [sessionUser]);
  useEffect(() => {
    setStored(STORAGE_KEYS.AUTH_TOKEN, authToken);
  }, [authToken]);

  const apiFetch = useCallback((path, options = {}) => {
    const headers = { ...(options.headers || {}) };
    if (options.body) headers['Content-Type'] = 'application/json';
    if (authToken) headers.Authorization = 'Bearer ' + authToken;
    return fetch(API_BASE + path, { ...options, headers });
  }, [authToken]);

  const syncWithBackend = useCallback(async () => {
    if (authToken !== sessionToken.current) return false;
    bootstrapRequest.current?.abort();
    const request = new AbortController();
    bootstrapRequest.current = request;
    try {
      const res = await apiFetch('/bootstrap', { signal: request.signal });
      if (request.signal.aborted) return true;
      if (res.status === 401 && authToken) {
        setSession('guest', null);
        showToast('Phiên đăng nhập đã thay đổi. Vui lòng đăng nhập lại.', 'info');
        return false;
      }
      if (!res.ok) throw new Error('Bootstrap failed');
      const { success, data } = await res.json();
      if (request.signal.aborted) return true;
      if (!success || !data) throw new Error('Invalid bootstrap response');
      applyBootstrapData(data);
      setBackendOnline(true);
      return true;
    } catch {
      if (request.signal.aborted) return true;
      setBackendOnline(false);
      return false;
    }
  }, [apiFetch, applyBootstrapData, authToken, setSession, showToast]);

  useEffect(() => {
    const refresh = setTimeout(syncWithBackend, 0);
    return () => {
      clearTimeout(refresh);
      bootstrapRequest.current?.abort();
    };
  }, [syncWithBackend]);

  const logout = useCallback(() => {
    setSession('guest', null);
    showToast('Đã đăng xuất khỏi hệ thống', 'info');
  }, [setSession, showToast]);

  // Login handler with Backend API
  const login = async (email, password, expectedRole) => {
    try {
      const endpoint = expectedRole === 'admin' ? `${API_BASE}/auth/admin-login` : `${API_BASE}/auth/login`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, role: expectedRole })
      });
      const data = await res.json();
      if (res.status === 429) {
        return { success: false, errorCode: 'rate_limited', error: 'rate_limited' };
      }
      if (res.ok && data.success) {
        setSession(data.role, data.user, data.token || '');
        showToast(`Đăng nhập thành công! Chào mừng ${data.user.fullName || data.user.name}`, 'success');
        return { success: true };
      }
      const errorCode = data.error || 'invalid_credentials';
      return { success: false, errorCode, error: errorCode };
    } catch {
      return { success: false, errorCode: 'server_unreachable', error: 'Không thể kết nối tới máy chủ.' };
    }
  };

  // Change password for volunteer / organization
  const changePassword = async (oldPassword, newPassword) => {
    try {
      const res = await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: oldPassword, newPassword })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast('Đổi mật khẩu thành công!', 'success');
        return { success: true };
      }
      const errMsg = data.error || 'Không thể đổi mật khẩu.';
      showToast(errMsg, 'error');
      return { success: false, error: errMsg };
    } catch {
      return { success: false, error: 'Lỗi kết nối tới máy chủ.' };
    }
  };

  const pendingActions = useRef(new Set());

  const mutate = async (method, endpoint, body, successMessage) => {
    const action = method + ' ' + endpoint;
    if (pendingActions.current.has(action)) return { success: false };
    pendingActions.current.add(action);
    try {
      const res = await apiFetch(endpoint, { method, body: body === undefined ? undefined : JSON.stringify(body) });
      const data = await res.json().catch(() => null);
      if (authToken !== sessionToken.current) return { success: false };
      if (!res.ok || !data?.success) {
        const error = data?.error || 'Máy chủ không thể hoàn tất thao tác. Vui lòng thử lại.';
        showToast(error, 'error');
        return { success: false, error };
      }
      if (successMessage) showToast(successMessage, 'success');
      if (!(await syncWithBackend())) {
        showToast('Đã lưu thay đổi. Không thể tải dữ liệu mới, hãy tải lại trang để xem kết quả.', 'warning');
      }
      return { success: true, data };
    } catch {
      const error = 'Mất kết nối khi gửi yêu cầu. Hãy kiểm tra dữ liệu trước khi thử lại.';
      showToast(error, 'error');
      return { success: false, error };
    } finally {
      pendingActions.current.delete(action);
    }
  };

  const postAction = (endpoint, body, message) => mutate('POST', endpoint, body, message);
  const putAction = (endpoint, body, message) => mutate('PUT', endpoint, body, message);
  const deleteAction = (endpoint, message) => mutate('DELETE', endpoint, undefined, message);

  const markNotificationAsRead = (id) => postAction('/notifications/' + id + '/read');
  const markAllNotificationsAsRead = () => postAction('/notifications/read-all');

  const createActivity = (data) =>
    postAction('/activities', data, 'Đã gửi chương trình cho Quản trị viên duyệt.');
  const updateActivity = (id, data) =>
    putAction('/activities/' + id, data, 'Đã cập nhật chương trình.');
  const cancelActivity = (id, reason) =>
    postAction('/activities/' + id + '/cancel', { reason }, 'Đã hủy hoạt động và thông báo tới tình nguyện viên.');
  const toggleActivityRecruiting = (id) =>
    postAction('/activities/' + id + '/toggle-recruiting', {}, 'Đã cập nhật trạng thái tuyển.');

  const registerForActivity = (activityId, message = '') => {
    if (!currentUser || !['volunteer', 'coordinator'].includes(userRole)) {
      return { success: false, error: 'Vui lòng đăng nhập bằng tài khoản tình nguyện viên hoặc điều phối viên.' };
    }
    if (!['ACTIVE', 'APPROVED'].includes(currentUser.status?.toUpperCase())) {
      return { success: false, error: 'Tài khoản hiện chưa thể đăng ký tham gia.' };
    }
    return postAction('/registrations', { activityId, message }, 'Đã gửi đăng ký. Ban tổ chức sẽ xét duyệt.');
  };

  const cancelRegistration = (id) => postAction('/registrations/' + id + '/cancel', {}, 'Đã rút đơn đăng ký.');
  const approveRegistration = (id) => postAction('/registrations/' + id + '/approve', {}, 'Đã duyệt đơn đăng ký.');
  const rejectRegistration = (id, reason) =>
    postAction('/registrations/' + id + '/reject', { reason }, 'Đã từ chối đơn và thông báo tới tình nguyện viên.');
  const confirmVolunteerAttendance = (id) =>
    postAction('/registrations/' + id + '/confirm-attendance', {}, 'Đã xác nhận sẽ tham gia.');
  const completeActivity = (id) => postAction('/activities/' + id + '/complete', {}, 'Đã tổng kết chương trình.');

  const submitActivityReview = (activityId, rating, comment) =>
    postAction('/reviews', { activityId, rating, comment }, 'Đã gửi đánh giá của bạn.');
  const submitVolunteerEvaluation = (activityId, volunteerId, rating, feedback) =>
    postAction('/evaluations', { activityId, volunteerId, rating, feedback }, 'Đã gửi đánh giá tình nguyện viên.');
  const submitFeedback = (title, content, targetType = 'system') =>
    postAction('/feedbacks', { title, content, targetType }, 'Đã gửi phản hồi tới Ban Quản trị.');
  const resolveFeedback = (id, adminNote = '') =>
    postAction('/feedbacks/' + id + '/resolve', { adminNote }, 'Đã xử lý phản hồi và thông báo tới người gửi.');

  const approveUser = (id, role) => role === 'volunteer'
    ? updateUserStatus(id, 'ACTIVE')
    : postAction('/organizations/' + id + '/approve', {}, 'Đã phê duyệt tổ chức.');
  const rejectUser = (id, role, reason) => role === 'volunteer'
    ? postAction('/users/' + id + '/status', { status: 'DISABLED', reason }, 'Đã từ chối tài khoản.')
    : postAction('/organizations/' + id + '/reject', { reason }, 'Đã từ chối hồ sơ tổ chức.');
  const toggleUserLock = (id, role) => role === 'volunteer'
    ? updateUserStatus(id, volunteers.find((v) => v.id === id)?.status?.toUpperCase() === 'LOCKED' ? 'ACTIVE' : 'LOCKED')
    : postAction('/organizations/' + id + '/toggle-lock', {}, 'Đã cập nhật trạng thái tổ chức.');
  const deleteUser = (id, role) => deleteAction(
    (role === 'volunteer' ? '/volunteers/' : '/organizations/') + id, 'Đã xóa tài khoản.'
  );

  const approveActivity = (id) => postAction('/activities/' + id + '/approve', {}, 'Đã duyệt và công bố hoạt động.');
  const rejectActivity = (id, reason) =>
    postAction('/activities/' + id + '/reject', { reason }, 'Đã từ chối hoạt động.');
  const requestActivityEdit = (id, reason) =>
    postAction('/activities/' + id + '/request-edit', { reason }, 'Đã gửi yêu cầu chỉnh sửa.');
  const deleteActivityByAdmin = (id) => deleteAction('/activities/' + id, 'Đã gỡ hoạt động.');

  const addCategory = (name, icon, description) =>
    postAction('/categories', { name, description }, 'Đã thêm danh mục.');
  const deleteCategory = (id) => deleteAction('/categories/' + id, 'Đã xóa danh mục.');
  const addLocation = (name, code) => postAction('/locations', { name, code }, 'Đã thêm địa điểm.');
  const deleteLocation = (id) => deleteAction('/locations/' + id, 'Đã xóa địa điểm.');
  const sendSystemBroadcast = (targetGroup, title, message) =>
    postAction('/notifications/broadcast', { targetGroup, title, message }, 'Đã gửi thông báo hệ thống.');
  const sendActivityNotificationToVolunteers = (activityId, title, message) =>
    postAction('/notifications/send-activity', { activityId, title, message }, 'Đã gửi thông báo cho tình nguyện viên.');
  const updateSystemSettings = (data) => putAction('/settings', data, 'Đã lưu cấu hình hệ thống.');
  const updateVolunteerProfile = (id, data) => putAction('/volunteers/' + id, data, 'Đã cập nhật hồ sơ cá nhân.');
  const updateOrgProfile = (id, data) => putAction('/organizations/' + id, data, 'Đã cập nhật thông tin tổ chức.');
  const resetToInitialData = () => postAction('/system/reset', {}, 'Đã khôi phục dữ liệu mẫu.');

  const inviteCoordinator = (payload) =>
    postAction('/organization-members/invite', payload, 'Đã gửi lời mời làm Điều phối viên!');

  const requestCoordinatorRole = (payload) =>
    postAction('/organization-members/request', payload, 'Đã gửi đơn xin làm Điều phối viên tới tổ chức!');

  const respondCoordinatorMember = (memberId, accept) =>
    postAction(
      `/organization-members/${memberId}/respond`,
      { accept },
      accept ? 'Đã chấp nhận vai trò Điều phối viên!' : 'Đã từ chối yêu cầu.'
    );

  const removeCoordinator = (memberId) =>
    postAction(`/organization-members/${memberId}/remove`, {}, 'Đã gỡ điều phối viên và gửi thông báo.');

  const publishActivity = (id) => postAction(`/activities/${id}/publish`, {}, 'Đã công bố chương trình (OPEN)!');
  const startActivity = (id) => postAction(`/activities/${id}/start`, {}, 'Chương trình đã chuyển sang Đang diễn ra (ONGOING)!');

  const markShiftAttendance = (payload) =>
    postAction('/attendance/mark', payload, 'Đã ghi nhận điểm danh theo ca!');

  const requestAttendanceAdjustment = (payload) =>
    postAction('/attendance-adjustments', payload, 'Đã gửi đề xuất điều chỉnh điểm danh tới Tổ chức!');

  const decideAttendanceAdjustment = (adjId, decision, decisionReason) =>
    postAction(`/attendance-adjustments/${adjId}/decide`, { decision, decisionReason }, 'Đã xử lý đề xuất điều chỉnh điểm danh!');

  const decideHourConfirmation = (confId, decision, confirmedMinutes, reason) =>
    postAction(
      `/hour-confirmations/${confId}/decide`,
      { decision, confirmedMinutes, reason },
      decision === 'CONFIRMED' ? 'Đã xác nhận giờ tình nguyện!' : 'Đã từ chối đề xuất giờ!'
    );

  const requestRegistrationInfo = (regId, reason) =>
    postAction(`/registrations/${regId}/request-info`, { reason }, 'Đã gửi yêu cầu bổ sung thông tin cho TNV!');

  const supplementRegistration = (regId, motivation) =>
    postAction(`/registrations/${regId}/supplement`, { motivation }, 'Đã gửi thông tin bổ sung. Đơn đang chờ xét duyệt.');

  const updateUserStatus = (userId, status) =>
    postAction(`/users/${userId}/status`, { status }, `Đã cập nhật trạng thái tài khoản: ${enumLabel(status)}`);

  const updateUserRole = (userId, roleCode) =>
    postAction(`/users/${userId}/role`, { roleCode }, `Đã gán vai trò mới: ${enumLabel(roleCode)}`);

  const addSkill = (name, description) =>
    postAction('/skills', { name, description }, `Đã thêm kỹ năng "${name}"!`);

  return (
    <AppContext.Provider
      value={{
        categories,
        locations,
        organizations,
        volunteers,
        activities,
        registrations,
        reviews,
        volunteerEvaluations,
        notifications,
        feedbacks,
        settings,
        skills,
        roles,
        users,
        organizationMembers,
        hourConfirmations,
        attendanceAdjustments,
        auditLogs,
        userRole,
        currentUser,
        toasts,
        backendOnline,

        setSession,
        syncWithBackend,
        login,
        logout,
        changePassword,
        showToast,
        removeToast,
        markNotificationAsRead,
        markAllNotificationsAsRead,

        createActivity,
        updateActivity,
        cancelActivity,
        toggleActivityRecruiting,
        publishActivity,
        startActivity,

        registerForActivity,
        cancelRegistration,
        approveRegistration,
        rejectRegistration,
        requestRegistrationInfo,
        supplementRegistration,
        confirmVolunteerAttendance,

        markShiftAttendance,
        requestAttendanceAdjustment,
        decideAttendanceAdjustment,
        decideHourConfirmation,
        completeActivity,

        inviteCoordinator,
        requestCoordinatorRole,
        respondCoordinatorMember,
        removeCoordinator,
        updateUserStatus,
        updateUserRole,
        addSkill,

        submitActivityReview,
        submitVolunteerEvaluation,
        submitFeedback,
        resolveFeedback,

        approveUser,
        rejectUser,
        toggleUserLock,
        deleteUser,
        approveActivity,
        rejectActivity,
        requestActivityEdit,
        deleteActivityByAdmin,
        addCategory,
        deleteCategory,
        addLocation,
        deleteLocation,
        sendSystemBroadcast,
        sendActivityNotificationToVolunteers,
        updateSystemSettings,

        updateVolunteerProfile,
        updateOrgProfile,
        resetToInitialData
      }}
    >
      {children}
    </AppContext.Provider>
  );
};
