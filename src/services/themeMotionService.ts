/**
 * Adaptive Motion Controller (Full / Lite / Reduced) for Triveni Coffee Houzz
 * Single theme: Terracotta Courtyard (#FAF5EC canvas). Dark mode removed.
 */

export type MotionMode = 'full' | 'lite' | 'reduced';
export type MotionUserPreference = 'full' | 'lite';

const MOTION_STORAGE_KEY = 'tch_motion_pref_v2';
const motionListeners = new Set<() => void>();

let currentMotionPreference: MotionUserPreference = 'full';
let systemReducedMotion = false;
let autoLiteReason: string | null = null;
let lastMeasuredFps: number | null = null;
let initialized = false;

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

function applyMotionToDom(mode: MotionMode) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.motion = mode;
  document.documentElement.removeAttribute('data-theme');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', '#FAF5EC');
  }
}

export function getEffectiveMotionMode(): MotionMode {
  if (systemReducedMotion) return 'reduced';
  if (currentMotionPreference === 'lite' || autoLiteReason) return 'lite';
  return 'full';
}

export function getMotionPreference(): MotionUserPreference {
  return currentMotionPreference;
}

export function getMotionDiagnostics(): {
  effectiveMode: MotionMode;
  userPreference: MotionUserPreference;
  systemReduced: boolean;
  autoLiteReason: string | null;
  measuredFps: number | null;
} {
  return {
    effectiveMode: getEffectiveMotionMode(),
    userPreference: currentMotionPreference,
    systemReduced: systemReducedMotion,
    autoLiteReason,
    measuredFps: lastMeasuredFps,
  };
}

export function setMotionPreference(pref: MotionUserPreference): void {
  currentMotionPreference = pref;
  if (pref === 'full') {
    autoLiteReason = null;
  }
  safeSet(MOTION_STORAGE_KEY, pref);
  applyMotionToDom(getEffectiveMotionMode());
  motionListeners.forEach((fn) => fn());
}

export function toggleMotionPreference(): MotionUserPreference {
  const next: MotionUserPreference = getEffectiveMotionMode() === 'full' ? 'lite' : 'full';
  setMotionPreference(next);
  return next;
}

export function subscribeMotion(fn: () => void): () => void {
  motionListeners.add(fn);
  return () => motionListeners.delete(fn);
}

function detectLowHardware(): string | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  if (nav.connection?.saveData) return 'Save-Data enabled';
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4) {
    return `CPU cores (${nav.hardwareConcurrency} <= 4)`;
  }
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) {
    return `Device RAM (${nav.deviceMemory}GB <= 4GB)`;
  }
  return null;
}

function runInitialFpsCheck() {
  if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') return;
  if (systemReducedMotion || currentMotionPreference === 'lite') return;

  window.setTimeout(() => {
    let frames = 0;
    const start = performance.now();
    const durationMs = 2000;

    const tick = (now: number) => {
      frames++;
      if (now - start < durationMs) {
        requestAnimationFrame(tick);
      } else {
        const elapsedSec = Math.max(0.1, (now - start) / 1000);
        const fps = Math.round(frames / elapsedSec);
        lastMeasuredFps = fps;
        if (fps < 45 && !safeGet(MOTION_STORAGE_KEY)) {
          autoLiteReason = `Measured ${fps} fps (< 45 fps)`;
          applyMotionToDom(getEffectiveMotionMode());
          motionListeners.forEach((fn) => fn());
        }
      }
    };

    requestAnimationFrame(tick);
  }, 1500);
}

export function initThemeAndMotion(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const reducedMql = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  systemReducedMotion = Boolean(reducedMql?.matches);
  reducedMql?.addEventListener?.('change', (e) => {
    systemReducedMotion = e.matches;
    applyMotionToDom(getEffectiveMotionMode());
    motionListeners.forEach((fn) => fn());
  });

  const storedMotion = safeGet(MOTION_STORAGE_KEY);
  if (storedMotion === 'lite' || storedMotion === 'full') {
    currentMotionPreference = storedMotion;
  } else {
    const lowHw = detectLowHardware();
    if (lowHw) {
      autoLiteReason = lowHw;
    }
  }

  applyMotionToDom(getEffectiveMotionMode());
  runInitialFpsCheck();
}
