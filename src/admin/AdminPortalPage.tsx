import React, { useState, useEffect, useRef } from 'react';
import {
  isAdminAuthenticated,
  logoutAdmin,
  getAdminSession,
} from '../services/authService';
import {
  getDishes,
  saveDish,
  deleteDish,
  toggleDishAvailability,
  getCategories,
  saveCategory,
  deleteCategory,
  getOrders,
  updateOrderStatus,
  getCoupons,
  saveCoupon,
  deleteCoupon,
  getReservations,
  updateReservationStatus,
  deleteReservation,
  getReviews,
  toggleReviewVisibility,
  getSubscribers,
  getSettings,
  saveSettings,
  getCustomers,
  exportAllDataAsJSON,
  importAllDataFromJSON,
  resetAllDemoData,
  subscribeToDataChanges,
} from '../services/dataService';
import {
  Dish,
  CategoryInfo,
  OrderRecord,
  OrderStatus,
  Coupon,
  AdminReservation,
  CustomerReview,
  NewsletterSubscriber,
  CafeSettings,
  CustomerSummary,
} from '../types/cafe';
import { AdminLoginView } from './AdminLoginView';
import { AdminSidebar, AdminTabId } from './components/AdminSidebar';
import { AdminHeader } from './components/AdminHeader';
import { PrintReceiptModal } from './components/PrintReceiptModal';
import { playOrderChime } from './components/SoundChime';

import { DashboardTab } from './tabs/DashboardTab';
import { OrdersTab } from './tabs/OrdersTab';
import { MenuTab } from './tabs/MenuTab';
import { CategoriesTab } from './tabs/CategoriesTab';
import { ReservationsTab } from './tabs/ReservationsTab';
import { CouponsTab } from './tabs/CouponsTab';
import { CustomersTab } from './tabs/CustomersTab';
import { AnalyticsTab } from './tabs/AnalyticsTab';
import { ReviewsTab } from './tabs/ReviewsTab';
import { SubscribersTab } from './tabs/SubscribersTab';
import { SettingsTab } from './tabs/SettingsTab';

interface AdminPortalPageProps {
  onExitAdmin: () => void;
}

