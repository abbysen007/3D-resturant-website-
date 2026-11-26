import React, { useState, useEffect, useRef } from 'react';
import { Dish } from '../types/cafe';
import { getDishes } from '../services/dataService';
import {
  getCachedDishPosterSync,
  getOrGenerateDishPoster,
} from '../services/posterService';
import {
  getCachedStaticDishUrlSync,
  getVerifiedOverrideSync,
  hydrateDishMediaCache,
  isForbiddenStockUrl,
  probeStaticDishPhoto,
  subscribeDishMedia,
} from '../services/dishMediaService';

interface DishImageProps {
  dishId: string;
  dishSlug?: string;
  dishName: string;
  category?: string;
  dish?: Dish;
  src?: string;
  alt: string;
  focalPoint?: string;
  sizes?: string;
  className?: string;
  loading?: 'eager' | 'lazy';
  onDark?: boolean;
  onReady?: () => void;
}

/**
 * Unified Dish Image implementing Phase 7 4-step resolution chain:
 * (a) Static file /dishes/<slug>.webp or /dishes/<slug>.jpg if present
 * (b) Verified Admin override stored in IndexedDB (Owner photo or AI photo, only if Vision QA matches === true)
 * (c) Transparent ~640px WebP poster rendered sequentially from the dish's own 3D model (cached in memory + IndexedDB)
 * (d) Plain --sand tile with the dish name
 *
 * ZERO Unsplash / Pexels / stock URLs and ZERO SVG dish art ever render.
 */
