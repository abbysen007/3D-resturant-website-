import React, { useState, useEffect } from 'react';
import { getSettings, subscribeToDataChanges } from '../services/dataService';

/**
 * Plain Editorial Brand Wordmark (Phase 5):
 * "Triveni" (or "Tribeni" when switched in Admin -> Settings) in Fraunces
 * with "COFFEE HOUZZ" in small spaced caps underneath. No circle badge or gradient.
 */
export const BrandLockup: React.FC<{
  compact?: boolean;
  onDark?: boolean;
  className?: string;
}> = ({ compact = false, onDark = false, className = '' }) => {
  const [brand, setBrand] = useState(() => {
    const s = getSettings();
    const rawFirst = s.cafeName.split(' ')[0] || 'Triveni';
    const displayWord = rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1).toLowerCase();
    return {
      main: displayWord,
      sub: s.logoSub || 'COFFEE HOUZZ',
    };
  });

  useEffect(() => {
    return subscribeToDataChanges(() => {
      const s = getSettings();
      const rawFirst = s.cafeName.split(' ')[0] || 'Triveni';
      const displayWord = rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1).toLowerCase();
      setBrand({
        main: displayWord,
        sub: s.logoSub || 'COFFEE HOUZZ',
      });
    });
  }, []);

  return (
    <div className={`inline-flex flex-col leading-none select-none ${className}`}>
      <span
        className={`font-serif font-semibold tracking-[-0.02em] ${
          compact ? 'text-[22px] sm:text-[25px]' : 'text-[28px] sm:text-[32px]'
        } ${onDark ? 'text-on-dark' : 'text-ink'}`}
      >
        {brand.main}
      </span>
      <span
        className={`font-sans font-semibold uppercase tracking-[0.24em] mt-0.5 ${
          compact ? 'text-[9.5px]' : 'text-[10.5px]'
        } ${onDark ? 'text-on-dark-muted' : 'text-muted'}`}
      >
        {brand.sub}
      </span>
    </div>
  );
};

/**
 * Optional per-dish dietary indicator using Olive (#2F4A3A) / Danger (#C0392B).
 * Never renders unverified claims when settings.pureVeg is false and dish.veg is unset.
 */
export const VegBadge: React.FC<{
  size?: 'sm' | 'md';
  veg?: 'veg' | 'nonveg' | null;
  showLabel?: boolean;
}> = ({ size = 'sm', veg, showLabel = false }) => {
  const [pureVeg, setPureVeg] = useState(() => getSettings().pureVeg);

  useEffect(() => {
    return subscribeToDataChanges(() => {
      setPureVeg(getSettings().pureVeg);
    });
  }, []);

  if (!veg && !pureVeg) return null;

  const isNonVeg = veg === 'nonveg';
  const box = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const dot = size === 'sm' ? 'w-1.5 h-1.5' : 'w-2 h-2';

  return (
    <span
      className="inline-flex items-center gap-1.5"
      title={isNonVeg ? 'Non-Vegetarian' : 'Vegetarian'}
    >
      <span
        className={`${box} rounded-[3px] border flex items-center justify-center shrink-0 ${
          isNonVeg ? 'border-danger' : 'border-olive'
        }`}
      >
        <span className={`${dot} rounded-full ${isNonVeg ? 'bg-danger' : 'bg-olive'}`} />
      </span>
      {showLabel && (
        <span
          className={`text-xs font-semibold uppercase tracking-wider ${
            isNonVeg ? 'text-danger' : 'text-olive'
          }`}
        >
          {isNonVeg ? 'Non-Veg' : 'Pure Veg'}
        </span>
      )}
    </span>
  );
};
