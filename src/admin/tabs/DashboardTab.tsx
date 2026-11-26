import React from 'react';
import {
  IndianRupee,
  ShoppingBag,
  UtensilsCrossed,
  CalendarCheck,
  Plus,
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertCircle,
  Rocket,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  OrderRecord,
  Dish,
  AdminReservation,
  CafeSettings,
  formatItemCount,
} from '../../types/cafe';
import { AdminTabId } from '../components/AdminSidebar';

interface DashboardTabProps {
  orders: OrderRecord[];
  dishes: Dish[];
  reservations: AdminReservation[];
  settings: CafeSettings;
  onNavigateTab: (tab: AdminTabId) => void;
  onTriggerAddDish: () => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  orders,
  dishes,
  reservations,
  settings,
  onNavigateTab,
  onTriggerAddDish,
}) => {
  const validOrders = orders.filter((o) => o.status !== 'cancelled');
  const totalRevenue = validOrders.reduce((sum, o) => sum + o.grandTotal, 0);
  const activeOrders = orders.filter((o) => !['delivered', 'cancelled'].includes(o.status));
  const pendingReservations = reservations.filter((r) => r.status === 'pending');

  // Detect Go-Live checklist items
  const dishesNeedingPhotos = dishes.filter((d) => d.needsPhoto || !d.image?.trim());
  const dishesWithPriceOrderWarning = dishes.filter((d) => {
    if (!d.options || d.options.length < 2) return false;
    for (let i = 1; i < d.options.length; i++) {
      if (d.options[i].price < d.options[i - 1].price) return true;
    }
    return false;
  });

  const isDemoContact =
    settings.phone.includes('98000') ||
    settings.whatsappNumber.includes('98000') ||
    settings.email.includes('example');

  const goLiveItems: Array<{
    id: string;
    label: string;
    detail: string;
    done: boolean;
    tab: AdminTabId;
  }> = [
    {
      id: 'contact',
      label: 'Replace demo phone, WhatsApp, email & hours',
      detail: isDemoContact
        ? 'Still using demo contact details in Settings'
        : 'Real contact details configured',
      done: !isDemoContact,
      tab: 'settings',
    },
    {
      id: 'pin',
      label: 'Verify exact cafe pin on map (Tribeni)',
      detail: settings.cafePinVerified
        ? 'Cafe coordinates verified on map'
        : 'Confirm the blue cafe pin at Mitra Super Market',
      done: Boolean(settings.cafePinVerified),
      tab: 'settings',
    },
    {
      id: 'upi',
      label: 'Configure UPI ID & delivery fee tiers',
      detail: settings.upiId?.trim()
        ? `UPI set to ${settings.upiId}`
        : 'Add your cafe UPI ID for QR & app payments',
      done: Boolean(settings.upiId?.trim()),
      tab: 'settings',
    },
    {
      id: 'demo',
      label: 'Disable Demo Mode & replace sample reviews',
      detail: settings.demoMode
        ? 'Sample reviews badge is active while Demo Mode is on'
        : 'Live production mode active',
      done: !settings.demoMode,
      tab: 'settings',
    },
    {
      id: 'photos',
      label: 'Upload real photos for dishes marked "Needs photo"',
      detail:
        dishesNeedingPhotos.length > 0
          ? `${dishesNeedingPhotos.length} ${
              dishesNeedingPhotos.length === 1 ? 'dish' : 'dishes'
            } using 3D poster (${dishesNeedingPhotos.map((d) => d.name).join(', ')})`
          : 'All menu items have verified photos',
      done: dishesNeedingPhotos.length === 0,
      tab: 'menu',
    },
    {
      id: 'prices',
      label: 'Confirm variant price order on menu',
      detail:
        dishesWithPriceOrderWarning.length > 0
          ? `Check ${dishesWithPriceOrderWarning.map((d) => d.name).join(', ')} (e.g. Masala ₹80 → Onion ₹79)`
          : 'All option prices are in ascending order',
      done: dishesWithPriceOrderWarning.length === 0,
      tab: 'menu',
    },
  ];

  const completedChecklist = goLiveItems.filter((item) => item.done).length;
  const checklistPct = Math.round((completedChecklist / goLiveItems.length) * 100);

  // Last 7 days chart data
  const days = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400000);
    const label = d.toLocaleDateString('en-IN', { weekday: 'short' });
    const dayStr = d.toDateString();
    const rev = validOrders
      .filter((o) => new Date(o.createdAt).toDateString() === dayStr)
      .reduce((sum, o) => sum + o.grandTotal, 0);
    return { day: label, revenue: rev };
  });

  const kpis = [
    {
      label: 'Total Revenue',
      value: `₹${totalRevenue.toLocaleString('en-IN')}`,
      sub: `${validOrders.length} ${validOrders.length === 1 ? 'order' : 'orders'}`,
      icon: IndianRupee,
      onClick: () => onNavigateTab('analytics'),
    },
    {
      label: 'Active Orders',
      value: String(activeOrders.length),
      sub: 'Live kitchen queue',
      icon: ShoppingBag,
      onClick: () => onNavigateTab('orders'),
    },
    {
      label: 'Menu Items',
      value: String(dishes.length),
      sub: `${dishes.filter((d) => d.available !== false).length} available`,
      icon: UtensilsCrossed,
      onClick: () => onNavigateTab('menu'),
    },
    {
      label: 'Pending Tables',
      value: String(pendingReservations.length),
      sub: `${reservations.length} ${reservations.length === 1 ? 'booking' : 'bookings'}`,
      icon: CalendarCheck,
      onClick: () => onNavigateTab('reservations'),
    },
  ];

  return (
    <div className="space-y-6 text-left">
      {/* Go-Live Checklist Card */}
      <div className="tch-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-primary-soft border border-primary/25 flex items-center justify-center text-primary shrink-0">
              <Rocket className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serif text-xl font-bold text-ink leading-tight">
                Go-Live Checklist
              </h2>
              <p className="text-xs text-muted">
                Complete these quick checks before sharing {settings.cafeName} with customers.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="font-num text-xs font-bold text-primary">
              {completedChecklist} of {goLiveItems.length} ready ({checklistPct}%)
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-2 rounded-full bg-surface-2 overflow-hidden border border-line">
          <div
            className="h-full bg-primary transition-all duration-500 rounded-full"
            style={{ width: `${checklistPct}%` }}
          />
        </div>

        {/* Checklist Items */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {goLiveItems.map((item) => (
            <div
              key={item.id}
              className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                item.done
                  ? 'bg-mint/8 border-mint/25'
                  : 'bg-surface-2 border-line'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {item.done ? (
                  <CheckCircle2 className="w-4 h-4 text-mint shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ink leading-snug">{item.label}</p>
                  <p className="text-[11px] text-muted truncate mt-0.5">{item.detail}</p>
                </div>
              </div>

              {!item.done && (
                <button
                  type="button"
                  onClick={() => onNavigateTab(item.tab)}
                  className="shrink-0 min-h-[34px] px-3 py-1 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                >
                  Fix
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="tch-card p-4 sm:p-5 text-left space-y-2 hover:border-primary/40 transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] sm:text-xs uppercase tracking-wider text-muted font-semibold">
                  {kpi.label}
                </span>
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-primary-soft border border-primary/20 flex items-center justify-center text-primary shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="font-num text-2xl sm:text-3xl font-bold text-ink">{kpi.value}</div>
              <div className="text-xs text-primary font-semibold flex items-center justify-between gap-1">
                <span className="truncate">{kpi.sub}</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-70 group-hover:translate-x-1 transition-transform shrink-0" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Split: Revenue Chart + Recent Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 tch-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-xl font-bold text-ink">7-Day Revenue Trend</h3>
              <p className="text-xs text-muted">{settings.cafeName} sales across all channels</p>
            </div>
            <button
              type="button"
              onClick={onTriggerAddDish}
              className="min-h-[40px] px-4 py-2 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Dish</span>
            </button>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={days}>
                <XAxis dataKey="day" stroke="#7B6A5E" fontSize={12} />
                <YAxis stroke="#7B6A5E" fontSize={12} />
                <Tooltip
                  formatter={(value: unknown) => [`₹${value ?? 0}`, 'Revenue']}
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--line)',
                    borderRadius: '14px',
                    color: 'var(--ink)',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#B5472A"
                  strokeWidth={2.5}
                  fill="#B5472A"
                  fillOpacity={0.14}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Orders Feed */}
        <div className="lg:col-span-5 tch-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-xl font-bold text-ink">Latest Orders</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="text-xs font-bold text-primary hover:underline cursor-pointer"
            >
              View All →
            </button>
          </div>

          <div className="space-y-2.5">
            {orders.slice(0, 5).map((ord) => {
              const count = ord.items.reduce((s, i) => s + i.quantity, 0);
              return (
                <div
                  key={ord.id}
                  className="p-3 rounded-xl bg-surface-2 border border-line flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-primary">{ord.id}</span>
                      <span className="text-xs font-semibold text-ink truncate">
                        {ord.customerName}
                      </span>
                    </div>
                    <span className="flex items-center gap-1 text-xs font-mono text-muted mt-0.5">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>
                        {formatItemCount(count)} · {ord.status.replace(/_/g, ' ')}
                      </span>
                    </span>
                  </div>
                  <span className="font-num text-sm font-bold text-ink shrink-0">
                    ₹{ord.grandTotal}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