export const AdminPortalPage: React.FC<AdminPortalPageProps> = ({ onExitAdmin }) => {
  const [authenticated, setAuthenticated] = useState<boolean>(() => isAdminAuthenticated());
  const [activeTab, setActiveTab] = useState<AdminTabId>('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [dishes, setDishes] = useState<Dish[]>([]);
  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [reservations, setReservations] = useState<AdminReservation[]>([]);
  const [reviews, setReviews] = useState<CustomerReview[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [settings, setSettings] = useState<CafeSettings>(() => getSettings());
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);

  const [printingOrder, setPrintingOrder] = useState<OrderRecord | null>(null);
  const [openAddDishTrigger, setOpenAddDishTrigger] = useState(false);

  const prevOrderCountRef = useRef<number>(0);

  const refreshAllData = () => {
    const nextOrders = getOrders();
    if (prevOrderCountRef.current > 0 && nextOrders.length > prevOrderCountRef.current) {
      playOrderChime();
    }
    prevOrderCountRef.current = nextOrders.length;

    setDishes(getDishes());
    setCategories(getCategories());
    setOrders(nextOrders);
    setCoupons(getCoupons());
    setReservations(getReservations());
    setReviews(getReviews());
    setSubscribers(getSubscribers());
    setSettings(getSettings());
    setCustomers(getCustomers());
  };

  useEffect(() => {
    if (!authenticated) return;
    refreshAllData();
    const unsubscribe = subscribeToDataChanges(() => {
      refreshAllData();
    });
    return unsubscribe;
  }, [authenticated]);

  const handleLogout = () => {
    logoutAdmin();
    setAuthenticated(false);
  };

  const handleExportJSON = () => {
    const json = exportAllDataAsJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `triveni_coffee_houzz_backup_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = (jsonStr: string) => {
    const ok = importAllDataFromJSON(jsonStr);
    if (ok) refreshAllData();
    return ok;
  };

  const handleResetDemo = () => {
    resetAllDemoData();
    refreshAllData();
  };

  if (!authenticated) {
    return (
      <AdminLoginView
        onLoginSuccess={() => setAuthenticated(true)}
        onExit={onExitAdmin}
      />
    );
  }

  const session = getAdminSession();
  const activeOrdersCount = orders.filter(
    (o) => !['delivered', 'cancelled'].includes(o.status)
  ).length;
  const pendingReservationsCount = reservations.filter((r) => r.status === 'pending').length;

  return (
    <div className="min-h-screen bg-bg text-ink flex">
      {/* Sidebar */}
      <AdminSidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setMobileSidebarOpen(false);
        }}
        activeOrdersCount={activeOrdersCount}
        pendingReservationsCount={pendingReservationsCount}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onLogout={handleLogout}
        onExitAdmin={onExitAdmin}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <AdminHeader
          activeTab={activeTab}
          settings={settings}
          onToggleCafeOpen={() => {
            saveSettings({ ...settings, isOpen: !settings.isOpen });
          }}
          onOpenMobileMenu={() => setMobileSidebarOpen(true)}
          onExitAdmin={onExitAdmin}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardTab
              orders={orders}
              dishes={dishes}
              reservations={reservations}
              settings={settings}
              onNavigateTab={setActiveTab}
              onTriggerAddDish={() => {
                setActiveTab('menu');
                setOpenAddDishTrigger(true);
              }}
            />
          )}

          {activeTab === 'orders' && (
            <OrdersTab
              orders={orders}
              onUpdateStatus={(orderId: string, status: OrderStatus) => {
                updateOrderStatus(orderId, status);
              }}
              onPrintReceipt={(ord) => setPrintingOrder(ord)}
            />
          )}

          {activeTab === 'menu' && (
            <MenuTab
              dishes={dishes}
              categories={categories}
              onSaveDish={saveDish}
              onDeleteDish={deleteDish}
              onToggleAvailability={toggleDishAvailability}
              autoOpenAdd={openAddDishTrigger}
              onConsumeAutoOpenAdd={() => setOpenAddDishTrigger(false)}
            />
          )}

          {activeTab === 'categories' && (
            <CategoriesTab
              categories={categories}
              dishes={dishes}
              onSaveCategory={saveCategory}
              onDeleteCategory={deleteCategory}
            />
          )}

          {activeTab === 'reservations' && (
            <ReservationsTab
              reservations={reservations}
              onUpdateStatus={updateReservationStatus}
              onDeleteReservation={deleteReservation}
              settings={settings}
            />
          )}

          {activeTab === 'coupons' && (
            <CouponsTab
              coupons={coupons}
              dishes={dishes}
              settings={settings}
              onSaveCoupon={saveCoupon}
              onDeleteCoupon={deleteCoupon}
              onSaveSettings={saveSettings}
            />
          )}

          {activeTab === 'customers' && <CustomersTab customers={customers} />}

          {activeTab === 'analytics' && <AnalyticsTab orders={orders} dishes={dishes} />}

          {activeTab === 'reviews' && (
            <ReviewsTab reviews={reviews} onToggleVisibility={toggleReviewVisibility} />
          )}

          {activeTab === 'subscribers' && <SubscribersTab subscribers={subscribers} />}

          {activeTab === 'settings' && (
            <SettingsTab
              settings={settings}
              onSaveSettings={saveSettings}
              onExportJSON={handleExportJSON}
              onImportJSON={handleImportJSON}
              onResetDemo={handleResetDemo}
              adminId={session?.adminId || 'triveniadmin'}
            />
          )}
        </main>
      </div>

      {/* Thermal Receipt Print Modal */}
      {printingOrder && (
        <PrintReceiptModal
          order={printingOrder}
          settings={settings}
          onClose={() => setPrintingOrder(null)}
        />
      )}
    </div>
  );
};
