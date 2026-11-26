import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { OrderRecord, Dish, getCartItemUnitPrice } from '../../types/cafe';

interface AnalyticsTabProps {
  orders: OrderRecord[];
  dishes: Dish[];
}

/** Exact 5 distinct brand chart colours (Terracotta Courtyard palette) */
const CHART_COLORS = ['#B5472A', '#2F4A3A', '#D9A441', '#4A6FA5', '#8C6A52'];

export const AnalyticsTab: React.FC<AnalyticsTabProps> = ({ orders, dishes }) => {
  const validOrders = orders.filter((o) => o.status !== 'cancelled');

  // Category revenue breakdown
  const categoryData = useMemo(() => {
    const map: Record<string, number> = {};
    validOrders.forEach((o) => {
      o.items.forEach((item) => {
        const cat = item.dish.category || 'Other';
        map[cat] = (map[cat] || 0) + getCartItemUnitPrice(item) * item.quantity;
      });
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [validOrders]);

  // Top dishes by units sold
  const topDishes = useMemo(() => {
    const map: Record<string, { name: string; sold: number; revenue: number }> = {};
    validOrders.forEach((o) => {
      o.items.forEach((item) => {
        const id = item.dish.id;
        if (!map[id]) {
          map[id] = { name: item.dish.name, sold: 0, revenue: 0 };
        }
        map[id].sold += item.quantity;
        map[id].revenue += getCartItemUnitPrice(item) * item.quantity;
      });
    });
    return Object.values(map)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [validOrders]);

  // Order type distribution
  const orderTypeData = useMemo(() => {
    const counts = { delivery: 0, pickup: 0, 'dine-in': 0 };
    validOrders.forEach((o) => {
      counts[o.orderType] = (counts[o.orderType] || 0) + 1;
    });
    return [
      { name: 'Delivery', value: counts.delivery },
      { name: 'Pickup', value: counts.pickup },
      { name: 'Dine-In', value: counts['dine-in'] },
    ].filter((d) => d.value > 0);
  }, [validOrders]);

  const totalRevenue = validOrders.reduce((s, o) => s + o.grandTotal, 0);
  const avgOrderVal = validOrders.length > 0 ? Math.round(totalRevenue / validOrders.length) : 0;

  return (
    <div className="space-y-6">
      {/* Top KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="tch-card p-5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-muted">
            Total Revenue
          </div>
          <div className="font-mono text-2xl font-bold text-primary mt-1">
            ₹{totalRevenue.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="tch-card p-5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-muted">
            Completed / Active
          </div>
          <div className="font-mono text-2xl font-bold text-ink mt-1">{validOrders.length}</div>
        </div>
        <div className="tch-card p-5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-muted">
            Avg Order Value
          </div>
          <div className="font-mono text-2xl font-bold text-mint mt-1">₹{avgOrderVal}</div>
        </div>
        <div className="tch-card p-5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-muted">
            Active Menu Items
          </div>
          <div className="font-mono text-2xl font-bold text-sky mt-1">
            {dishes.filter((d) => d.available !== false).length} / {dishes.length}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Revenue Bar Chart */}
        <div className="tch-card p-6 space-y-4">
          <div>
            <h3 className="font-serif text-xl font-bold text-ink">Revenue by Category</h3>
            <p className="text-xs text-muted">Live sales split across menu sections</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'var(--muted)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--line)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--muted)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--line)',
                    borderRadius: 14,
                    color: 'var(--ink)',
                    fontSize: 12,
                  }}
                  formatter={(v) => [`₹${v ?? 0}`, 'Revenue']}
                />
                <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                  {categoryData.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Order Type Donut Chart */}
        <div className="tch-card p-6 space-y-4">
          <div>
            <h3 className="font-serif text-xl font-bold text-ink">Orders by Service Mode</h3>
            <p className="text-xs text-muted">Delivery vs Pickup vs Dine-In breakdown</p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={orderTypeData}
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={86}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {orderTypeData.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--line)',
                    borderRadius: 14,
                    color: 'var(--ink)',
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          {/* Clean spaced legend below donut */}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
            {orderTypeData.map((item, idx) => (
              <div key={item.name} className="flex items-center gap-2 text-xs font-mono">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                />
                <span className="text-ink font-semibold">{item.name}</span>
                <span className="text-muted">({item.value})</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Selling Dishes Table */}
      <div className="tch-card p-6 space-y-4">
        <div>
          <h3 className="font-serif text-xl font-bold text-ink">Top Performing Dishes</h3>
          <p className="text-xs text-muted">Ranked by cumulative order revenue</p>
        </div>

        {topDishes.length === 0 ? (
          <p className="text-sm text-muted py-4">No completed order data yet.</p>
        ) : (
          <div className="space-y-3">
            {topDishes.map((dish, idx) => {
              const maxRev = topDishes[0].revenue || 1;
              const pct = Math.round((dish.revenue / maxRev) * 100);
              const color = CHART_COLORS[idx % CHART_COLORS.length];
              return (
                <div key={dish.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-semibold text-ink">
                      {idx + 1}. {dish.name}
                    </span>
                    <span className="text-muted">
                      {dish.sold} sold ·{' '}
                      <strong className="text-ink">₹{dish.revenue.toLocaleString('en-IN')}</strong>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
