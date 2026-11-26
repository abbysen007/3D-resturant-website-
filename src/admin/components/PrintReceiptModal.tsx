import React from 'react';
import { X, Printer } from 'lucide-react';
import {
  OrderRecord,
  CafeSettings,
  formatCartItemName,
  formatItemCount,
  getCartItemUnitPrice,
  formatRupees,
  formatSignedRupees,
} from '../../types/cafe';

interface PrintReceiptModalProps {
  order: OrderRecord;
  settings: CafeSettings;
  onClose: () => void;
}

export const PrintReceiptModal: React.FC<PrintReceiptModalProps> = ({
  order,
  settings,
  onClose,
}) => {
  const totalItems = order.items.reduce((sum, it) => sum + it.quantity, 0);
  const gstPct = order.gstPercent ?? settings.gstPercent ?? 5;

  return (
    <div
      className="fixed inset-0 z-[90] bg-ink/60 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md tch-card p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-xl font-bold text-ink">Kitchen &amp; Guest Receipt</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-surface-2 border border-line text-ink hover:bg-primary hover:text-on-primary flex items-center justify-center cursor-pointer transition-colors"
            aria-label="Close receipt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Crisp Light Paper Thermal Receipt */}
        <div className="p-5 rounded-2xl bg-[#FAF5EC] text-[#2A1B14] font-mono text-xs space-y-3 border border-[#E6D9C6] shadow-inner">
          <div className="text-center border-b border-dashed border-[#2A1B14]/30 pb-3">
            <div className="font-serif text-xl font-bold tracking-wider uppercase text-[#B5472A]">
              {settings.cafeName}
            </div>
            <div className="text-[11px] italic text-[#7B6A5E]">{settings.tagline}</div>
            <div className="text-[11px] text-[#7B6A5E] mt-1">{settings.address}</div>
            <div className="text-[11px] text-[#7B6A5E]">{settings.phone}</div>
          </div>

          <div className="flex justify-between text-[11px]">
            <span>
              Order: <strong>{order.id}</strong> ({formatItemCount(totalItems)})
            </span>
            <span>{new Date(order.createdAt).toLocaleString()}</span>
          </div>
          <div className="text-[11px] space-y-0.5">
            <div>
              Guest: <strong>{order.customerName}</strong> ({order.customerPhone})
            </div>
            <div>
              Type: <strong className="uppercase">{order.orderType}</strong>
              {order.tableNumber ? ` · ${order.tableNumber}` : ''}
              {order.pickupTime ? ` · Pickup ${order.pickupTime}` : ''}
            </div>
            {order.deliveryLocation && <div>Delivering to: {order.deliveryLocation.address}</div>}
          </div>

          <div className="border-y border-dashed border-[#2A1B14]/30 py-2.5 space-y-1.5">
            {order.items.map((item, idx) => {
              const unit = getCartItemUnitPrice(item);
              return (
                <div key={item.key || idx} className="flex justify-between gap-2">
                  <span>
                    {item.quantity}× {formatCartItemName(item)}
                  </span>
                  <span className="font-bold shrink-0">₹{unit * item.quantity}</span>
                </div>
              );
            })}
          </div>

          <div className="space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatRupees(order.subtotal)}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between">
                <span>Discount ({order.couponCode || 'Promo'})</span>
                <span>-{formatRupees(order.discount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>GST ({gstPct}%)</span>
              <span>{formatRupees(order.tax, true)}</span>
            </div>
            {order.orderType === 'delivery' && (
              <div className="flex justify-between">
                <span>Delivery Fee</span>
                <span>
                  {order.deliveryFee === 0 ? 'FREE' : formatRupees(order.deliveryFee)}
                </span>
              </div>
            )}
            {typeof order.roundOff === 'number' && order.roundOff !== 0 && (
              <div className="flex justify-between">
                <span>Round off</span>
                <span>{formatSignedRupees(order.roundOff)}</span>
              </div>
            )}
            <div className="pt-1.5 border-t border-[#2A1B14]/30 flex justify-between text-sm font-bold">
              <span>GRAND TOTAL</span>
              <span>₹{order.grandTotal}</span>
            </div>
          </div>

          <div className="text-center text-[11px] text-[#7B6A5E] pt-2 border-t border-dashed border-[#2A1B14]/25">
            Payment: {order.paymentMethod.toUpperCase()} · Thank you for visiting{' '}
            {settings.cafeName}!
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 rounded-full border border-line text-xs font-semibold text-muted hover:text-ink cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] px-5 py-2 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Receipt</span>
          </button>
        </div>
      </div>
    </div>
  );
};
