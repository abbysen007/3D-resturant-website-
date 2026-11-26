import React from 'react';
import { Clock, CheckCircle2, ChefHat, Bike, Package, XCircle } from 'lucide-react';
import { OrderRecord } from '../types/cafe';
import { formatTime, getStatusCopy } from '../services/orderService';
import { getSettings } from '../services/dataService';

interface ETAHeaderCardProps {
  order: OrderRecord;
}

export const ETAHeaderCard: React.FC<ETAHeaderCardProps> = ({ order }) => {
  const settings = getSettings();
  const copy = getStatusCopy(order.status, order.orderType, settings.cafeName);
  const minsRemaining = Math.max(
    0,
    Math.ceil((order.estimatedDeliveryTime - Date.now()) / 60000)
  );

  const Icon =
    order.status === 'delivered'
      ? CheckCircle2
      : order.status === 'cancelled'
      ? XCircle
      : order.status === 'out_for_delivery'
      ? Bike
      : order.status === 'preparing'
      ? ChefHat
      : Package;

  return (
    <div className="tch-card overflow-hidden">
      <div className="h-1.5 w-full bg-primary" />
      <div className="p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-soft border border-primary/25 font-mono text-xs font-bold uppercase tracking-wider text-primary">
              <Icon className="w-3.5 h-3.5" />
              <span>{copy.badge}</span>
            </span>
            <span className="font-mono text-xs text-muted uppercase tracking-wider font-semibold">
              Order {order.id} · Placed {formatTime(order.createdAt)}
            </span>
          </div>

          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-ink leading-tight">
            {copy.title}
          </h1>
          <p className="text-sm text-muted max-w-xl leading-relaxed">{copy.subtitle}</p>
        </div>

        {/* ETA Pill Box */}
        {order.status !== 'delivered' && order.status !== 'cancelled' && (
          <div className="shrink-0 p-4 sm:p-5 rounded-2xl bg-surface-2 border border-line text-center min-w-[168px]">
            <span className="flex items-center justify-center gap-1 font-mono text-[10px] uppercase tracking-[0.2em] text-primary font-bold">
              <Clock className="w-3 h-3" />
              <span>Estimated Arrival</span>
            </span>
            <div className="mt-1 font-num text-3xl font-bold text-ink">
              {minsRemaining > 0 ? `${minsRemaining} mins` : 'Any moment'}
            </div>
            <span className="block font-mono text-[11px] text-muted mt-0.5">
              By {formatTime(order.estimatedDeliveryTime)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
