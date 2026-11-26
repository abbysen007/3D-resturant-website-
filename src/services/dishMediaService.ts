/**
 * Dish Media, IndexedDB Override Store & Mandatory Gemini Vision QA Service
 *
 * Resolution chain for every dish:
 * (a) Static file /dishes/<slug>.webp or /dishes/<slug>.jpg if present
 * (b) Admin override stored in IndexedDB (Owner photo or AI photo) — ONLY displayed if Vision QA matches === true
 * (c) Offscreen <model-viewer> WebP poster rendered from the dish's own 3D model
 * (d) Plain --sand tile with the dish name
 */

import { Dish } from '../types/cafe';

export type DishImageSourceType = 'static' | 'owner' | 'ai' | '3d' | 'tile';
export type VisionQaStatus = 'verified' | 'rejected' | 'unverified';

export interface StoredDishMedia {
  dishId: string;
  slug: string;
  source: 'owner' | 'ai';
  dataUrl: string;
  qaStatus: VisionQaStatus;
  qaSeen: string;
  updatedAt: string;
}

export interface VisionQaResult {
  verified: boolean;
  matches: boolean;
  status: VisionQaStatus;
  seen: string;
}

const DB_NAME = 'tch_dish_media_v1';
const STORE_NAME = 'overrides';

const mediaCache = new Map<string, StoredDishMedia>();
const staticFileCache = new Map<string, string | null>();
const staticProbeInFlight = new Map<string, Promise<string | null>>();
const listeners = new Set<() => void>();
let idbLoaded = false;

function notifyMediaChanged() {
  listeners.forEach((fn) => fn());
}

export function subscribeDishMedia(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function openMediaDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'dishId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function hydrateDishMediaCache(): Promise<Map<string, StoredDishMedia>> {
  if (idbLoaded) return mediaCache;
  try {
    const db = await openMediaDb();
    if (!db) {
      idbLoaded = true;
      return mediaCache;
    }
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? (req.result as StoredDishMedia[]) : [];
          for (const row of rows) {
            if (row?.dishId && row?.dataUrl) {
              mediaCache.set(row.dishId, row);
            }
          }
          idbLoaded = true;
          resolve();
        };
        req.onerror = () => {
          idbLoaded = true;
          resolve();
        };
      } catch {
        idbLoaded = true;
        resolve();
      }
    });
    notifyMediaChanged();
  } catch {
    idbLoaded = true;
  }
  return mediaCache;
}

export function getStoredDishMediaSync(dishId: string): StoredDishMedia | null {
  return mediaCache.get(dishId) || null;
}

export function getAllStoredDishMediaSync(): StoredDishMedia[] {
  return Array.from(mediaCache.values());
}

/** Only returns the override photo if Vision QA explicitly verified matches === true */
export function getVerifiedOverrideSync(dishId: string): StoredDishMedia | null {
  const rec = mediaCache.get(dishId);
  if (!rec) return null;
  return rec.qaStatus === 'verified' ? rec : null;
}

export async function saveDishMediaRecord(record: StoredDishMedia): Promise<void> {
  mediaCache.set(record.dishId, record);
  try {
    const db = await openMediaDb();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
  } catch {
    // Ignore storage quota restrictions
  }
  notifyMediaChanged();
}

export async function clearDishMediaRecord(dishId: string): Promise<void> {
  mediaCache.delete(dishId);
  try {
    const db = await openMediaDb();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).delete(dishId);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
  } catch {
    // Ignore
  }
  notifyMediaChanged();
}

/** Probe static file /dishes/<slug>.webp then /dishes/<slug>.jpg */
export function getCachedStaticDishUrlSync(slug: string): string | null | undefined {
  if (!staticFileCache.has(slug)) return undefined;
  return staticFileCache.get(slug) ?? null;
}

export async function probeStaticDishPhoto(slug: string): Promise<string | null> {
  if (!slug) return null;
  if (staticFileCache.has(slug)) return staticFileCache.get(slug) ?? null;
  const existing = staticProbeInFlight.get(slug);
  if (existing) return existing;

  const task = (async () => {
    const candidates = [`/dishes/${slug}.webp`, `/dishes/${slug}.jpg`];
    for (const url of candidates) {
      try {
        const res = await fetch(url, { method: 'HEAD' });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.startsWith('image/')) {
          staticFileCache.set(slug, url);
          return url;
        }
      } catch {
        // Ignore missing static file
      }
    }
    staticFileCache.set(slug, null);
    return null;
  })().finally(() => {
    staticProbeInFlight.delete(slug);
  });

  staticProbeInFlight.set(slug, task);
  return task;
}

