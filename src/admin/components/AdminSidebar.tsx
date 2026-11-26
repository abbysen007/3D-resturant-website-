import React from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  UtensilsCrossed,
  Tags,
  CalendarCheck,
  TicketPercent,
  Users,
  BarChart3,
  Star,
  Mail,
  Settings,
  LogOut,
  X,
  ArrowLeft,
} from 'lucide-react';
import { BrandLockup } from '../../components/Ornaments';

export type AdminTabId =
  | 'dashboard'
  | 'orders'
  | 'menu'
  | 'categories'
  | 'reservations'
  | 'coupons'
  | 'customers'
  | 'analytics'
  | 'reviews'
  | 'subscribers'
  | 'settings';

interface AdminSidebarProps {
  activeTab: AdminTabId;
  onSelectTab: (tab: AdminTabId) => void;
  activeOrdersCount: number;
  pendingReservationsCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onLogout: () => void;
  onExitAdmin: () => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  activeTab,
  onSelectTab,
  activeOrdersCount,
  pendingReservationsCount,
  mobileOpen,
  onCloseMobile,
  onLogout,
  onExitAdmin,
}) => {
  const navItems: Array<{
    id: AdminTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'orders', label: 'Live Orders', icon: ClipboardList, badge: activeOrdersCount },
    { id: 'menu', label: 'Menu & 3D', icon: UtensilsCrossed },
    { id: 'categories', label: 'Categories', icon: Tags },
    {
      id: 'reservations',
      label: 'Reservations',
      icon: CalendarCheck,
      badge: pendingReservationsCount,
    },
    { id: 'coupons', label: 'Offers & Coupons', icon: TicketPercent },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'reviews', label: 'Reviews', icon: Star },
    { id: 'subscribers', label: 'Subscribers', icon: Mail },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const content = (
    <div className="h-full flex flex-col bg-surface border-r border-line text-ink">
      {/* Brand Header */}
      <div className="p-5 border-b border-line flex items-center justify-between">
        <BrandLockup compact />
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden w-8 h-8 rounded-full bg-surface-2 text-ink flex items-center justify-center cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-muted hover:bg-surface-2 hover:text-ink'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full font-num text-[10px] font-bold ${
                    active ? 'bg-accent text-on-accent' : 'bg-primary text-on-primary'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Actions */}
      <div className="p-3 border-t border-line space-y-1.5">
        <button
          type="button"
          onClick={onExitAdmin}
          className="w-full px-3.5 py-2.5 rounded-xl bg-surface-2 border border-line hover:border-primary text-primary text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Public Website</span>
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="w-full px-3.5 py-2.5 rounded-xl border border-danger/35 text-danger hover:bg-danger/10 text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-64 z-40">{content}</aside>

      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-ink/55 backdrop-blur-sm flex"
          onClick={onCloseMobile}
        >
          <div className="w-64 h-full" onClick={(e) => e.stopPropagation()}>
            {content}
          </div>
        </div>
      )}
    </>
  );
};
