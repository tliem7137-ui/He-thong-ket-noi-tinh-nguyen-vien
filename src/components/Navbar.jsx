import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/useApp';
import { NotificationModal } from './NotificationModal';
import {
  HeartHandshake,
  Bell,
  LogOut,
  User,
  PlusCircle,
  Calendar,
  Award,
  Users,
  Compass,
  FileCheck2,
  CheckCircle,
  Building,
  FolderTree,
  MessageSquare,
  ChevronDown,
  Menu,
  X,
  ClipboardList
} from 'lucide-react';

const navigation = {
  guest: [
    ['home', 'Trang Chủ'],
    ['stories', 'Câu chuyện'],
    ['explore', 'Tìm Kiếm Hoạt Động'],
    ['organizations', 'Đơn Vị Tổ Chức'],
    ['about', 'Quy Trình & Giới Thiệu']
  ],
  volunteer: [
    ['dashboard', 'Tổng Quan', Compass],
    ['explore', 'Tìm Hoạt Động', HeartHandshake],
    ['registrations', 'Đã Đăng Ký', FileCheck2],
    ['calendar', 'Lịch Của Tôi', Calendar],
    ['history', 'Lịch Sử & Giờ Công', Award],
    ['profile', 'Hồ Sơ Cá Nhân', User, true],
    ['feedback', 'Gửi Phản Hồi', MessageSquare, true]
  ],
  coordinator: [
    ['coord_dashboard', 'Điểm Danh Ca', CheckCircle],
    ['coord_adjustments', 'Giờ & Điều Chỉnh', FileCheck2],
    ['coord_volunteer', 'Hồ Sơ TNV', User],
    ['explore', 'Tìm Hoạt Động', HeartHandshake]
  ],
  organization: [
    ['org_dashboard', 'Tổng Quan', Building],
    ['org_activities', 'QL Hoạt Động', FolderTree],
    ['org_registrations', 'Duyệt TNV', Users],
    ['org_attendance', 'Điểm Danh & Giờ Công', CheckCircle],
    ['org_coordinators', 'Điều Phối Viên', Users],
    ['org_profile', 'Thông Tin Tổ Chức', Building, true]
  ],
  admin: [
    ['admin_dashboard', 'Dashboard'],
    ['admin_approvals', 'Phê Duyệt'],
    ['admin_users', 'Người Dùng'],
    ['admin_activities', 'Hoạt Động'],
    ['admin_categories', 'Danh Mục & Vị Trí'],
    ['admin_feedback', 'Đánh Giá & Khiếu Nại'],
    ['admin_broadcast', 'Thông Báo'],
    ['admin_settings', 'Cài Đặt'],
    ['admin_audit_logs', 'Nhật Ký']
  ]
};

