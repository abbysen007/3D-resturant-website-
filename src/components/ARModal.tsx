import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  RotateCcw,
  Camera,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  Smartphone,
  Info,
  Check,
  RefreshCw,
} from 'lucide-react';
import QRCode from 'qrcode';
import { Dish, DishOption } from '../types/cafe';
import { getDishes, getSettings } from '../services/dataService';
import { generateDishGlb } from '../services/proceduralModelService';
import { ensureModelViewerLoaded } from '../services/posterService';
import { MOTION_SPRINGS } from '../config/motionTokens';
import { VegBadge } from './Ornaments';
import { DishImage } from './DishImage';
import { useMotionMode } from './MotionPrimitives';

interface ARModalProps {
  dish: Dish | null;
  initialOption?: DishOption;
  overrideModelUrl?: string;
  onClose: () => void;
  onAddToCart: (dish: Dish, selectedOption?: DishOption) => void;
  onSelectDish: (dish: Dish) => void;
}

const ICE_CREAM_FLAVOURS = ['Vanilla', 'Chocolate', 'Strawberry'];

export const ARModal: React.FC<ARModalProps> = ({
  dish,
  initialOption,
  overrideModelUrl,
  onClose,
  onAddToCart,
  onSelectDish,
}) => {
  const settings = getSettings();
  const motionMode = useMotionMode();
  const [allDishes, setAllDishes] = useState<Dish[]>(() => getDishes());
  const [viewerReady, setViewerReady] = useState(false);
  const [modelSrc, setModelSrc] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [modelError, setModelError] = useState(false);
  const [selectedOption, setSelectedOption] = useState<DishOption | undefined>(initialOption);
  const [iceCreamFlavour, setIceCreamFlavour] = useState<string>('Vanilla');
  const [showQrOnDesktop, setShowQrOnDesktop] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const modelViewerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setAllDishes(getDishes());
  }, [dish]);

  // Dynamically load Google <model-viewer> via shared singleton (never registers twice)
  useEffect(() => {
    let active = true;
    ensureModelViewerLoaded().then((ready) => {
      if (active && ready) {
        setViewerReady(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Sync active option when dish or initialOption changes
  useEffect(() => {
    if (!dish) return;
    if (initialOption && dish.options?.some((o) => o.label === initialOption.label)) {
      setSelectedOption(initialOption);
    } else if (dish.options && dish.options.length > 0) {
      setSelectedOption(dish.options[0]);
    } else {
      setSelectedOption(undefined);
    }
    setIceCreamFlavour('Vanilla');
  }, [dish, initialOption]);

  const isIceCreamChoice = dish?.id === 'choice-of-your-ice-cream';
  const activeVisualVariant = isIceCreamChoice ? iceCreamFlavour : selectedOption?.label;

  const resolveModel = useCallback(async () => {
    if (!dish) return;
    setModelError(false);

    const customUrl = (overrideModelUrl || dish.modelSrc || '').trim();
    if (customUrl) {
      setIsGenerating(false);
      setModelSrc(customUrl);
      return;
    }

    setIsGenerating(true);
    setModelSrc('');
    try {
      const glbUrl = await generateDishGlb(dish, activeVisualVariant);
      setModelSrc(glbUrl);
    } catch (err) {
      console.error('Procedural 3D model generation failed:', err);
      setModelError(true);
    } finally {
      setIsGenerating(false);
    }
  }, [dish, overrideModelUrl, activeVisualVariant]);

  useEffect(() => {
    if (dish) {
      resolveModel();
    }
  }, [dish, resolveModel]);

  useEffect(() => {
    const mv = modelViewerRef.current;
    if (!mv) return;
    const handleErr = () => setModelError(true);
    mv.addEventListener('error', handleErr);
    return () => mv.removeEventListener('error', handleErr);
  }, [modelSrc, viewerReady]);

  useEffect(() => {
    if (!dish) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [dish, onClose]);

  useEffect(() => {
    if (!dish || !showQrOnDesktop) {
      setQrDataUrl(null);
      return;
    }
    const shareUrl = `${window.location.origin}${window.location.pathname}?ar=${encodeURIComponent(
      dish.id
    )}`;
    let active = true;
    QRCode.toDataURL(shareUrl, {
      width: 152,
      margin: 1,
      color: { dark: '#2A1B14', light: '#FAF5EC' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [dish, showQrOnDesktop]);

  if (!dish) return null;

  const currentIdx = Math.max(
    0,
    allDishes.findIndex((d) => d.id === dish.id)
  );
  const totalCount = allDishes.length || 18;
  const activePrice = selectedOption?.price ?? dish.basePrice ?? dish.price;

  const handlePrev = () => {
    const prevIdx = (currentIdx - 1 + allDishes.length) % allDishes.length;
    onSelectDish(allDishes[prevIdx]);
  };

  const handleNext = () => {
    const nextIdx = (currentIdx + 1) % allDishes.length;
    onSelectDish(allDishes[nextIdx]);
  };

  const handleResetCamera = () => {
    const mv = modelViewerRef.current as
      | (HTMLElement & { resetTurntableRotation?: () => void; cameraOrbit?: string })
      | null;
    if (mv) {
      mv.cameraOrbit = '0deg 72deg 105%';
      mv.resetTurntableRotation?.();
    }
  };

  const handleTriggerAR = () => {
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const mv = modelViewerRef.current as
      | (HTMLElement & { activateAR?: () => void; canActivateAR?: boolean })
      | null;
    if (isMobile && mv && mv.activateAR) {
      mv.activateAR();
    } else {
      setShowQrOnDesktop((prev) => !prev);
    }
  };

  const handleAdd = () => {
    onAddToCart(dish, selectedOption);
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 1400);
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
        className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-5 bg-ink/60 backdrop-blur-lg"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label={`3D and AR Preview for ${dish.name}`}
      >
        <motion.div
          initial={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }}
          transition={MOTION_SPRINGS.gentle}
          className="relative w-full max-w-5xl max-h-[92dvh] overflow-y-auto lg:overflow-hidden rounded-t-3xl sm:rounded-3xl bg-surface border border-line shadow-2xl flex flex-col lg:grid lg:grid-cols-12"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3.5 right-3.5 z-30 w-11 h-11 rounded-full bg-surface/90 border border-line text-ink hover:bg-primary hover:text-on-primary hover:border-primary flex items-center justify-center transition-colors cursor-pointer shadow-sm"
            aria-label="Close 3D Preview"
          >
            <X className="w-5 h-5" />
          </button>

          {/* LEFT: Soft Peach Radial 3D / AR Stage */}
          <motion.div
            layoutId={motionMode === 'full' ? `dish-media-${dish.id}` : undefined}
            className="lg:col-span-7 relative min-h-[300px] sm:min-h-[400px] lg:h-[min(86dvh,680px)] bg-ar-stage flex flex-col items-center justify-center overflow-hidden border-b lg:border-b-0 lg:border-r border-line shrink-0"
          >
            {/* Top Stage Counter & Reset */}
            <div className="absolute top-3.5 left-3.5 right-16 lg:right-4 z-20 flex items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface/90 backdrop-blur-md border border-line shadow-xs">
                <span className="w-2 h-2 rounded-full bg-mint animate-pulse" />
                <span className="font-mono text-xs tracking-wider uppercase text-ink font-bold">
                  Dish {currentIdx + 1} of {totalCount}
                </span>
              </div>

              <button
                type="button"
                onClick={handleResetCamera}
                className="pointer-events-auto inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-full bg-surface/90 border border-line text-xs font-semibold text-ink hover:text-primary hover:border-primary transition-colors cursor-pointer shadow-xs"
                title="Reset 3D view"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            </div>

            {/* Prev / Next arrows centred on edges — zero overlap with bottom AR pill */}
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous dish"
              className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-surface/90 backdrop-blur-md border border-line text-ink hover:bg-primary hover:text-on-primary hover:border-primary flex items-center justify-center transition-colors cursor-pointer shadow-md"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={handleNext}
              aria-label="Next dish"
              className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-surface/90 backdrop-blur-md border border-line text-ink hover:bg-primary hover:text-on-primary hover:border-primary flex items-center justify-center transition-colors cursor-pointer shadow-md"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Loading State */}
            {(isGenerating || (!viewerReady && !modelError)) && (
              <div className="relative z-10 flex flex-col items-center justify-center p-8 text-center space-y-4">
                <div className="w-24 h-24 rounded-2xl overflow-hidden border border-line shadow-md bg-surface">
                  <DishImage
                    dishId={dish.id}
                    dishName={dish.name}
                    category={dish.category}
                    src={dish.image}
                    alt={dish.imageMeta?.alt || dish.imageAlt}
                    focalPoint={dish.focalPoint}
                  />
                </div>
                <div className="space-y-1.5">
                  <p className="font-serif text-xl font-bold text-ink">Preparing 3D model…</p>
                  <p className="text-xs text-muted">
                    Crafting table-scale preview for {dish.name}
                    {activeVisualVariant ? ` (${activeVisualVariant})` : ''}
                  </p>
                </div>
                <div className="w-48 h-1.5 rounded-full bg-surface overflow-hidden border border-line">
                  <div className="h-full w-1/2 bg-primary rounded-full animate-pulse" />
                </div>
              </div>
            )}

            {/* Error Fallback */}
            {modelError && !isGenerating && (
              <div className="relative z-10 flex flex-col items-center justify-center p-8 text-center space-y-4 max-w-sm">
                <div className="w-52 h-40 rounded-2xl overflow-hidden border border-line shadow-md bg-surface">
                  <DishImage
                    dishId={dish.id}
                    dishName={dish.name}
                    category={dish.category}
                    src={dish.image}
                    alt={dish.imageMeta?.alt || dish.imageAlt}
                    focalPoint={dish.focalPoint}
                  />
                </div>
                <p className="text-sm text-muted">
                  Could not initialize the interactive 3D preview right now.
                </p>
                <button
                  type="button"
                  onClick={resolveModel}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry 3D Preview</span>
                </button>
              </div>
            )}

            {/* Live <model-viewer> Stage */}
            {viewerReady && modelSrc && !isGenerating && !modelError && (
              <div className="relative z-10 w-full h-[300px] sm:h-[390px] lg:h-full">
                <model-viewer
                  ref={modelViewerRef}
                  src={modelSrc}
                  ios-src={dish.iosSrc || undefined}
                  poster={dish.image || undefined}
                  alt={`3D model of ${dish.name} at ${settings.cafeName}`}
                  ar
                  ar-modes="webxr scene-viewer quick-look"
                  ar-scale="fixed"
                  camera-controls
                  touch-action="pan-y"
                  auto-rotate
                  auto-rotate-delay="500"
                  rotation-per-second="22deg"
                  shadow-intensity="1.1"
                  shadow-softness="0.85"
                  exposure="1.05"
                  environment-image="neutral"
                  loading="eager"
                >
                  <button
                    slot="ar-button"
                    type="button"
                    className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 min-h-[44px] px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 shadow-xl whitespace-nowrap cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>View in your space (AR)</span>
                  </button>
                </model-viewer>
              </div>
            )}

            {/* Subtle bottom gesture hint */}
            <div className="hidden lg:block pointer-events-none absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full bg-surface/85 border border-line text-[11px] font-mono uppercase tracking-widest text-muted">
              Drag to rotate · Scroll to zoom
            </div>
          </motion.div>

          {/* RIGHT: Scrollable Dish Details + Sticky Bottom Action Bar */}
          <div className="lg:col-span-5 lg:h-[min(86dvh,680px)] flex flex-col bg-surface">
            <div className="flex-1 lg:overflow-y-auto p-5 sm:p-6 space-y-4">
              {/* Category & Veg Badge */}
              <div className="flex items-center justify-between gap-2 pr-10">
                <div className="flex items-center gap-2">
                  <VegBadge size="sm" veg={dish.veg} />
                  <span className="font-mono text-xs uppercase tracking-[0.16em] text-primary font-bold">
                    {dish.category === 'Mocktails' ? 'Mocktails · Non-Alcoholic' : dish.category}
                  </span>
                </div>
                {dish.tag && (
                  <span className="px-2.5 py-0.5 rounded-full bg-accent text-on-accent font-mono text-xs font-bold uppercase tracking-wider shrink-0">
                    {dish.tag}
                  </span>
                )}
              </div>

              {/* Dish Name & Price */}
              <div>
                <h2 className="font-serif text-3xl font-bold text-ink leading-tight">
                  {dish.name}
                </h2>
                <div className="mt-1.5 flex items-baseline gap-2.5">
                  <span className="font-num text-2xl sm:text-3xl font-bold text-primary">
                    ₹{activePrice}
                  </span>
                  {selectedOption && (
                    <span className="text-xs font-mono uppercase tracking-wider text-muted font-semibold">
                      · {selectedOption.label}
                    </span>
                  )}
                </div>
              </div>

              {/* Option Chips */}
              {dish.options && dish.options.length > 0 && (
                <div className="space-y-2 pt-1">
                  <span className="block text-xs font-semibold text-ink">
                    Choose Style (Updates 3D Preview &amp; Price)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {dish.options.map((opt) => {
                      const active = selectedOption?.label === opt.label;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setSelectedOption(opt)}
                          className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-num font-bold tracking-wide transition-all cursor-pointer border ${
                            active
                              ? 'bg-primary text-on-primary border-primary shadow-sm'
                              : 'bg-surface-2 text-ink border-line hover:border-primary/50'
                          }`}
                        >
                          {opt.label} · ₹{opt.price}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Ice Cream Flavour Selector */}
              {isIceCreamChoice && (
                <div className="space-y-2 pt-1">
                  <span className="block text-xs font-semibold text-ink">
                    Preview Scoop Flavour in 3D
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {ICE_CREAM_FLAVOURS.map((flavour) => {
                      const active = iceCreamFlavour === flavour;
                      return (
                        <button
                          key={flavour}
                          type="button"
                          onClick={() => setIceCreamFlavour(flavour)}
                          className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold tracking-wide transition-all cursor-pointer border ${
                            active
                              ? 'bg-primary text-on-primary border-primary shadow-sm'
                              : 'bg-surface-2 text-ink border-line hover:border-primary/50'
                          }`}
                        >
                          {flavour}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <p className="text-sm text-muted leading-relaxed">{dish.description}</p>

              {/* Serving Suggestion */}
              <div className="p-3.5 rounded-2xl bg-surface-2 border border-line">
                <span className="block font-mono text-xs uppercase tracking-widest text-primary font-bold mb-1">
                  Serving Suggestion
                </span>
                <p className="text-xs sm:text-sm text-ink leading-relaxed">
                  {dish.servingSuggestion}
                </p>
              </div>

              {/* Desktop QR Code Card */}
              {showQrOnDesktop && (
                <div className="p-4 rounded-2xl bg-bg-alt text-ink border border-primary/25 flex items-center gap-4">
                  <div className="w-[136px] h-[136px] shrink-0 rounded-xl overflow-hidden bg-bg flex items-center justify-center border border-line">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`QR code to open ${dish.name} in AR on your phone`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-xs font-mono text-muted">Loading QR…</span>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-primary">
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>Scan on Phone</span>
                    </div>
                    <p className="text-xs text-ink leading-relaxed">
                      Point your phone camera at this QR code to view <strong>{dish.name}</strong>{' '}
                      in AR on your table.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Bottom Action Bar */}
            <div className="sticky bottom-0 z-20 shrink-0 p-4 sm:p-5 border-t border-line bg-bg space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleTriggerAR}
                  className="w-full min-h-[48px] px-4 rounded-full border-2 border-primary text-primary hover:bg-primary-soft font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>View in your space (AR)</span>
                </button>

                <button
                  type="button"
                  onClick={handleAdd}
                  className="w-full min-h-[48px] px-4 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md"
                >
                  {addedFeedback ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Added to order</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="w-4 h-4 shrink-0" />
                      <span>Add to order · ₹{activePrice}</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-start gap-2 text-xs text-muted">
                <Info className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                <span>AR works best in Chrome (Android) or Safari (iPhone).</span>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
