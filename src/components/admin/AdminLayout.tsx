import React, { useState } from 'react';
import {
  LayoutDashboard,
  ShoppingBag,
  FolderKanban,
  ClipboardList,
  Users,
  Boxes,
  CreditCard,
  TicketPercent,
  BarChart3,
  Bell,
  Settings,
  UserCog,
  ShieldCheck,
  FileClock,
  LogOut,
  Search,
  Menu,
  X,
  Store,
  ChevronRight,
  User,
  Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { AdminModuleKey, NotificationRecord } from '../../types/admin';

interface AdminLayoutProps {
  activeModule: AdminModuleKey;
  onSelectModule: (mod: AdminModuleKey) => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  notifications: NotificationRecord[];
  onRefreshNotifications: () => void;
  onOpenStorefront: () => void;
  children: React.ReactNode;
}

interface NavItem {
  key: AdminModuleKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: string;
  section: 'core' | 'commerce' | 'governance';
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: 'dashboard.view', section: 'core' },
  { key: 'products', label: 'Products', icon: ShoppingBag, permission: 'products.manage', section: 'commerce' },
  { key: 'categories', label: 'Categories', icon: FolderKanban, permission: 'categories.manage', section: 'commerce' },
  { key: 'orders', label: 'Orders', icon: ClipboardList, permission: 'orders.view', section: 'commerce' },
  { key: 'customers', label: 'Customers', icon: Users, permission: 'customers.manage', section: 'commerce' },
  { key: 'inventory', label: 'Inventory', icon: Boxes, permission: 'inventory.manage', section: 'commerce' },
  { key: 'payments', label: 'Payments', icon: CreditCard, permission: 'payments.view', section: 'commerce' },
  { key: 'coupons', label: 'Coupons', icon: TicketPercent, permission: 'coupons.manage', section: 'commerce' },
  { key: 'reports', label: 'Reports', icon: BarChart3, permission: 'reports.view', section: 'core' },
  { key: 'notifications', label: 'Notifications', icon: Bell, permission: 'notifications.view', section: 'core' },
  { key: 'settings', label: 'Website Settings', icon: Settings, permission: 'settings.manage', section: 'governance' },
  { key: 'admin_users', label: 'Admin Users', icon: UserCog, permission: 'security.manage', section: 'governance' },
  { key: 'roles', label: 'Roles & Permissions', icon: ShieldCheck, permission: 'security.manage', section: 'governance' },
  { key: 'security', label: 'Security & Activity Logs', icon: FileClock, permission: 'security.manage', section: 'governance' },
];

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  activeModule,
  onSelectModule,
  globalSearch,
  onGlobalSearchChange,
  notifications,
  onRefreshNotifications,
  onOpenStorefront,
  children,
}) => {
  const { adminUser, logout, hasPermission, refreshAdmin } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileName, setProfileName] = useState(adminUser?.fullName ?? '');
  const [profilePhone, setProfilePhone] = useState(adminUser?.phone ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const activeNav = NAV_ITEMS.find((i) => i.key === activeModule);

  const handleOpenProfile = () => {
    setProfileName(adminUser?.fullName ?? '');
    setProfilePhone(adminUser?.phone ?? '');
    setProfileMessage(null);
    setProfileOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMessage(null);
    try {
      await apiRequest('/api/admin/profile', {
        method: 'PATCH',
        body: { fullName: profileName, phone: profilePhone || null },
      });
      await refreshAdmin();
      setProfileMessage('Profile updated successfully.');
    } catch (err) {
      setProfileMessage(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/notifications/mark-all-read', { method: 'POST' });
      onRefreshNotifications();
    } catch {
      // Ignore transient error
    }
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-[#E8DCF2]">
      {/* Brand Lockup */}
      <div className="px-5 py-5 border-b border-[#EFE6F7] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg nikita-royal-gradient flex items-center justify-center shadow-xs shrink-0">
            <span className="font-display text-xl font-bold text-[#E6C775]">N</span>
          </div>
          <div>
            <p className="font-display text-xl font-bold tracking-[0.2em] text-[#26112C] leading-none">
              NIKITA
            </p>
            <p className="text-[10px] uppercase tracking-[0.22em] text-[#9D174D] font-semibold mt-1">
              Luxury Admin
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[#6B5475] hover:bg-[#F6F0FA]"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Menu Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const allowed = hasPermission(item.permission);
          const isActive = activeModule === item.key;

          return (
            <button
              key={item.key}
              type="button"
              disabled={!allowed}
              onClick={() => {
                onSelectModule(item.key);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-[13px] font-medium transition cursor-pointer ${
                isActive
                  ? 'nikita-royal-gradient text-white shadow-xs'
                  : allowed
                    ? 'text-[#4B3456] hover:bg-[#F6F0FA] hover:text-[#9D174D]'
                    : 'text-[#B9A7C2] cursor-not-allowed opacity-60'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#E6C775]' : allowed ? 'text-[#8C6D9B]' : 'text-[#C6B7CE]'
                  }`}
                />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </span>
              {item.key === 'notifications' && unreadCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#9D174D] text-white'
                  }`}
                >
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}

        {/* 15th Mandatory Sidebar Action: Logout */}
        <div className="pt-3 mt-3 border-t border-[#EFE6F7]">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-medium text-rose-700 hover:bg-rose-50 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">Logout</span>
          </button>
        </div>
      </nav>

      {/* Bottom Storefront Link & Role Card */}
      <div className="p-3 border-t border-[#EFE6F7] bg-[#FAF7FC]">
        <button
          type="button"
          onClick={onOpenStorefront}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white border border-[#E8DCF2] hover:border-[#C9A24D] text-xs font-semibold text-[#3B0D44] transition cursor-pointer"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Store className="w-3.5 h-3.5 text-[#9D174D]" />
            Live Storefront
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-[#C9A24D]" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF7FC]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#26112C]/45 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative w-[272px] max-w-[85vw] h-full z-10">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-[#E8DCF2] px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#4B3456] hover:bg-[#F6F0FA]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:block">
              <h1 className="font-display text-2xl font-semibold text-[#26112C] leading-none">
                {activeNav?.label ?? 'Dashboard'}
              </h1>
            </div>
          </div>

          {/* Search Bar */}
          <div className="flex-1 max-w-md hidden md:block">
            <div className="relative">
              <Search className="w-4 h-4 text-[#8C6D9B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Quick search SKU, Order ID, customer..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAF7FC] border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D] focus:bg-white transition text-[#26112C] placeholder:text-[#9A82A6]"
              />
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenStorefront}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8DCF2] hover:border-[#C9A24D] bg-[#FAF7FC] text-xs font-semibold text-[#3B0D44] transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Store className="w-3.5 h-3.5 text-[#9D174D]" />
              Storefront
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative p-2 rounded-lg text-[#4B3456] hover:bg-[#F6F0FA] transition cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#9D174D] text-white text-[10px] font-mono font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl border border-[#E8DCF2] shadow-xl z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#EFE6F7] flex items-center justify-between bg-[#FAF7FC]">
                    <span className="text-xs font-semibold text-[#26112C]">
                      Alerts & Notifications ({unreadCount} unread)
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[11px] font-semibold text-[#9D174D] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#F3ECF8]">
                    {notifications.slice(0, 6).map((n) => (
                      <div
                        key={n.id}
                        className={`px-4 py-3 text-xs ${n.isRead ? 'bg-white' : 'bg-[#FAF5FC]'}`}
                      >
                        <p className="font-semibold text-[#26112C]">{n.title}</p>
                        <p className="text-[#6B5475] mt-0.5 line-clamp-2">{n.message}</p>
                      </div>
                    ))}
                    {notifications.length === 0 && (
                      <p className="p-6 text-center text-xs text-[#8C6D9B]">No notifications yet.</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onSelectModule('notifications');
                    }}
                    className="w-full py-2.5 text-center text-xs font-semibold text-[#9D174D] bg-[#FAF7FC] hover:bg-[#F3E9FA] border-t border-[#EFE6F7] cursor-pointer"
                  >
                    Open Notifications Center
                  </button>
                </div>
              )}
            </div>

            {/* Admin Profile Trigger */}
            <button
              type="button"
              onClick={handleOpenProfile}
              className="flex items-center gap-2.5 pl-2 pr-2.5 py-1 rounded-lg hover:bg-[#F6F0FA] transition cursor-pointer"
            >
              {adminUser?.avatarUrl ? (
                <img
                  src={adminUser.avatarUrl}
                  alt={adminUser.fullName}
                  className="w-8 h-8 rounded-full object-cover border border-[#C9A24D]/50"
                />
              ) : (
                <div className="w-8 h-8 rounded-full nikita-royal-gradient text-white text-xs font-semibold flex items-center justify-center">
                  {(adminUser?.fullName ?? 'A').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-semibold text-[#26112C] max-w-[130px] truncate">
                  {adminUser?.fullName}
                </p>
                <p className="text-[11px] text-[#9D174D] font-medium">{adminUser?.roleName}</p>
              </div>
            </button>
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1520px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Admin Profile & Account Settings Modal */}
      {profileOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#26112C]/50 backdrop-blur-xs no-print">
          <div className="bg-white rounded-2xl border border-[#E8DCF2] w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EFE6F7] flex items-center justify-between nikita-soft-gradient">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-[#9D174D]" />
                <h3 className="font-display text-xl font-semibold text-[#26112C]">
                  Admin Profile & Account
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="p-1 text-[#6B5475] hover:text-[#26112C] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProfile} className="p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-[#FAF7FC] border border-[#E8DCF2] text-xs space-y-1">
                <p className="text-[#6B5475]">
                  Email: <span className="font-semibold text-[#26112C]">{adminUser?.email}</span>
                </p>
                <p className="text-[#6B5475]">
                  Assigned Role:{' '}
                  <span className="font-semibold text-[#9D174D]">{adminUser?.roleName}</span>
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3B0D44] mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3B0D44] mb-1.5">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="+880 17XX-XXXXXX"
                  className="w-full px-3.5 py-2 text-sm border border-[#E8DCF2] rounded-lg focus:outline-none focus:border-[#9D174D]"
                />
              </div>

              {profileMessage && (
                <p className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  {profileMessage}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProfileOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#594364] border border-[#E8DCF2] rounded-lg hover:bg-[#FAF7FC] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 text-xs font-semibold text-white nikita-royal-gradient rounded-lg hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