export const Navbar = ({ activeTab, setActiveTab, onOpenLogin, onOpenRegister, onOpenCreateActivity }) => {
  const { userRole, currentUser, logout, notifications, syncWithBackend } = useApp();
  const isGuest = userRole === 'guest';
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [mobileMenuRole, setMobileMenuRole] = useState(null);
  const mobileMenuOpen = mobileMenuRole === userRole;
  const navigationItems = navigation[userRole] || navigation.guest;
  const mobileMenuRef = useRef(null);
  const profileDropdownRef = useRef(null);

  useEffect(() => {
    if (!profileDropdownOpen && !mobileMenuOpen) return;
    const handleClickOutside = (e) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target)) setMobileMenuRole(null);
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(e.target)) {
        setProfileDropdownOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setProfileDropdownOpen(false);
        setMobileMenuRole(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileDropdownOpen, mobileMenuOpen]);

  const selectTab = (tab) => {
    setMobileMenuRole(null);
    setProfileDropdownOpen(false);
    setActiveTab(tab);
  };

  const handleLogoClick = () => {
    if (userRole === 'volunteer') selectTab('dashboard');
    else if (userRole === 'organization') selectTab('org_dashboard');
    else if (userRole === 'admin') selectTab('admin_dashboard');
    else if (userRole === 'coordinator') selectTab('coord_dashboard');
    else selectTab('home');
  };

  // Unread notifications
  const userNotifications = notifications.filter((notification) =>
    currentUser?.userId != null && notification.userId === currentUser.userId
  );
  const unreadCount = userNotifications.filter((n) => !n.read).length;

  const navLinkClass = (isActive) =>
    `px-2.5 py-2 rounded-full text-[13px] font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
      isActive
        ? 'bg-[#e8f2ed] text-[#0d530e]'
        : 'text-[#333333] hover:text-[#0d530e] hover:bg-[#f5f9f7]'
    }`;

  const adminNavLinkClass = (isActive) =>
    `px-2.5 py-1.5 rounded-full text-[12px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
      isActive
        ? 'bg-[#0d530e] text-white shadow-xs'
        : 'text-[#333333] hover:text-[#0d530e] hover:bg-[#e8f2ed]'
    }`;

  return (
    <>
      <nav className="bg-white/98 backdrop-blur-md border-b border-[#0d530e]/10 shadow-[0_2px_12px_rgba(13,83,14,0.05)] sticky top-0 z-40 transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-2 min-h-16 lg:min-h-20 py-2">
            {/* Circular Emblem Logo matching Volunteer Vietnam */}
            <button type="button" className="flex items-center gap-2 cursor-pointer group shrink-0 text-left" onClick={handleLogoClick}>
              <div className={`size-10 rounded-full bg-white border-2 border-[#0d530e] flex items-center justify-center text-[#0d530e] shadow-[0_4px_12px_rgba(13,83,14,0.12)] group-hover:bg-[#0d530e] group-hover:text-white transition-colors ${isGuest ? 'max-sm:size-8' : ''}`}>
                <HeartHandshake className="w-5 h-5" />
              </div>
              <div>
                <span className={`text-lg font-bold text-[#0d530e] tracking-tight block leading-none ${isGuest ? 'max-sm:text-base' : ''}`}>
                  V-Connect
                </span>
                <span className={`text-[9.5px] uppercase font-semibold tracking-wider text-[#5a6b5c] mt-1 ${
                  userRole === 'admin' || userRole === 'organization' ? 'hidden 2xl:block' : 'block'
                } ${isGuest ? 'max-sm:hidden lg:max-xl:hidden' : ''}`}>
                  Cổng Kết Nối Tình Nguyện
                </span>
              </div>
            </button>

            <div className="hidden lg:flex flex-wrap items-center justify-center gap-0.5" aria-label="Điều hướng chính">
              {navigationItems.filter(([, , , mobileOnly]) => !mobileOnly).map(([tab, label, Icon]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => selectTab(tab)}
                  aria-current={activeTab === tab ? 'page' : undefined}
                  className={(userRole === 'admin' ? adminNavLinkClass : navLinkClass)(activeTab === tab)}
                >
                  {Icon && <Icon className="w-4 h-4" />}
                  {label}
                </button>
              ))}
            </div>

            {/* Right section */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              {/* Organization Quick Create Button */}
              {userRole === 'organization' && (
                <button
                  onClick={onOpenCreateActivity}
                  className="hidden xl:flex items-center gap-1.5 vv-btn-primary text-xs font-bold px-3.5 py-2 shadow-sm cursor-pointer whitespace-nowrap"
                >
                  <PlusCircle className="w-4 h-4 shrink-0" />
                  <span>Tạo Hoạt Động Mới</span>
                </button>
              )}

              {/* Notification Bell */}
              {userRole !== 'guest' && (
                <button
                  onClick={() => { setNotifModalOpen(true); syncWithBackend(); }}
                  className="relative p-2.5 text-[#437b62] hover:text-[#0d530e] hover:bg-[#e8f2ed] rounded-full transition-colors cursor-pointer"
                  title="Thông báo"
                >
                  <Bell className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-[#eaae1a] text-[10px] font-extrabold text-[#14251c] shadow-xs">
                      {unreadCount}
                    </span>
                  )}
                </button>
              )}

              {/* User Avatar & Dropdown or Pill CTAs */}
              {isGuest ? (
                <div className="flex items-center gap-1 sm:gap-2.5">
                  <button
                    onClick={onOpenLogin}
                    className="vv-btn-outline px-2 py-2 text-xs sm:px-5 sm:text-[13px] lg:px-3 xl:px-5 font-bold tracking-wide whitespace-nowrap cursor-pointer"
                  >
                    Đăng Nhập
                  </button>
                  <button
                    onClick={onOpenRegister}
                    className="vv-btn-primary px-2 py-2.5 text-xs sm:px-5 sm:text-[13px] lg:px-3 xl:px-5 font-bold tracking-wide whitespace-nowrap shadow-sm cursor-pointer"
                  >
                    Đăng Ký
                  </button>
                </div>
              ) : (
                <div className="relative" ref={profileDropdownRef}>
                  <button
                    onClick={() => { setMobileMenuRole(null); setProfileDropdownOpen(!profileDropdownOpen); }}
                    aria-label="Tài khoản"
                    aria-expanded={profileDropdownOpen}
                    className="flex items-center gap-2 p-1.5 pr-3 rounded-full hover:bg-[#f5f9f7] border border-transparent hover:border-[#0d530e]/15 transition-all cursor-pointer"
                  >
                    <img
                      src={currentUser?.avatar || currentUser?.logo || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80'}
                      alt="Avatar"
                      className="w-8 h-8 rounded-full object-cover ring-2 ring-[#0d530e]/35"
                    />
                    <div className="hidden 2xl:block text-left text-xs leading-tight">
                      <div className="font-semibold text-[#1f2d20] max-w-[96px] truncate">
                        {currentUser?.fullName || currentUser?.name || 'Quản Trị Viên'}
                      </div>
                      <div className="text-[10px] text-[#5a6b5c] capitalize">
                        {userRole === 'volunteer'
                          ? 'Tình nguyện viên'
                          : userRole === 'coordinator'
                          ? 'Điều phối viên'
                          : userRole === 'organization'
                          ? 'Đơn vị Tổ chức'
                          : 'Quản trị viên'}
                      </div>
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-[#5a6b5c]" />
                  </button>

                  {/* Profile Dropdown */}
                  {profileDropdownOpen && (
                    <div
                      className="absolute right-0 mt-2 w-60 rounded-2xl bg-white shadow-[0_14px_34px_rgba(13,83,14,0.14)] border border-[#0d530e]/15 py-1.5 z-50 animate-scale-up overflow-hidden"
                      onClick={() => setProfileDropdownOpen(false)}
                    >
                      <div className="px-4 py-3 border-b border-[#e8f2ed] bg-[#f5f9f7]">
                        <div className="text-xs font-bold text-[#0d530e] truncate">
                          {currentUser?.fullName || currentUser?.name}
                        </div>
                        <div className="text-[11px] text-[#5a6b5c] truncate">{currentUser?.email}</div>
                      </div>

                      {userRole === 'volunteer' && (
                        <>
                          <button
                            onClick={() => setActiveTab('profile')}
                            className="w-full text-left px-4 py-2.5 text-xs text-[#1c1c1c] hover:bg-[#f5f9f7] hover:text-[#0d530e] flex items-center gap-2.5 cursor-pointer"
                          >
                            <User className="w-4 h-4 text-[#437b62]" />
                            <span>Hồ Sơ Cá Nhân & Kỹ Năng</span>
                          </button>
                          <button
                            onClick={() => setActiveTab('history')}
                            className="w-full text-left px-4 py-2.5 text-xs text-[#1c1c1c] hover:bg-[#f5f9f7] hover:text-[#0d530e] flex items-center gap-2.5 cursor-pointer"
                          >
                            <Award className="w-4 h-4 text-[#eaae1a]" />
                            <span>Giấy Chứng Nhận ({currentUser?.totalHours || 0}h)</span>
                          </button>
                          <button
                            onClick={() => setActiveTab('feedback')}
                            className="w-full text-left px-4 py-2.5 text-xs text-[#1c1c1c] hover:bg-[#f5f9f7] hover:text-[#0d530e] flex items-center gap-2.5 cursor-pointer"
                          >
                            <MessageSquare className="w-4 h-4 text-[#437b62]" />
                            <span>Gửi Phản Hồi / Khiếu Nại</span>
                          </button>
                        </>
                      )}

                      {userRole === 'organization' && (
                        <>
                          <button
                            onClick={() => setActiveTab('org_profile')}
                            className="w-full text-left px-4 py-2.5 text-xs text-[#1c1c1c] hover:bg-[#f5f9f7] hover:text-[#0d530e] flex items-center gap-2.5 cursor-pointer"
                          >
                            <Building className="w-4 h-4 text-[#437b62]" />
                            <span>Thông Tin Tổ Chức</span>
                          </button>
                          <button
                            onClick={onOpenCreateActivity}
                            className="w-full text-left px-4 py-2.5 text-xs text-[#1c1c1c] hover:bg-[#f5f9f7] hover:text-[#0d530e] flex items-center gap-2.5 cursor-pointer"
                          >
                            <PlusCircle className="w-4 h-4 text-[#0d530e]" />
                            <span>Tạo Hoạt Động Mới</span>
                          </button>
                        </>
                      )}

                      {(userRole === 'coordinator' || userRole === 'admin') && (
                        (userRole === 'coordinator'
                          ? [['coord_dashboard', 'Điểm Danh Ca', CheckCircle], ['coord_volunteer', 'Hồ Sơ TNV', User]]
                          : [['admin_dashboard', 'Dashboard Quản Trị', Compass], ['admin_audit_logs', 'Nhật Ký Hệ Thống', ClipboardList]]
                        ).map(([tab, label, Icon]) => (
                          <button key={tab} type="button" onClick={() => selectTab(tab)} className="w-full text-left px-4 py-2.5 text-xs text-[#1c1c1c] hover:bg-[#f5f9f7] hover:text-[#0d530e] flex items-center gap-2.5 cursor-pointer">
                            <Icon className="w-4 h-4 text-[#437b62]" />
                            {label}
                          </button>
                        ))
                      )}

                      <div className="border-t border-[#e8f2ed] my-1"></div>

                      <button
                        onClick={logout}
                        className="w-full text-left px-4 py-2.5 text-xs text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 font-semibold cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Đăng Xuất</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
              <div className="lg:hidden" ref={mobileMenuRef}>
                <button
                  type="button"
                  aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
                  aria-expanded={mobileMenuOpen}
                  aria-controls="mobile-navigation"
                  onClick={() => {
                    setProfileDropdownOpen(false);
                    setMobileMenuRole(mobileMenuOpen ? null : userRole);
                  }}
                  className="p-2 rounded-full text-[#0d530e] hover:bg-[#e8f2ed] cursor-pointer"
                >
                  {mobileMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
                </button>
                <div id="mobile-navigation" hidden={!mobileMenuOpen} className="absolute inset-x-0 top-full max-h-[70dvh] overflow-y-auto bg-white border-b border-[#0d530e]/15 shadow-lg px-4 py-2" aria-label="Điều hướng di động">
                  {navigationItems.map(([tab, label, Icon]) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => selectTab(tab)}
                      aria-current={activeTab === tab ? 'page' : undefined}
                      className={navLinkClass(activeTab === tab) + ' w-full text-left min-h-10'}
                    >
                      {Icon && <Icon className="w-4 h-4" />}
                      {label}
                    </button>
                  ))}
                  {userRole === 'organization' && (
                    <button type="button" onClick={() => { setMobileMenuRole(null); onOpenCreateActivity(); }} className={navLinkClass(false) + ' w-full text-left min-h-10'}>
                      <PlusCircle className="w-4 h-4" />
                      Tạo Hoạt Động Mới
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Notification Modal */}
      <NotificationModal isOpen={notifModalOpen} onClose={() => setNotifModalOpen(false)} />
    </>
  );
};
