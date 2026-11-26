/**
 * Centralized Motion Tokens for Triveni Coffee Houzz (Terracotta Courtyard)
 * Every Framer Motion & CSS transition draws from this file.
 * Animates ONLY GPU-friendly properties: transform, opacity.
 */

export const MOTION_DURATIONS = {
  fast: 0.16,
  base: 0.28,
  slow: 0.5,
  hero: 0.65,
  route: 0.36,
} as const;

export const MOTION_EASINGS = {
  expoOut: [0.16, 1, 0.3, 1] as const,
  smooth: [0.22, 1, 0.36, 1] as const,
};

export const MOTION_SPRINGS = {
  snappy: { type: 'spring' as const, stiffness: 420, damping: 32 },
  soft: { type: 'spring' as const, stiffness: 140, damping: 22 },
  gentle: { type: 'spring' as const, stiffness: 200, damping: 26 },
  bouncy: { type: 'spring' as const, stiffness: 320, damping: 18 },
};

export const MOTION_STAGGERS = {
  words: 0.04,
  cards: 0.04,
  chips: 0.025,
} as const;

export const VIEWPORT_ONCE = {
  once: true,
  amount: 0.1,
  margin: '0px 0px -8% 0px',
} as const;

/** Terracotta Courtyard celebration confetti palette */
export const CONFETTI_COLORS = ['#B5472A', '#2F4A3A', '#D9A441', '#8C6A52'];
