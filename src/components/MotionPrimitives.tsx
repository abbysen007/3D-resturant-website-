import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  MOTION_DURATIONS,
  MOTION_EASINGS,
  MOTION_SPRINGS,
} from '../config/motionTokens';
import {
  getEffectiveMotionMode,
  subscribeMotion,
  MotionMode,
} from '../services/themeMotionService';

/** Subscribe to live adaptive motion mode ('full' | 'lite' | 'reduced') */
export function useMotionMode(): MotionMode {
  const [mode, setMode] = useState<MotionMode>(() => getEffectiveMotionMode());
  useEffect(() => subscribeMotion(() => setMode(getEffectiveMotionMode())), []);
  return mode;
}

/**
 * Global safety net (Phase 1):
 * 1200ms after mount AND whenever scrolling stops, ensures every [data-reveal-safe]
 * element in or above the viewport is guaranteed opacity: 1 and transform: none.
 */
export function useRevealSafetyNet(): void {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const forceRevealVisible = () => {
      const vh = window.innerHeight || 900;
      const nodes = document.querySelectorAll<HTMLElement>('[data-reveal-safe="true"]');
      nodes.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= vh * 1.15) {
          el.dataset.revealed = 'true';
          if (parseFloat(getComputedStyle(el).opacity) < 0.95) {
            el.style.opacity = '1';
            el.style.transform = 'none';
          }
        }
      });
    };

    const mountTimer = window.setTimeout(forceRevealVisible, 1200);
    let scrollTimer: number | null = null;
    const onScroll = () => {
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(forceRevealVisible, 160);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      window.clearTimeout(mountTimer);
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);
}

/**
 * Safe section heading (Phase 1 & Phase 3):
 * - ALWAYS visible by default in CSS (never stuck at opacity: 0 or hidden behind overflow:hidden!).
 * - Fraunces display serif, optical soft settings, accent word in italic --primary (or #E9B07A on dark).
 * - Progressive subtle lift animation only when IntersectionObserver fires, backed by 1200ms safety net.
 */
interface WordRevealHeadingProps {
  prefix: string;
  accent?: string;
  suffix?: string;
  className?: string;
  align?: 'left' | 'center';
  onDark?: boolean;
}

export const WordRevealHeading: React.FC<WordRevealHeadingProps> = ({
  prefix,
  accent = '',
  suffix = '',
  className = '',
  align = 'center',
  onDark = false,
}) => {
  const ref = useRef<HTMLHeadingElement>(null);
  const motionMode = useMotionMode();
  const [entered, setEntered] = useState(true);

  useEffect(() => {
    if (motionMode === 'reduced') {
      setEntered(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setEntered(true);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.95) {
      setEntered(true);
      return;
    }

    // Progressive enhancement: gently glide when scrolled into view, with 1200ms safety net
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setEntered(true);
          observer.disconnect();
        }
      },
      { threshold: 0.05, rootMargin: '0px 0px -8% 0px' }
    );
    observer.observe(el);
    const fallback = window.setTimeout(() => setEntered(true), 1200);
    return () => {
      window.clearTimeout(fallback);
      observer.disconnect();
    };
  }, [motionMode]);

  return (
    <h2
      ref={ref}
      data-reveal-safe="true"
      data-revealed={entered ? 'true' : 'false'}
      className={`tch-h2 ${onDark ? 'text-on-dark' : 'text-ink'} ${
        align === 'center' ? 'text-center' : 'text-left'
      } transition-transform duration-500 ease-out ${
        entered ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-100'
      } ${className}`}
    >
      {prefix.trim() && <span>{prefix.trim()} </span>}
      {accent.trim() && (
        <span className={`italic font-medium ${onDark ? 'text-hero-accent' : 'text-primary'}`}>
          {accent.trim()}
        </span>
      )}
      {suffix.trim() && <span> {suffix.trim()}</span>}
    </h2>
  );
};

/**
 * Safe content reveal wrapper — visible by default in CSS so content never vanishes.
 */