export const DishImage: React.FC<DishImageProps> = ({
  dishId,
  dishSlug,
  dishName,
  dish: dishProp,
  src,
  alt,
  focalPoint,
  className = 'w-full h-full object-cover',
  loading = 'lazy',
  onDark = false,
  onReady,
}) => {
  const resolvedDish = dishProp || getDishes().find((d) => d.id === dishId);
  const slug = dishSlug || resolvedDish?.slug || dishId;

  const [mediaVersion, setMediaVersion] = useState(0);
  const [staticUrl, setStaticUrl] = useState<string | null>(() => {
    const cached = getCachedStaticDishUrlSync(slug);
    return cached === undefined ? null : cached;
  });
  const [photoFailed, setPhotoFailed] = useState(false);
  const [posterUrl, setPosterUrl] = useState<string | null>(() =>
    getCachedDishPosterSync(dishId)
  );
  const [posterTried, setPosterTried] = useState<boolean>(() =>
    Boolean(getCachedDishPosterSync(dishId))
  );
  const [loaded, setLoaded] = useState<boolean>(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Hydrate IndexedDB media overrides once & listen for Admin photo changes
  useEffect(() => {
    hydrateDishMediaCache().catch(() => {});
    return subscribeDishMedia(() => setMediaVersion((v) => v + 1));
  }, []);

  // Probe static /dishes/<slug>.webp|.jpg once
  useEffect(() => {
    let cancelled = false;
    setPhotoFailed(false);
    const cached = getCachedStaticDishUrlSync(slug);
    if (cached !== undefined) {
      setStaticUrl(cached);
    } else {
      probeStaticDishPhoto(slug).then((url) => {
        if (!cancelled) setStaticUrl(url);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Step (b): Verified Admin override from IndexedDB (or safe non-stock dataUrl on dish.image if manually verified)
  const verifiedOverride = getVerifiedOverrideSync(dishId);
  const safeExplicitSrc =
    src && !isForbiddenStockUrl(src) && src.startsWith('/dishes/') ? src.trim() : '';

  const photoSrc = !photoFailed
    ? staticUrl || verifiedOverride?.dataUrl || safeExplicitSrc || ''
    : '';

  const needsPoster = !photoSrc;

  // Step (c): Generate sequential WebP poster from the dish's own 3D model
  useEffect(() => {
    if (!needsPoster) return;
    const cached = getCachedDishPosterSync(dishId);
    if (cached) {
      setPosterUrl(cached);
      setPosterTried(true);
      setLoaded(true);
      onReady?.();
      return;
    }

    if (!resolvedDish) {
      setPosterTried(true);
      setLoaded(true);
      onReady?.();
      return;
    }

    let cancelled = false;
    getOrGenerateDishPoster(resolvedDish).then((generated) => {
      if (cancelled) return;
      setPosterUrl(generated);
      setPosterTried(true);
      setLoaded(true);
      onReady?.();
    });

    return () => {
      cancelled = true;
    };
  }, [needsPoster, dishId, resolvedDish, mediaVersion, onReady]);

  const activeSrc = photoSrc || posterUrl || '';
  const isPoster = !photoSrc && Boolean(posterUrl);

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
      onReady?.();
    }
  }, [activeSrc, onReady]);

  const surfaceBg = onDark ? 'bg-dark-2' : 'bg-sand';

  return (
    <div
      data-dish-source={photoSrc ? (staticUrl ? 'static' : verifiedOverride?.source || 'owner') : posterUrl ? '3d' : 'tile'}
      className={`relative w-full h-full overflow-hidden ${surfaceBg}`}
    >
      {/* Clean warm placeholder while 3D poster resolves */}
      {!loaded && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 ${surfaceBg} flex flex-col items-center justify-center p-4 text-center animate-skeleton`}
        >
          <span
            className={`font-serif text-base sm:text-lg font-medium leading-tight ${
              onDark ? 'text-on-dark/80' : 'text-ink/75'
            }`}
          >
            {dishName}
          </span>
        </div>
      )}

      {activeSrc ? (
        <img
          ref={imgRef}
          src={activeSrc}
          alt={alt}
          loading={loading}
          decoding="async"
          style={{ objectPosition: isPoster ? '50% 50%' : focalPoint || '50% 50%' }}
          onLoad={() => {
            setLoaded(true);
            onReady?.();
          }}
          onError={() => {
            if (photoSrc) {
              setPhotoFailed(true);
            } else {
              setPosterUrl(null);
              setPosterTried(true);
              setLoaded(true);
              onReady?.();
            }
          }}
          className={`${className} ${
            isPoster ? 'object-contain p-3' : 'object-cover'
          } transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      ) : (
        /* Step (d): Plain --sand tile with crisp dish name */
        posterTried && (
          <div
            className={`absolute inset-0 ${surfaceBg} flex flex-col items-center justify-center p-4 text-center`}
          >
            <span
              className={`tch-eyebrow ${onDark ? 'text-on-dark-muted' : 'text-muted'}`}
            >
              3D Preview
            </span>
            <span
              className={`mt-1.5 font-serif text-xl font-semibold leading-tight ${
                onDark ? 'text-on-dark' : 'text-ink'
              }`}
            >
              {dishName}
            </span>
          </div>
        )
      )}
    </div>
  );
};

/**
 * 3-Dish 3D-Render Collage (Phase 1 & Phase 7):
 * Used for "All Dishes" category card, Category preview cards, and Our Story visual.
 * Staggered rounded tiles on --sand with zero stock photography.
 */
export const DishCollage: React.FC<{
  dishes: Dish[];
  variant?: 'card' | 'story';
  className?: string;
}> = ({ dishes, variant = 'card', className = '' }) => {
  const picks = dishes.slice(0, 3);
  if (picks.length === 0) return null;

  if (variant === 'story') {
    return (
      <div
        className={`relative w-full aspect-[4/3] rounded-[24px] bg-sand border border-line p-4 sm:p-6 grid grid-cols-12 grid-rows-12 gap-3 sm:gap-4 ${className}`}
      >
        {/* Main featured dish tile */}
        <div className="col-span-7 row-span-12 rounded-[18px] overflow-hidden bg-surface border border-line shadow-sm">
          <DishImage
            dishId={picks[0].id}
            dishName={picks[0].name}
            dish={picks[0]}
            alt={picks[0].imageAlt}
            className="w-full h-full object-contain"
          />
        </div>
        {/* Top-right staggered tile */}
        {picks[1] && (
          <div className="col-span-5 row-span-6 rounded-[18px] overflow-hidden bg-surface border border-line shadow-sm">
            <DishImage
              dishId={picks[1].id}
              dishName={picks[1].name}
              dish={picks[1]}
              alt={picks[1].imageAlt}
              className="w-full h-full object-contain"
            />
          </div>
        )}
        {/* Bottom-right staggered tile */}
        {picks[2] && (
          <div className="col-span-5 row-span-6 rounded-[18px] overflow-hidden bg-surface border border-line shadow-sm">
            <DishImage
              dishId={picks[2].id}
              dishName={picks[2].name}
              dish={picks[2]}
              alt={picks[2].imageAlt}
              className="w-full h-full object-contain"
            />
          </div>
        )}
      </div>
    );
  }

  // Compact 3-dish staggered collage for Category & "All Dishes" cards
  return (
    <div
      className={`relative w-full h-full bg-sand p-3 grid grid-cols-12 gap-2 items-center ${className}`}
    >
      <div className="col-span-6 h-full rounded-[14px] overflow-hidden bg-surface border border-line">
        <DishImage
          dishId={picks[0].id}
          dishName={picks[0].name}
          dish={picks[0]}
          alt={picks[0].imageAlt}
          className="w-full h-full object-contain"
        />
      </div>
      <div className="col-span-6 h-full grid grid-rows-2 gap-2">
        {picks[1] && (
          <div className="rounded-[12px] overflow-hidden bg-surface border border-line">
            <DishImage
              dishId={picks[1].id}
              dishName={picks[1].name}
              dish={picks[1]}
              alt={picks[1].imageAlt}
              className="w-full h-full object-contain"
            />
          </div>
        )}
        {picks[2] && (
          <div className="rounded-[12px] overflow-hidden bg-surface border border-line">
            <DishImage
              dishId={picks[2].id}
              dishName={picks[2].name}
              dish={picks[2]}
              alt={picks[2].imageAlt}
              className="w-full h-full object-contain"
            />
          </div>
        )}
      </div>
    </div>
  );
};
