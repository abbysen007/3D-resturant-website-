import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Search, Package, ArrowRight, Clock } from 'lucide-react';
import {
  getOrderById,
  getOrdersByPhone,
  getAllOrders,
  formatTime,
} from '../services/orderService';
import { getSettings } from '../services/dataService';
import { OrderRecord } from '../types/cafe';
import { MOTION_SPRINGS } from '../config/motionTokens';
import { useMotionMode } from './MotionPrimitives';

interface OrderLookupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTrackOrder: (orderId: string) => void;
}

export const OrderLookupModal: React.FC<OrderLookupModalProps> = ({
  isOpen,
  onClose,
  onTrackOrder,
}) => {
  const motionMode = useMotionMode();
  const settings = getSettings();
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<OrderRecord[]>([]);

  const recentOrders = getAllOrders().slice(0, 3);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMatches([]);

    const cleaned = query.trim();
    if (!cleaned) return;

    const exact = getOrderById(cleaned);
    if (exact) {
      onTrackOrder(exact.id);
      return;
    }

    const byPhone = getOrdersByPhone(cleaned);
    if (byPhone.length === 1) {
      onTrackOrder(byPhone[0].id);
      return;
    }
    if (byPhone.length > 1) {
      setMatches(byPhone);
      return;
    }

    setError(
      `No order found for "${cleaned}". Try an Order ID like TCH-1012 or your phone number.`
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4 bg-ink/55 backdrop-blur-md"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Track Your Order"
        >
          <motion.div
            initial={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.97 }}
            transition={MOTION_SPRINGS.gentle}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-surface border border-line p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-primary-soft border border-primary/20 flex items-center justify-center text-primary">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-serif text-2xl font-bold text-ink leading-none">
                    Track Your Order
                  </h2>
                  <p className="text-[11px] font-mono uppercase tracking-widest text-primary font-bold mt-1">
                    {settings.cafeName}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-10 h-10 rounded-full bg-surface-2 border border-line text-ink hover:bg-primary hover:text-on-primary hover:border-primary flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSearch} className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-muted absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Order ID (e.g. TCH-1012) or Phone"
                  className="w-full min-h-[50px] pl-11 pr-4 py-3 rounded-full bg-surface-2 border border-line text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-primary"
                />
              </div>

              {error && <p className="text-xs text-danger px-1 font-medium">{error}</p>}

              <button
                type="submit"
                className="w-full min-h-[50px] py-3 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow-md transition-colors"
              >
                <span>Find Order</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Phone Matches */}
            {matches.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-line">
                <span className="block font-mono text-[11px] uppercase tracking-wider text-primary font-bold">
                  Matching Orders
                </span>
                {matches.map((ord) => (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => onTrackOrder(ord.id)}
                    className="w-full p-3 rounded-2xl bg-surface-2 border border-line hover:border-primary text-left flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <div>
                      <span className="font-mono font-bold text-sm text-primary">{ord.id}</span>
                      <span className="block text-xs text-muted">
                        {ord.customerName} · ₹{ord.grandTotal}
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-primary" />
                  </button>
                ))}
              </div>
            )}

            {/* Recent Orders Quick Jump */}
            {recentOrders.length > 0 && matches.length === 0 && (
              <div className="space-y-2 pt-3 border-t border-line">
                <span className="block font-mono text-[11px] uppercase tracking-wider text-muted font-semibold">
                  Recent Active Orders
                </span>
                <div className="space-y-2">
                  {recentOrders.map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => onTrackOrder(ord.id)}
                      className="w-full p-2.5 rounded-xl bg-surface-2 border border-line hover:border-primary/50 text-left flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <div>
                        <span className="font-mono font-bold text-xs text-primary">{ord.id}</span>
                        <span className="ml-2 text-xs font-semibold text-ink">
                          {ord.customerName}
                        </span>
                        <span className="flex items-center gap-1 text-[11px] text-muted mt-0.5 font-mono">
                          <Clock className="w-3 h-3" />
                          {formatTime(ord.createdAt)} · ₹{ord.grandTotal}
                        </span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-primary-soft border border-primary/25 text-[10px] font-mono font-bold uppercase text-primary">
                        {ord.status.replace(/_/g, ' ')}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