export const SafeReveal: React.FC<{
  children: React.ReactNode;
  className?: string;
  delay?: number;
}> = ({ children, className = '', delay = 0 }) => {
  const motionMode = useMotionMode();
  if (motionMode === 'reduced') {
    return (
      <div data-reveal-safe="true" data-revealed="true" className={className}>
        {children}
      </div>
    );
  }
  return (
    <motion.div
      data-reveal-safe="true"
      initial={{ opacity: 1, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1, margin: '0px 0px -8% 0px' }}
      transition={{ duration: MOTION_DURATIONS.base, delay, ease: MOTION_EASINGS.expoOut }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/** Brief non-blocking session curtain (<= 650ms, never delays content visibility) */
export const SessionPreloader: React.FC<{ brandName: string }> = ({ brandName }) => {
  const motionMode = useMotionMode();
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (getEffectiveMotionMode() !== 'full') return false;
    try {
      if (window.sessionStorage.getItem('tch_intro_v2_seen')) return false;
      window.sessionStorage.setItem('tch_intro_v2_seen', '1');
      return true;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!visible) return;
    const t = window.setTimeout(() => setVisible(false), 550);
    return () => window.clearTimeout(t);
  }, [visible]);

  if (motionMode !== 'full') return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: MOTION_EASINGS.expoOut }}
          className="fixed inset-0 z-[100] bg-dark flex flex-col items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <span className="font-serif text-3xl sm:text-4xl font-semibold text-on-dark tracking-tight">
            {brandName.split(' ')[0] || 'Triveni'}
          </span>
          <span className="mt-1 text-xs font-semibold uppercase tracking-[0.26em] text-hero-accent">
            COFFEE HOUZZ
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/** Count-up numeric stat triggered once on viewport entry (starts at value if reduced) */
export const CountUpNumber: React.FC<{
  value: number;
  suffix?: string;
  prefix?: string;
  className?: string;
}> = ({ value, suffix = '', prefix = '', className = '' }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const motionMode = useMotionMode();
  const [display, setDisplay] = useState<number>(value);
  const startedRef = useRef(false);

  useEffect(() => {
    if (motionMode === 'reduced') {
      setDisplay(value);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setDisplay(value);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !startedRef.current) {
          startedRef.current = true;
          const start = performance.now();
          const dur = 600;
          const step = (now: number) => {
            const p = Math.min(1, (now - start) / dur);
            const eased = 1 - Math.pow(1 - p, 3);
            setDisplay(Math.max(1, Math.round(eased * value)));
            if (p < 1) requestAnimationFrame(step);
            else setDisplay(value);
          };
          requestAnimationFrame(step);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [value, motionMode]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {prefix}
      {display}
      {suffix}
    </span>
  );
};

/** Rolling number for cart totals & counters */
export const RollingNumber: React.FC<{
  value: string | number;
  className?: string;
}> = ({ value, className = '' }) => {
  const motionMode = useMotionMode();
  const str = String(value);

  if (motionMode === 'reduced') {
    return <span className={`font-num tabular-nums ${className}`}>{str}</span>;
  }

  return (
    <span className={`inline-flex overflow-hidden align-baseline font-num tabular-nums ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={str}
          initial={{ y: '55%', opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={{ y: '-55%', opacity: 0 }}
          transition={MOTION_SPRINGS.snappy}
          className="inline-block"
        >
          {str}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

/** Trigger a curved fly-to-cart particle from any source rect */
export function triggerFlyToCart(payload: {
  x: number;
  y: number;
  image?: string;
  label: string;
}) {
  if (typeof window === 'undefined') return;
  if (getEffectiveMotionMode() === 'reduced') return;
  window.dispatchEvent(new CustomEvent('tch_fly_to_cart', { detail: payload }));
}

interface FlyingParticle {
  id: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  image?: string;
  label: string;
}

/** Renders curved bezier fly-to-cart thumbnails landing on [data-cart-target] */
export const FlyToCartLayer: React.FC = () => {
  const [particles, setParticles] = useState<FlyingParticle[]>([]);

  useEffect(() => {
    const onFly = (e: Event) => {
      const detail = (e as CustomEvent<{ x: number; y: number; image?: string; label: string }>)
        .detail;
      const target = document.querySelector<HTMLElement>('[data-cart-target="true"]');
      const rect = target?.getBoundingClientRect();
      const endX = rect ? rect.left + rect.width / 2 : window.innerWidth - 56;
      const endY = rect ? rect.top + rect.height / 2 : 34;
      const id = Date.now() + Math.random();

      setParticles((prev) => [
        ...prev.slice(-3),
        {
          id,
          startX: detail.x,
          startY: detail.y,
          endX,
          endY,
          image: detail.image,
          label: detail.label,
        },
      ]);

      window.setTimeout(() => {
        setParticles((prev) => prev.filter((p) => p.id !== id));
      }, 620);
    };

    window.addEventListener('tch_fly_to_cart', onFly);
    return () => window.removeEventListener('tch_fly_to_cart', onFly);
  }, []);

  return (
    <div className="fixed inset-0 z-[95] pointer-events-none overflow-hidden" aria-hidden="true">
      <AnimatePresence>
        {particles.map((p) => {
          const midX = (p.startX + p.endX) / 2;
          const midY = Math.min(p.startY, p.endY) - 80;
          return (
            <motion.div
              key={p.id}
              initial={{ x: p.startX - 20, y: p.startY - 20, scale: 1, opacity: 0.95 }}
              animate={{
                x: [p.startX - 20, midX - 18, p.endX - 12],
                y: [p.startY - 20, midY - 18, p.endY - 12],
                scale: [1, 0.85, 0.3],
                opacity: [1, 0.95, 0],
              }}
              transition={{ duration: 0.56, ease: MOTION_EASINGS.expoOut }}
              className="fixed top-0 left-0 w-10 h-10 rounded-full overflow-hidden border-2 border-primary bg-surface shadow-lg flex items-center justify-center"
            >
              {p.image ? (
                <img src={p.image} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-xs font-bold text-primary">
                  {p.label.slice(0, 2).toUpperCase()}
                </span>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};

/** Clean tactile button using Terracotta Courtyard tokens (no gradients or shimmer) */
interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'secondary-dark';
  size?: 'md' | 'sm';
}

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  onClick,
  ...rest
}) => {
  const variantClass =
    variant === 'primary'
      ? `tch-btn-primary ${size === 'sm' ? 'tch-btn-primary-sm' : ''}`
      : variant === 'secondary-dark'
      ? 'tch-btn-secondary-dark'
      : 'tch-btn-secondary';

  return (
    <button
      type={rest.type || 'button'}
      onClick={onClick}
      className={`${variantClass} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};
