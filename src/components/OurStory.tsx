import React, { useState, useEffect } from 'react';
import { MapPin, Clock, Sparkles } from 'lucide-react';
import { Dish, CafeSettings } from '../types/cafe';
import { getDishes, getSettings, subscribeToDataChanges } from '../services/dataService';
import { DishCollage } from './DishImage';
import { WordRevealHeading, CountUpNumber } from './MotionPrimitives';

export const OurStory: React.FC = () => {
  const [settings, setSettings] = useState<CafeSettings>(() => getSettings());
  const [dishes, setDishes] = useState<Dish[]>(() => getDishes());

  useEffect(() => {
    return subscribeToDataChanges(() => {
      setSettings(getSettings());
      setDishes(getDishes());
    });
  }, []);

  const storyDishes = [
    dishes.find((d) => d.id === 'cold-coffee-with-ice-cream') || dishes[0],
    dishes.find((d) => d.id === 'naan') || dishes[1],
    dishes.find((d) => d.id === 'tribeni-special') || dishes[2],
  ].filter(Boolean) as Dish[];

  return (
    <section
      id="story"
      data-section-bg="canvas"
      className="bg-canvas py-12 md:py-[72px] px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left: 3-Dish 3D-Render Staggered Collage (ZERO stock photos) */}
        <div className="lg:col-span-6">
          <DishCollage dishes={storyDishes} variant="story" />
        </div>

        {/* Right: Editorial Story Copy */}
        <div className="lg:col-span-6 space-y-5">
          <span className="tch-eyebrow text-primary">Our Story</span>

          <WordRevealHeading
            prefix="A neighbourhood table"
            accent="in Tribeni"
            align="left"
          />

          <p className="text-[16px] sm:text-[17px] text-muted leading-relaxed">
            At <strong className="text-ink font-semibold">{settings.cafeName}</strong>, every
            visit begins with unhurried warmth — from hot tandoor-style rotis, flaky naans, and
            stuffed kulchas straight off the griddle to chilled shakes, layered house desserts,
            and refreshing non-alcoholic cocktails.
          </p>

          <p className="text-[16px] sm:text-[17px] text-muted leading-relaxed">
            Whether you are catching up over a tall Cold Coffee with Ice Cream or sharing a
            family dinner at Mitra Super Market on Dr. B.C. Road, every single dish is made to
            order and previewable in 3D &amp; AR right at your table.
          </p>

          {/* Key Highlights Grid */}
          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="tch-card p-4 text-center">
              <div className="font-num font-bold text-2xl sm:text-3xl text-primary">
                <CountUpNumber value={dishes.length} />
              </div>
              <div className="mt-1 text-[13px] font-medium text-muted">Menu Dishes</div>
            </div>

            <div className="tch-card p-4 text-center">
              <div className="font-num font-bold text-2xl sm:text-3xl text-primary">100%</div>
              <div className="mt-1 text-[13px] font-medium text-muted">Made to Order</div>
            </div>

            <div className="tch-card p-4 text-center">
              <div className="font-num font-bold text-2xl sm:text-3xl text-primary">
                <CountUpNumber value={settings.deliveryRadiusKm} suffix=" km" />
              </div>
              <div className="mt-1 text-[13px] font-medium text-muted">Delivery Radius</div>
            </div>
          </div>

          {/* Location & Freshness Callout */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-3 text-[14px] text-muted">
            <span className="inline-flex items-center gap-2 text-ink font-medium">
              <MapPin className="w-4 h-4 text-primary shrink-0" />
              <span>Tribeni, Chinsurah · 712503</span>
            </span>
            <span className="hidden sm:inline text-line">|</span>
            <span className="inline-flex items-center gap-2 text-ink font-medium">
              <Clock className="w-4 h-4 text-olive shrink-0" />
              <span>Fresh daily · Dine-in, Pickup &amp; Delivery</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
