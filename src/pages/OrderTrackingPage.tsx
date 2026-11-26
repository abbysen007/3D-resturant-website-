import React, { useState, useEffect } from 'react';
import { ArrowLeft, RotateCcw, Search, PackageX } from 'lucide-react';
import { OrderRecord } from '../types/cafe';
import { getOrderById } from '../services/orderService';
import { getSettings, subscribeToDataChanges } from '../services/dataService';
import { ETAHeaderCard } from '../components/ETAHeaderCard';
import { OrderTimeline } from '../components/OrderTimeline';
import { LiveDeliveryMap } from '../components/LiveDeliveryMap';
import { DeliveryPartnerCard } from '../components/DeliveryPartnerCard';
import { OrderSummaryCard } from '../components/OrderSummaryCard';
import { RatingReviewCard } from '../components/RatingReviewCard';

interface OrderTrackingPageProps {
  orderId: string;
  onBackToHome: () => void;
  onReorder: (order: OrderRecord) => void;
  onOpenOrderLookup: () => void;
}

export const OrderTrackingPage: React.FC<OrderTrackingPageProps> = ({
  orderId,
  onBackToHome,
  onReorder,
  onOpenOrderLookup,
}) => {
  const [order, setOrder] = useState<OrderRecord | null>(() => getOrderById(orderId));
  const [cafeName, setCafeName] = useState(() => getSettings().cafeName);

  useEffect(() => {
    setOrder(getOrderById(orderId));
    setCafeName(getSettings().cafeName);
    const unsubscribe = subscribeToDataChanges(() => {
      setOrder(getOrderById(orderId));
      setCafeName(getSettings().cafeName);
    });
    return unsubscribe;
  }, [orderId]);

  if (!order) {
    return (
      <section className="min-h-[80vh] pt-32 pb-20 px-4 flex items-center justify-center bg-bg">
        <div className="max-w-md w-full tch-card p-8 text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-full bg-primary-soft border border-primary/25 flex items-center justify-center text-primary">
            <PackageX className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-serif text-3xl font-bold text-ink">Order Not Found</h1>
            <p className="text-sm text-muted">
              We couldn&apos;t locate Order <strong className="text-primary">{orderId}</strong>.
              Please check the order ID or search by phone number.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenOrderLookup}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Lookup Order</span>
            </button>
            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[44px] px-5 py-2.5 rounded-full border-2 border-primary text-primary hover:bg-primary-soft font-bold text-xs uppercase tracking-wider cursor-pointer transition-colors"
            >
              Back to Menu
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="min-h-screen pt-28 pb-20 px-4 sm:px-6 lg:px-8 bg-bg">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-surface border border-line text-xs font-bold uppercase tracking-wider text-ink hover:border-primary hover:text-primary transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {cafeName}</span>
          </button>

          <button
            type="button"
            onClick={() => onReorder(order)}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer shadow-md"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reorder Items</span>
          </button>
        </div>

        {/* ETA Header */}
        <ETAHeaderCard order={order} />

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            {order.orderType === 'delivery' && <LiveDeliveryMap order={order} />}
            {order.deliveryPartner && (
              <DeliveryPartnerCard partner={order.deliveryPartner} orderId={order.id} />
            )}
            <OrderTimeline order={order} />
            {order.status === 'delivered' && (
              <RatingReviewCard order={order} onRated={setOrder} />
            )}
          </div>

          <div className="lg:col-span-5">
            <OrderSummaryCard order={order} />
          </div>
        </div>
      </div>
    </section>
  );
};
