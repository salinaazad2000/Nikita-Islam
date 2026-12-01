import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { apiRequest } from './lib/api';
import { AdminModuleKey, NotificationRecord } from './types/admin';
import { AdminLogin } from './components/admin/AdminLogin';
import { AdminLayout } from './components/admin/AdminLayout';
import { DashboardView } from './components/admin/DashboardView';
import { ProductsView } from './components/admin/ProductsView';
import { CategoriesView } from './components/admin/CategoriesView';
import { OrdersView } from './components/admin/OrdersView';
import { CustomersView } from './components/admin/CustomersView';
import { InventoryView } from './components/admin/InventoryView';
import { PaymentsView } from './components/admin/PaymentsView';
import { CouponsView } from './components/admin/CouponsView';
import { ReportsView } from './components/admin/ReportsView';
import { NotificationsView } from './components/admin/NotificationsView';
import { SettingsView } from './components/admin/SettingsView';
import { SecurityView } from './components/admin/SecurityView';
import { NikitaStorefront } from './components/storefront/NikitaStorefront';

const NikitaAppShell: React.FC = () => {
  const { adminUser, loading } = useAuth();
  const [portalMode, setPortalMode] = useState<'admin' | 'storefront'>('admin');
  const [activeModule, setActiveModule] = useState<AdminModuleKey>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);

  const loadNotifications = useCallback(async () => {
    if (!adminUser) return;
    try {
      const rows = await apiRequest<NotificationRecord[]>('/api/notifications');
      setNotifications(rows);
    } catch {
      // Ignore if role does not have notifications permission
    }
  }, [adminUser]);

  useEffect(() => {
    if (adminUser && portalMode === 'admin') {
      loadNotifications();
    }
  }, [adminUser, portalMode, activeModule, loadNotifications]);

  if (portalMode === 'storefront') {
    return <NikitaStorefront onOpenAdmin={() => setPortalMode('admin')} />;
  }

  if (loading && !adminUser) {
    return (
      <div className="min-h-screen nikita-soft-gradient flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-xl nikita-royal-gradient mx-auto flex items-center justify-center shadow-md">
            <span className="font-display text-2xl font-bold text-[#E6C775]">N</span>
          </div>
          <p className="font-display text-2xl font-semibold tracking-[0.2em] text-[#26112C]">
            NIKITA
          </p>
          <p className="text-xs text-[#7A5E87]">Verifying secure admin session...</p>
        </div>
      </div>
    );
  }

  if (!adminUser) {
    return <AdminLogin onOpenStorefront={() => setPortalMode('storefront')} />;
  }

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return <DashboardView onNavigate={setActiveModule} />;
      case 'products':
        return <ProductsView globalSearch={globalSearch} />;
      case 'categories':
        return <CategoriesView />;
      case 'orders':
        return <OrdersView globalSearch={globalSearch} />;
      case 'customers':
        return <CustomersView globalSearch={globalSearch} />;
      case 'inventory':
        return <InventoryView />;
      case 'payments':
        return <PaymentsView />;
      case 'coupons':
        return <CouponsView />;
      case 'reports':
        return <ReportsView />;
      case 'notifications':
        return (
          <NotificationsView
            notifications={notifications}
            onRefresh={loadNotifications}
          />
        );
      case 'settings':
        return <SettingsView />;
      case 'admin_users':
        return <SecurityView mode="admin_users" />;
      case 'roles':
        return <SecurityView mode="roles" />;
      case 'security':
        return <SecurityView mode="security" />;
      default:
        return <DashboardView onNavigate={setActiveModule} />;
    }
  };

  return (
    <AdminLayout
      activeModule={activeModule}
      onSelectModule={setActiveModule}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
      notifications={notifications}
      onRefreshNotifications={loadNotifications}
      onOpenStorefront={() => setPortalMode('storefront')}
    >
      {renderModule()}
    </AdminLayout>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <NikitaAppShell />
    </AuthProvider>
  );
}
