import React, { useState, useEffect } from 'react';
import { Ticket, Sparkles, Copy, Plus } from 'lucide-react';
import { Dish, DishOption, CafeSettings } from '../types/cafe';
import {
  getDishes,
  getSettings,
  subscribeToDataChanges,
} from '../services/dataService';
import { resolveFeaturedPairing } from '../config/cafeConfig';
import { triggerFlyToCart, SafeReveal } from './MotionPrimitives';

interface PromoBannersProps {
  onAddToCart: (dish: Dish, selectedOption?: DishOption) => void;
  onShowToast: (msg: string) => void;
}

export const PromoBanners: React.FC<PromoBannersProps> = ({
  onAddToCart,
  onShowToast,
}) => {
  const [settings, setSettings] = useState<CafeSettings>(() => getSettings());
  const [dishes, setDishes] = useState<Dish[]>(() => getDishes());

  useEffect(() => {
    return subscribeToDataChanges(() => {
      setSettings(getSettings());
      setDishes(getDishes());
    });
  }, []);

  const brandWord = settings.cafeName.split(' ')[0] || 'Triveni';
  const pairing = settings.featuredPairing;
  const resolved = resolveFeaturedPairing(pairing, dishes);

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    onShowToast(`Promo code ${code} copied — apply it in your cart.`);
  };

  const handleAddPairing = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (resolved.resolvedItems.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    triggerFlyToCart({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      label: pairing.title,
    });
    resolved.resolvedItems.forEach(({ dish, option }) => {
      onAddToCart(dish, option);
    });
    onShowToast(`Added ${resolved.labelSummary} (₹${resolved.totalPrice}) to your bag.`);
  };

  return (
    <section
      id="offers"
      data-section-bg="sand"
      className="bg-sand py-12 md:py-[72px] px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Welcome Offer */}
        <SafeReveal className="h-full">
          <div className="tch-card p-7 sm:p-9 h-full flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sand border border-line text-[12px] font-semibold uppercase tracking-[0.12em] text-ink">
                <Ticket className="w-3.5 h-3.5 text-primary" />
                <span>Welcome Offer</span>
              </span>

              <h3 className="font-serif text-3xl sm:text-4xl font-semibold text-ink leading-[1.1]">
                10% off your first order at{' '}
                <span className="italic font-medium text-primary">{brandWord}</span>
              </h3>

              <p className="text-[15px] sm:text-[16px] text-muted max-w-md leading-relaxed">
                Apply code <strong className="font-semibold text-ink">TRIVENI10</strong> at
                checkout on orders above ₹200 — valid across staples, shakes, desserts, and
                mocktails.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => handleCopyCode('TRIVENI10')}
                className="tch-btn-primary"
              >
                <Copy className="w-4 h-4" />
                <span>Copy TRIVENI10</span>
              </button>
              <span className="text-[14px] text-muted tabular-nums">
                Also try: <strong className="text-ink font-semibold">HOUZZ50</strong> (₹50 off
                ₹350+)
              </span>
            </div>
          </div>
        </SafeReveal>

        {/* Card 2: Data-Driven Featured Pairing (Solid Dark Espresso, No Gradients) */}
        <SafeReveal delay={0.05} className="h-full">
          <div
            data-pairing-price={resolved.totalPrice}
            className="rounded-[20px] bg-dark text-on-dark border border-on-dark/12 p-7 sm:p-9 h-full flex flex-col justify-between gap-6 shadow-sm"
          >
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-honey text-ink text-[12px] font-semibold uppercase tracking-[0.12em]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{pairing.badge || 'Houzz Favourite Pairing'}</span>
              </span>

              <h3 className="font-serif text-3xl sm:text-4xl font-semibold text-on-dark leading-[1.1]">
                {pairing.title || resolved.labelSummary}
              </h3>

              <p className="text-[15px] sm:text-[16px] text-on-dark-muted max-w-md leading-relaxed">
                {pairing.description}
              </p>

              {resolved.resolvedItems.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {resolved.resolvedItems.map((item, i) => (
                    <span
                      key={`${item.dish.id}-${i}`}
                      className="px-3 py-1 rounded-full bg-dark-2 border border-on-dark/18 text-[13px] font-semibold tabular-nums text-on-dark"
                    >
                      {item.displayName} · ₹{item.unitPrice}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleAddPairing}
                className="tch-btn-primary"
              >
                <Plus className="w-4 h-4" />
                <span className="tabular-nums">Add Pairing · ₹{resolved.totalPrice}</span>
              </button>
            </div>
          </div>
        </SafeReveal>
      </div>
    </section>
  );
};
