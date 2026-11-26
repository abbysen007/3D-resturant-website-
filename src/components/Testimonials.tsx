import React, { useState, useEffect } from 'react';
import { Star, Quote } from 'lucide-react';
import { TESTIMONIALS } from '../config/cafeConfig';
import { getReviews, subscribeToDataChanges } from '../services/dataService';
import { CustomerReview } from '../types/cafe';
import { WordRevealHeading, SafeReveal } from './MotionPrimitives';

export const Testimonials: React.FC = () => {
  const [liveReviews, setLiveReviews] = useState<CustomerReview[]>(() =>
    getReviews().filter((r) => !r.hidden)
  );

  useEffect(() => {
    return subscribeToDataChanges(() => {
      setLiveReviews(getReviews().filter((r) => !r.hidden));
    });
  }, []);

  const cards =
    liveReviews.length >= 3
      ? liveReviews.slice(0, 3).map((r) => ({
          id: r.id,
          name: r.customerName,
          role: 'Guest',
          quote: r.comment,
          rating: r.stars,
          dishTried: r.dishTried || 'Menu Favourite',
          avatar: r.customerName
            .split(' ')
            .map((w) => w[0])
            .join('')
            .slice(0, 2)
            .toUpperCase(),
        }))
      : TESTIMONIALS;

  return (
    <section
      id="testimonials"
      data-section-bg="sand"
      className="bg-sand py-12 md:py-[72px] px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-7xl mx-auto">
        <div className="max-w-2xl mx-auto text-center mb-10">
          <span className="tch-eyebrow text-primary">Guest Notes</span>
          <WordRevealHeading
            prefix="Kind words from"
            accent="our tables"
            className="mt-2.5"
          />
          <p className="mt-3 text-[16px] sm:text-[17px] text-muted leading-relaxed">
            Stories shared by neighbours, families, and coffee lovers who dropped by for a warm
            bite or a chilled shake.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {cards.map((item, idx) => (
            <SafeReveal key={item.id} delay={idx * 0.04} className="h-full">
              <article className="tch-card p-6 sm:p-7 h-full flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1" aria-label={`${item.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }).map((_, sIdx) => (
                        <Star
                          key={sIdx}
                          className={`w-4 h-4 ${
                            sIdx < item.rating
                              ? 'fill-honey text-honey'
                              : 'text-line'
                          }`}
                        />
                      ))}
                    </div>
                    <Quote className="w-5 h-5 text-line" aria-hidden="true" />
                  </div>

                  <p className="text-[16px] text-ink leading-relaxed">
                    &ldquo;{item.quote}&rdquo;
                  </p>
                </div>

                <div className="pt-4 border-t border-line flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-full bg-sand border border-line text-ink font-semibold text-sm flex items-center justify-center shrink-0">
                      {item.avatar}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-[15px] text-ink truncate">{item.name}</p>
                      <p className="text-[13px] text-muted truncate">{item.dishTried}</p>
                    </div>
                  </div>
                </div>
              </article>
            </SafeReveal>
          ))}
        </div>
      </div>
    </section>
  );
};