/**
 * Mandatory server-side Gemini Vision QA gate.
 * If API is unavailable or fails, returns status = 'unverified' (NEVER passes blindly).
 */
export async function runVisionQa(params: {
  dishName: string;
  category: string;
  description: string;
  imageDataUrl: string;
  is3DRender?: boolean;
}): Promise<VisionQaResult> {
  try {
    const res = await fetch('/api/vision-qa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      verified?: boolean;
      unverified?: boolean;
      matches?: boolean;
      seen?: string;
    } | null;

    if (!res.ok || !data || data.unverified || !data.verified) {
      return {
        verified: false,
        matches: false,
        status: 'unverified',
        seen: data?.seen || 'Vision QA API unavailable — falling back to 3D render',
      };
    }

    return {
      verified: true,
      matches: Boolean(data.matches),
      status: data.matches ? 'verified' : 'rejected',
      seen: data.seen || (data.matches ? 'Matches dish' : 'Does not match expected dish'),
    };
  } catch {
    return {
      verified: false,
      matches: false,
      status: 'unverified',
      seen: 'Vision QA network request unavailable — falling back to 3D render',
    };
  }
}

/**
 * Call server-side Gemini AI image generator (/api/generate-dish-image)
 * and immediately run mandatory Vision QA before storing in IndexedDB.
 */
export async function generateAndVerifyAiDishPhoto(
  dish: Dish,
  variantLabel?: string
): Promise<{
  ok: boolean;
  record?: StoredDishMedia;
  error?: string;
}> {
  try {
    const res = await fetch('/api/generate-dish-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dishName: dish.name,
        category: dish.category,
        description: dish.description,
        variantLabel,
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      dataUrl?: string;
      error?: string;
    } | null;

    if (!res.ok || !data?.ok || !data.dataUrl) {
      return {
        ok: false,
        error: data?.error || 'AI photo generation failed',
      };
    }

    const qa = await runVisionQa({
      dishName: dish.name,
      category: dish.category,
      description: dish.description,
      imageDataUrl: data.dataUrl,
      is3DRender: false,
    });

    const record: StoredDishMedia = {
      dishId: dish.id,
      slug: dish.slug,
      source: 'ai',
      dataUrl: data.dataUrl,
      qaStatus: qa.status,
      qaSeen: qa.seen,
      updatedAt: new Date().toISOString(),
    };

    await saveDishMediaRecord(record);
    return { ok: true, record };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error generating AI photo',
    };
  }
}

/**
 * Upload an owner photo, compress to WebP, and run mandatory Vision QA.
 */
export async function uploadAndVerifyOwnerDishPhoto(
  dish: Dish,
  compressedDataUrl: string
): Promise<StoredDishMedia> {
  const qa = await runVisionQa({
    dishName: dish.name,
    category: dish.category,
    description: dish.description,
    imageDataUrl: compressedDataUrl,
    is3DRender: false,
  });

  const record: StoredDishMedia = {
    dishId: dish.id,
    slug: dish.slug,
    source: 'owner',
    dataUrl: compressedDataUrl,
    qaStatus: qa.status,
    qaSeen: qa.seen,
    updatedAt: new Date().toISOString(),
  };

  await saveDishMediaRecord(record);
  return record;
}

/** Determine the active displayed source badge for a dish */
export function getActiveImageSourceBadge(dish: Dish): {
  type: DishImageSourceType;
  label: string;
  qaStatus?: VisionQaStatus;
  qaSeen?: string;
} {
  const staticHit = getCachedStaticDishUrlSync(dish.slug);
  if (staticHit) {
    return { type: 'static', label: 'Owner photo' };
  }
  const stored = getStoredDishMediaSync(dish.id);
  if (stored) {
    if (stored.qaStatus === 'verified') {
      return {
        type: stored.source,
        label: stored.source === 'owner' ? 'Owner photo' : 'AI photo',
        qaStatus: 'verified',
        qaSeen: stored.qaSeen,
      };
    }
    return {
      type: '3d',
      label: '3D render',
      qaStatus: stored.qaStatus,
      qaSeen: stored.qaSeen,
    };
  }
  return { type: '3d', label: '3D render' };
}

/** Check if any forbidden stock-photo URL exists in a string */
export function isForbiddenStockUrl(url?: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return (
    lower.includes('unsplash.com') ||
    lower.includes('pexels.com') ||
    lower.includes('pixabay.com') ||
    lower.includes('shutterstock.com') ||
    lower.includes('gettyimages.com') ||
    lower.startsWith('data:image/svg')
  );
}
