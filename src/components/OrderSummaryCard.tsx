import React from 'react';
import { Receipt, CreditCard, MapPin, UtensilsCrossed, Store, ExternalLink } from 'lucide-react';
import {
  OrderRecord,
  formatCartItemName,
  formatItemCount,
  getCartItemUnitPrice,
  formatRupees,
  formatSignedRupees,
} from '../types/cafe';
import { getSettings } from '../services/dataService';
import { buildGoogleMapsPinUrl } from '../services/orderService';
import { DishImage } from './DishImage';

interface OrderSummaryCardProps {
  order: OrderRecord;
}

export const OrderSummaryCard: React.FC<OrderSummaryCardProps> = ({ order }) => {
  const settings = getSettings();
  const totalCount = order.items.reduce((sum, it) => sum + it.quantity, 0);
  const gstPct = order.gstPercent ?? settings.gstPercent ?? 5;

  return (
    <div className="tch-card p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between border-b border-line pb-3.5 gap-2">
        <div className="flex items-center gap-2">
          <Receipt className="w-4 h-4 text-primary" />
          <h3 className="font-serif text-xl font-bold text-ink">
            Order Summary ({formatItemCount(totalCount)})
          </h3>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-primary-soft border border-primary/25 font-mono text-xs font-bold text-primary shrink-0">
          {order.id}
        </span>
      </div>

      {/* Items List */}
      <div className="space-y-3">
        {order.items.map((item, idx) => {
          const unitPrice = getCartItemUnitPrice(item);
          return (
            <div
              key={item.key || `${item.dish.id}-${idx}`}
              className="flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-line bg-bg-alt">
                  <DishImage
                    dishId={item.dish.id}
                    dishName={item.dish.name}
                    category={item.dish.category}
                    src={item.dish.image}
                    alt={item.dish.imageMeta?.alt || item.dish.imageAlt || item.dish.name}
                    focalPoint={item.dish.focalPoint}
                    sizes="56px"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink leading-snug">
                    {formatCartItemName(item)}
                  </p>
                  <p className="text-xs font-num text-muted">
                    {item.quantity} × ₹{unitPrice}
                  </p>
                </div>
              </div>
              <span className="font-num text-sm font-bold text-primary shrink-0">
                ₹{unitPrice * item.quantity}
              </span>
            </div>
          );
        })}
      </div>

      {/* Full Integer-Paise Price Breakdown */}
      <div className="pt-4 border-t border-line space-y-2 text-xs font-num">
        <div className="flex justify-between text-muted">
          <span>Subtotal</span>
          <span className="text-ink font-medium">{formatRupees(order.subtotal)}</span>
        </div>
        {order.discount > 0 && (
          <div className="flex justify-between text-mint font-medium">
            <span>Discount {order.couponCode ? `(${order.couponCode})` : ''}</span>
            <span>-{formatRupees(order.discount)}</span>
          </div>
        )}
        <div className="flex justify-between text-muted">
          <span>GST ({gstPct}%)</span>
          <span className="text-ink font-medium">{formatRupees(order.tax, true)}</span>
        </div>
        {order.orderType === 'delivery' && (
          <div className="flex justify-between text-muted">
            <span>Delivery Fee</span>
            <span className="text-ink font-medium">
              {order.deliveryFee === 0 ? 'FREE' : formatRupees(order.deliveryFee)}
            </span>
          </div>
        )}
        {typeof order.roundOff === 'number' && order.roundOff !== 0 && (
          <div className="flex justify-between text-muted">
            <span>Round off</span>
            <span className="text-ink font-medium">{formatSignedRupees(order.roundOff)}</span>
          </div>
        )}
        <div className="pt-2.5 border-t border-line flex justify-between text-base font-bold text-ink">
          <span>Grand Total</span>
          <span className="text-primary">₹{order.grandTotal}</span>
        </div>
      </div>

      {/* Meta Footer */}
      <div className="pt-3 border-t border-line space-y-2 text-xs text-muted">
        <div className="flex items-center gap-2">
          <CreditCard className="w-3.5 h-3.5 text-primary shrink-0" />
          <span>
            Payment: <strong className="text-ink uppercase">{order.paymentMethod}</strong>
          </span>
        </div>

        {order.orderType === 'delivery' && order.deliveryLocation && (
          <div className="space-y-1.5">
            <div className="flex items-start gap-2">
              <MapPin className="w-3.5 h-3.5 text-sky shrink-0 mt-0.5" />
              <span>Delivering to {order.deliveryLocation.address}</span>
            </div>
            <a
              href={
                order.deliveryLocation.mapsUrl ||
                buildGoogleMapsPinUrl(order.deliveryLocation.lat, order.deliveryLocation.lng)
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sky hover:underline font-semibold"
            >
              <ExternalLink className="w-3 h-3" />
              <span>View delivery pin on Google Maps</span>
            </a>
          </div>
        )}

        {order.orderType === 'dine-in' && order.tableNumber && (
          <div className="flex items-center gap-2">
            <UtensilsCrossed className="w-3.5 h-3.5 text-primary shrink-0" />
            <span>Dine-in · {order.tableNumber}</span>
          </div>
        )}

        {order.orderType === 'pickup' && (
          <div className="flex items-start gap-2">
            <Store className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
            <span>
              Pickup {order.pickupTime ? `(${order.pickupTime}) ` : ''}at {settings.address}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
