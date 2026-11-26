import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Plus,
  Star,
  ArrowRight,
  Pause,
  Play,
} from 'lucide-react';
import { Dish, DishOption } from '../types/cafe';
import { getDishes, getSettings, subscribeToDataChanges } from '../services/dataService';
import { generateDishGlb } from '../services/proceduralModelService';
import {
  ensureModelViewerLoaded,
  getOrGenerateDishPoster,
} from '../services/posterService';
import {
  getCachedStaticDishUrlSync,
  getVerifiedOverrideSync,
  hydrateDishMediaCache,
  probeStaticDishPhoto,
  subscribeDishMedia,
} from '../services/dishMediaService';
import { DishImage } from './DishImage';
import { triggerFlyToCart, useMotionMode } from './MotionPrimitives';
import { MOTION_DURATIONS, MOTION_EASINGS } from '../config/motionTokens';

interface HeroProps {
  onOpenAR: (dish: Dish, selectedOption?: DishOption) => void;
  onAddToCart: (dish: Dish, selectedOption?: DishOption) => void;
  onExploreMenu: () => void;
}

export const Hero: React.FC<HeroProps> = ({
  onOpenAR,
  onAddToCart,
  onExploreMenu,
}) => {
  const motionMode = useMotionMode();
  const [dishes, setDishes] = useState<Dish[]>(() => {
    const all = getDishes().filter((d) => d.available !== false);
    const heroList = all.filter((d) => d.showInHero !== false);
    return heroList.length > 0 ? heroList : all;
  });
  const [autoplaySeconds, setAutoplaySeconds] = useState<number>(
    () => getSettings().heroAutoplaySeconds || 6
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [activeOptionMap, setActiveOptionMap] = useState<Record<string, DishOption>>({});
  const [stageGlbUrl, setStageGlbUrl] = useState<string | null>(null);
  const [stageLoading, setStageLoading] = useState(false);
  const [mediaVersion, setMediaVersion] = useState(0);
  const [verifiedStaticPhoto, setVerifiedStaticPhoto] = useState<string | null>(null);
  const railRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    hydrateDishMediaCache().catch(() => {});
    const unsubMedia = subscribeDishMedia(() => setMediaVersion((v) => v + 1));
    const unsubData = subscribeToDataChanges(() => {
      const all = getDishes().filter((d) => d.available !== false);
      const heroList = all.filter((d) => d.showInHero !== false);
      const next = heroList.length > 0 ? heroList : all;
      setDishes(next);
      setCurrentIndex((prev) => (prev >= next.length ? 0 : prev));
      setAutoplaySeconds(getSettings().heroAutoplaySeconds || 6);
    });
    return () => {
      unsubMedia();
      unsubData();
    };
  }, []);

  useEffect(() => {
    const onVisibility = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const safeIndex = dishes.length > 0 ? currentIndex % dishes.length : 0;
  const activeDish = dishes[safeIndex];
  const selectedOption = activeDish
    ? activeOptionMap[activeDish.id] || activeDish.options?.[0]
    : undefined;

  // Check if active dish has a verified static or IndexedDB owner/AI photo
  useEffect(() => {
    if (!activeDish) return;
    let cancelled = false;
    const cachedStatic = getCachedStaticDishUrlSync(activeDish.slug);
    if (cachedStatic !== undefined) {
      setVerifiedStaticPhoto(cachedStatic);
    } else {
      probeStaticDishPhoto(activeDish.slug).then((url) => {
        if (!cancelled) setVerifiedStaticPhoto(url);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [activeDish?.slug, mediaVersion]);

  const verifiedOverride = activeDish ? getVerifiedOverrideSync(activeDish.id) : null;
  const verifiedPhotoUrl = verifiedStaticPhoto || verifiedOverride?.dataUrl || null;
  const isPhotoMode = Boolean(verifiedPhotoUrl);

  // Preload neighbour posters sequentially so rail thumbs populate cleanly
  useEffect(() => {
    if (dishes.length < 2) return;
    const nextDish = dishes[(safeIndex + 1) % dishes.length];
    const prevDish = dishes[(safeIndex - 1 + dishes.length) % dishes.length];
    [nextDish, prevDish].forEach((d) => {
      if (d) getOrGenerateDishPoster(d).catch(() => {});
    });
  }, [dishes, safeIndex]);

  // Mount live 3D <model-viewer> when in 3D Stage mode (default)
  useEffect(() => {
    if (!activeDish || isPhotoMode) {
      setStageGlbUrl(null);
      setStageLoading(false);
      return;
    }

    let cancelled = false;
    setStageLoading(true);

    (async () => {
      try {
        await ensureModelViewerLoaded();
        const url =
          activeDish.modelSrc?.trim() ||
          (await generateDishGlb(activeDish, selectedOption?.label));
        if (!cancelled) {
          setStageGlbUrl(url);
          setStageLoading(false);
        }
      } catch {
        if (!cancelled) {
          setStageGlbUrl(null);
          setStageLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeDish?.id, isPhotoMode, selectedOption?.label]);

  const goNext = useCallback(() => {
    setCurrentIndex((prev) => (dishes.length > 0 ? (prev + 1) % dishes.length : 0));
  }, [dishes.length]);

  const goPrev = useCallback(() => {
    setCurrentIndex((prev) =>
      dishes.length > 0 ? (prev - 1 + dishes.length) % dishes.length : 0
    );
  }, [dishes.length]);

  const paused = isHovered || isUserPaused || isTabHidden;

  useEffect(() => {
    if (dishes.length <= 1 || paused) return;
    const id = window.setInterval(goNext, Math.max(4, autoplaySeconds) * 1000);
    return () => window.clearInterval(id);
  }, [dishes.length, paused, autoplaySeconds, goNext]);

  // Auto-centre active dish inside pinned bottom thumbnail rail
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const btn = rail.querySelector<HTMLButtonElement>(`[data-hero-thumb="${safeIndex}"]`);
    if (btn) {
      const left = btn.offsetLeft - rail.clientWidth / 2 + btn.clientWidth / 2;
      rail.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    }
  }, [safeIndex]);

  // Enable smooth horizontal mouse-wheel scroll on desktop rail
  const handleRailWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && railRef.current) {
      railRef.current.scrollLeft += e.deltaY;
    }
  };

  if (!activeDish) return null;

  const displayPrice = selectedOption?.price ?? activeDish.basePrice ?? activeDish.price;
  const line1 = activeDish.heroTitle?.line1 || activeDish.name;
  const line2 = activeDish.heroTitle?.line2 || '';
  const ghostWord = (
    activeDish.ghostWord ||
    activeDish.name.split(' ')[0] ||
    'TRIVENI'
  ).toUpperCase();

  const handleQuickAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    triggerFlyToCart({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      image: verifiedPhotoUrl || undefined,
      label: activeDish.name,
    });
    onAddToCart(activeDish, selectedOption);
  };

  return (
    <section
      id="hero"
      data-hero-mode={isPhotoMode ? 'photo' : '3d-stage'}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative w-full bg-dark text-on-dark pt-[68px] flex flex-col justify-between overflow-hidden min-h-[700px] max-h-[780px] sm:max-h-[880px] lg:h-[100svh] lg:min-h-[708px] lg:max-h-[928px]"
    >
      {/* Background Texture & Subtle Terracotta Radial Glow (the ONLY radial glow on the site) */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none hero-fine-grain" />
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none hero-terracotta-glow" />

      {/* Full-Bleed Verified Owner/AI Photo Mode (only when Vision QA verified) */}
      {isPhotoMode && verifiedPhotoUrl && (
        <div className="absolute inset-0 z-0">
          <img
            src={verifiedPhotoUrl}
            alt={activeDish.imageAlt}
            style={{ objectPosition: activeDish.focalPoint || '50% 50%' }}
            className="w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-dark/70"
          />
        </div>
      )}

      {/* Main Split Stage: Mobile (3D top + copy below) | Desktop (Left copy max 560px + Right 55% 3D stage) */}
      <div className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-2 lg:gap-8 py-2 lg:py-4 min-h-0">
        {/* 3D STAGE — Top on Mobile (~42% / min 240px), Right 55% on Desktop */}
        {!isPhotoMode && (
          <div className="order-1 lg:order-2 w-full lg:w-[55%] h-[230px] sm:h-[290px] lg:h-full max-h-[540px] flex items-center justify-center relative shrink-0">
            {stageGlbUrl ? (
              <model-viewer
                src={stageGlbUrl}
                alt={`Interactive 3D view of ${activeDish.name}`}
                auto-rotate={motionMode === 'reduced' ? undefined : true}
                rotation-per-second="20deg"
                camera-controls
                disable-zoom
                shadow-intensity="0.95"
                shadow-softness="0.85"
                exposure="1.14"
                environment-image="neutral"
                interaction-prompt="none"
                camera-orbit="26deg 62deg 108%"
                className="w-full h-full"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 text-center animate-skeleton">
                <Box className="w-9 h-9 text-hero-accent" />
                <span className="tch-eyebrow text-on-dark-muted">
                  {stageLoading ? `Preparing 3D ${activeDish.name}` : activeDish.name}
                </span>
              </div>
            )}
          </div>
        )}

        {/* LEFT COPY COLUMN (max 560px) */}
        <div className="order-2 lg:order-1 relative w-full lg:max-w-[560px] flex flex-col justify-center space-y-2.5 sm:space-y-3.5 lg:space-y-4">
          {/* Outlined Ghost Word Behind Title (8% cream) */}
          <span
            aria-hidden="true"
            className="pointer-events-none select-none hidden sm:block absolute -top-10 -left-2 font-serif font-semibold uppercase tracking-[0.06em] text-[5.5rem] lg:text-[7.5rem] leading-none whitespace-nowrap"
            style={{
              color: 'transparent',
              WebkitTextStroke: '1px rgba(247, 235, 221, 0.08)',
            }}
          >
            {ghostWord}
          </span>

          {/* Category + Index Pill */}
          <div className="relative z-10 flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-on-dark/20 bg-dark-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-on-dark">
              <span>{activeDish.category}</span>
              <span className="text-on-dark-muted">·</span>
              <span className="tabular-nums text-hero-accent">
                {safeIndex + 1}/{dishes.length}
              </span>
            </span>
            {activeDish.tag && (
              <span className="px-2.5 py-1 rounded-full bg-honey text-ink text-[12px] font-semibold">
                {activeDish.tag}
              </span>
            )}
          </div>

          {/* Animated Title & Dish Description */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeDish.id}
              initial={motionMode === 'reduced' ? { opacity: 1 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={motionMode === 'reduced' ? { opacity: 1 } : { opacity: 0, y: -8 }}
              transition={{ duration: MOTION_DURATIONS.base, ease: MOTION_EASINGS.expoOut }}
              className="relative z-10 space-y-1.5 sm:space-y-2.5"
            >
              <h1 className="font-serif font-semibold text-[clamp(2.25rem,5.4vw,4.75rem)] leading-[1.02] tracking-[-0.02em] text-on-dark">
                <span>{line1}</span>
                {line2 && (
                  <>
                    {' '}
                    <span className="italic font-medium text-hero-accent">{line2}</span>
                  </>
                )}
              </h1>

              <p
                data-hero-description={activeDish.id}
                className="text-[15px] sm:text-[17px] text-on-dark-muted leading-[1.5] line-clamp-2 sm:line-clamp-3 max-w-lg"
              >
                {activeDish.description}
              </p>
            </motion.div>
          </AnimatePresence>

          {/* Option Chips (horizontal scroll on mobile, wrap on desktop) */}
          {activeDish.options && activeDish.options.length > 0 && (
            <div className="relative z-10 flex items-center gap-2 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5">
              {activeDish.options.map((opt) => {
                const active = selectedOption?.label === opt.label;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() =>
                      setActiveOptionMap((prev) => ({ ...prev, [activeDish.id]: opt }))
                    }
                    className={`shrink-0 min-h-[36px] px-3.5 py-1 rounded-full text-[13px] font-semibold tabular-nums border transition-colors cursor-pointer ${
                      active
                        ? 'bg-on-dark text-dark border-on-dark'
                        : 'bg-transparent text-on-dark border-on-dark/30 hover:border-on-dark'
                    }`}
                  >
                    {opt.label} · ₹{opt.price}
                  </button>
                );
              })}
            </div>
          )}

          {/* Price + Rating Row */}
          <div className="relative z-10 flex items-center gap-4 text-[15px]">
            <span className="font-num font-bold text-xl sm:text-2xl text-on-dark">
              ₹{displayPrice}
            </span>
            <span className="inline-flex items-center gap-1 text-on-dark-muted text-sm font-medium tabular-nums">
              <Star className="w-4 h-4 fill-honey text-honey" />
              <span className="text-on-dark font-semibold">{activeDish.rating.toFixed(1)}</span>
              <span>({activeDish.reviewsCount})</span>
            </span>
          </div>

          {/* Primary Actions: ONE row of equal-width 48px buttons on mobile, inline with ghost Full menu on desktop */}
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 pt-0.5">
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={handleQuickAdd}
                className="tch-btn-primary !min-h-[48px] sm:!min-h-[52px] !px-4 sm:!px-6 text-[14px] sm:text-[15px] w-full sm:w-auto"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="truncate tabular-nums">Add to order · ₹{displayPrice}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenAR(activeDish, selectedOption)}
                className="tch-btn-secondary-dark !min-h-[48px] sm:!min-h-[52px] !px-4 sm:!px-5 text-[14px] sm:text-[15px] w-full sm:w-auto"
              >
                <Box className="w-4 h-4 shrink-0" />
                <span className="truncate">View in 3D &amp; AR</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onExploreMenu}
              className="group inline-flex items-center justify-center sm:justify-start gap-1.5 text-[14px] sm:text-[15px] font-semibold text-hero-accent hover:text-on-dark transition-colors py-1 cursor-pointer"
            >
              <span>Full menu</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </div>

        {/* Bottom-Right Desktop Prev / Next / Counter + Autoplay Progress Line */}
        <div className="hidden lg:flex items-center gap-3 absolute right-8 bottom-3 z-20">
          <div className="flex flex-col items-end gap-1.5 mr-2">
            <span className="text-[13px] font-semibold tabular-nums text-on-dark-muted">
              <span className="text-on-dark">{safeIndex + 1}</span> / {dishes.length}
            </span>
            <div className="w-24 h-[2px] bg-on-dark/20 overflow-hidden rounded-full">
              {!paused && motionMode !== 'reduced' ? (
                <motion.div
                  key={`bar-${safeIndex}-${autoplaySeconds}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: Math.max(4, autoplaySeconds), ease: 'linear' }}
                  className="h-full bg-primary origin-left"
                />
              ) : (
                <div className="h-full w-1/3 bg-primary/60" />
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsUserPaused((p) => !p)}
            aria-label={isUserPaused ? 'Resume slideshow' : 'Pause slideshow'}
            className="w-11 h-11 rounded-full border border-on-dark/30 text-on-dark hover:bg-on-dark hover:text-dark flex items-center justify-center transition-colors cursor-pointer"
          >
            {isUserPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous dish"
            className="w-11 h-11 rounded-full border border-on-dark/30 text-on-dark hover:bg-on-dark hover:text-dark flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next dish"
            className="w-11 h-11 rounded-full border border-on-dark/30 text-on-dark hover:bg-on-dark hover:text-dark flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Pinned Bottom Thumbnail Rail (All 18 Dishes — 72px mobile / 84px desktop, 220px cards, 2-line 14px names, zero ellipsis) */}
      <div className="relative z-20 w-full border-t border-on-dark/12 bg-dark-2/95 px-4 sm:px-6 lg:px-8">
        <div
          ref={railRef}
          onWheel={handleRailWheel}
          role="tablist"
          aria-label="Browse all 18 dishes"
          className="max-w-7xl mx-auto h-[72px] lg:h-[84px] flex items-center gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory py-2"
        >
          {dishes.map((dish, idx) => {
            const isActive = idx === safeIndex;
            return (
              <button
                key={dish.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-hero-thumb={idx}
                onClick={() => setCurrentIndex(idx)}
                className={`relative snap-center shrink-0 w-[220px] h-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[14px] border text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-dark border-on-dark text-on-dark'
                    : 'bg-dark/45 border-on-dark/15 text-on-dark-muted hover:border-on-dark/40 hover:text-on-dark'
                }`}
              >
                <div className="w-12 h-12 lg:w-14 lg:h-14 rounded-[10px] overflow-hidden shrink-0 border border-on-dark/12 bg-dark-2">
                  <DishImage
                    dishId={dish.id}
                    dishName={dish.name}
                    dish={dish}
                    alt={dish.imageAlt}
                    onDark
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1 flex flex-col justify-center">
                  <span
                    data-rail-title="true"
                    className="text-[13.5px] lg:text-[14px] font-semibold leading-[1.2] line-clamp-2 text-on-dark"
                  >
                    {dish.name}
                  </span>
                  <span className="mt-0.5 text-[13px] font-bold tabular-nums text-hero-accent">
                    ₹{dish.basePrice}
                  </span>
                </div>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-3 right-3 h-[2.5px] rounded-full bg-primary"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
