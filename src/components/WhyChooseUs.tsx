import React, { useState, useEffect } from 'react';
import { Flame, Award, Box } from 'lucide-react';
import { FEATURES_DATA } from '../config/cafeConfig';
import { getSettings, subscribeToDataChanges } from '../services/dataService';
import { WordRevealHeading, SafeReveal } from './MotionPrimitives';

const ICON_MAP = {
  Flame,
  Award,
  Box,
};

export const WhyChooseUs: React.FC = () => {
  const [cafeName, setCafeName] = useState(() => getSettings().cafeName);

  useEffect(() => {
    return subscribeToDataChanges(() => setCafeName(getSettings().cafeName));
  }, []);

  const shortBrand = cafeName.split(' ')[0] || 'Triveni';

  return (
    <section
      id="promise"
      data-section-bg="canvas"
      className="bg-canvas py-12 md:py-[72px] px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-7xl mx-auto">
        <div className="max-w-2xl mx-auto text-center mb-10">
          <span className="tch-eyebrow text-primary">The {shortBrand} Promise</span>
          <WordRevealHeading
            prefix="Crafted fresh,"
            accent="served warm"
            className="mt-2.5"
          />
          <p className="mt-3 text-[16px] sm:text-[17px] text-muted leading-relaxed">
            Honest Indian staples, thick café shakes, and interactive 3D previews designed to
            make ordering at your table or from home effortless.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {FEATURES_DATA.map((feature, idx) => {
            const Icon = ICON_MAP[feature.icon as keyof typeof ICON_MAP] || Flame;
            return (
              <SafeReveal key={feature.id} delay={idx * 0.04} className="h-full">
                <article className="tch-card tch-card-hover p-6 sm:p-7 h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-5">
                      <span className="w-12 h-12 rounded-[14px] bg-sand border border-line text-primary flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className="px-3 py-1 rounded-full bg-sand border border-line text-[13px] font-semibold text-ink">
                        {feature.metric}
                      </span>
                    </div>
                    <h3 className="font-serif text-[22px] sm:text-[24px] font-semibold text-ink leading-snug">
                      {feature.title}
                    </h3>
                    <p className="mt-2.5 text-[15px] sm:text-[16px] text-muted leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                </article>
              </SafeReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
};
