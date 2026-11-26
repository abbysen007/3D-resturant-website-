import React from 'react';
import { useMotionMode } from './MotionPrimitives';

const ITEMS = [
  'SPECIALTY COFFEE',
  'INDIAN STAPLES',
  'SHAKES & SUNDAES',
  'MOCKTAILS',
  'FRESHLY MADE',
  'LIVE 3D & AR MENU',
];

/**
 * Slim 44px espresso ticker strip (Phase 5):
 * Hidden on mobile to keep mobile viewports uncluttered; zero gradients.
 */
export const MarqueeTicker: React.FC = () => {
  const motionMode = useMotionMode();

  return (
    <div
      aria-label="Cafe highlights"
      className="hidden md:flex items-center h-11 w-full bg-dark text-on-dark border-y border-on-dark/10 overflow-hidden select-none"
    >
      <div
        className={`flex items-center whitespace-nowrap ${
          motionMode === 'reduced' ? '' : 'animate-marquee'
        }`}
      >
        {[0, 1].map((dup) => (
          <div key={dup} className="flex items-center shrink-0">
            {ITEMS.map((label, idx) => (
              <span key={`${dup}-${idx}`} className="inline-flex items-center">
                <span className="text-[12px] font-semibold uppercase tracking-[0.18em] text-on-dark/90 px-6">
                  {label}
                </span>
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-primary shrink-0"
                />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};
