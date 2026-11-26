/**
 * Sequential 3D WebP Poster Generator for Triveni Coffee Houzz
 * Renders transparent ~640px WebP posters from each dish's own procedural 3D model
 * via a single shared offscreen <model-viewer>, cached in memory + IndexedDB (with try/catch).
 * ZERO stock photos and ZERO SVG dish illustrations are ever produced.
 */

import { Dish } from '../types/cafe';
import { generateDishGlb } from './proceduralModelService';

const DB_NAME = 'tch_3d_posters_v2';
const STORE_NAME = 'posters';
const MODEL_VIEWER_CDN =
  'https://ajax.googleapis.com/ajax/libs/model-viewer/3.5.0/model-viewer.min.js';

const memoryCache = new Map<string, string>();
const pendingMap = new Map<string, Promise<string | null>>();

let queueTail: Promise<void> = Promise.resolve();
let modelViewerScriptPromise: Promise<boolean> | null = null;
let sharedViewerEl: (HTMLElement & {
  src?: string;
  toDataURL?: (type?: string, quality?: number) => string;
  toBlob?: (options?: { mimeType?: string; qualityArgument?: number; idealAspect?: boolean }) => Promise<Blob>;
}) | null = null;

function openPosterDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readPosterFromIdb(key: string): Promise<string | null> {
  try {
    const db = await openPosterDb();
    if (!db) return null;
    return await new Promise<string | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => {
          const val = req.result;
          resolve(
            typeof val === 'string' &&
              (val.startsWith('data:image/webp') || val.startsWith('data:image/png'))
              ? val
              : null
          );
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  } catch {
    return null;
  }
}

async function writePosterToIdb(key: string, dataUrl: string): Promise<void> {
  try {
    const db = await openPosterDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(dataUrl, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function ensureModelViewerLoaded(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof customElements === 'undefined') {
    return Promise.resolve(false);
  }
  if (customElements.get('model-viewer')) {
    return Promise.resolve(true);
  }

  const win = window as Window & { __tchModelViewerPromise?: Promise<boolean> };
  if (win.__tchModelViewerPromise) {
    return win.__tchModelViewerPromise;
  }

  if (!modelViewerScriptPromise) {
    modelViewerScriptPromise = new Promise<boolean>((resolve) => {
      // Check if ANY script loading model-viewer is already in the document
      const existing = document.querySelector<HTMLScriptElement>(
        'script[src*="model-viewer"]'
      );
      if (existing) {
        if (customElements.get('model-viewer')) {
          resolve(true);
          return;
        }
        customElements
          .whenDefined('model-viewer')
          .then(() => resolve(true))
          .catch(() => resolve(false));
        return;
      }

      const script = document.createElement('script');
      script.type = 'module';
      script.src = MODEL_VIEWER_CDN;
      script.dataset.tchModelViewer = 'true';
      script.onload = () => {
        customElements
          .whenDefined('model-viewer')
          .then(() => resolve(true))
          .catch(() => resolve(false));
      };
      script.onerror = () => {
        delete win.__tchModelViewerPromise;
        modelViewerScriptPromise = null;
        resolve(false);
      };
      document.head.appendChild(script);
    });
    win.__tchModelViewerPromise = modelViewerScriptPromise;
  }

  return modelViewerScriptPromise;
}

function getOffscreenViewer() {
  if (sharedViewerEl && document.body.contains(sharedViewerEl)) {
    return sharedViewerEl;
  }
  const el = document.createElement('model-viewer') as HTMLElement & {
    src?: string;
    toDataURL?: (type?: string, quality?: number) => string;
    toBlob?: (options?: {
      mimeType?: string;
      qualityArgument?: number;
      idealAspect?: boolean;
    }) => Promise<Blob>;
  };
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('camera-orbit', '26deg 62deg 106%');
  el.setAttribute('shadow-intensity', '0.9');
  el.setAttribute('shadow-softness', '0.85');
  el.setAttribute('exposure', '1.12');
  el.setAttribute('environment-image', 'neutral');
  el.setAttribute('interaction-prompt', 'none');
  el.style.position = 'fixed';
  el.style.left = '-9999px';
  el.style.top = '-9999px';
  el.style.width = '640px';
  el.style.height = '480px';
  el.style.opacity = '0';
  el.style.pointerEvents = 'none';
  el.style.background = 'transparent';
  document.body.appendChild(el);
  sharedViewerEl = el;
  return el;
}

function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () =>
      resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

/** Downscale/encode captured blob to WebP ~640px with transparent background */
async function normalizeToWebpDataUrl(rawUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = 640;
        const h = 480;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const webp = canvas.toDataURL('image/webp', 0.88);
        resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png'));
      } catch {
        resolve(rawUrl);
      }
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

async function captureDishPosterSequential(
  dish: Dish,
  variantLabel?: string
): Promise<string | null> {
  try {
    const ready = await ensureModelViewerLoaded();
    if (!ready) return null;

    const glbUrl = dish.modelSrc?.trim() || (await generateDishGlb(dish, variantLabel));
    if (!glbUrl) return null;

    const viewer = getOffscreenViewer();

    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        cleanup();
        reject(new Error('Offscreen model-viewer timeout'));
      }, 9000);

      const onLoad = () => {
        cleanup();
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      };
      const onError = () => {
        cleanup();
        reject(new Error('Offscreen model-viewer load error'));
      };
      const cleanup = () => {
        window.clearTimeout(timeout);
        viewer.removeEventListener('load', onLoad);
        viewer.removeEventListener('error', onError);
      };

      viewer.addEventListener('load', onLoad, { once: true });
      viewer.addEventListener('error', onError, { once: true });
      viewer.setAttribute('src', glbUrl);
    });

    let rawUrl: string | null = null;
    if (typeof viewer.toBlob === 'function') {
      const blob = await viewer.toBlob({
        mimeType: 'image/webp',
        qualityArgument: 0.88,
        idealAspect: true,
      });
      rawUrl = await blobToDataUrl(blob);
    } else if (typeof viewer.toDataURL === 'function') {
      rawUrl = viewer.toDataURL('image/webp', 0.88);
    }

    if (!rawUrl) return null;
    if (rawUrl.startsWith('data:image/webp')) {
      return rawUrl;
    }
    return await normalizeToWebpDataUrl(rawUrl);
  } catch {
    return null;
  }
}

export function getCachedDishPosterSync(dishId: string, variantLabel?: string): string | null {
  const key = `${dishId}::${variantLabel || 'default'}`;
  return memoryCache.get(key) || null;
}

export function getOrGenerateDishPoster(
  dish: Dish,
  variantLabel?: string
): Promise<string | null> {
  const key = `${dish.id}::${variantLabel || 'default'}`;
  const mem = memoryCache.get(key);
  if (mem) return Promise.resolve(mem);

  const existing = pendingMap.get(key);
  if (existing) return existing;

  const task = (async () => {
    const idbHit = await readPosterFromIdb(key);
    if (idbHit) {
      memoryCache.set(key, idbHit);
      return idbHit;
    }

    let result: string | null = null;
    await new Promise<void>((resolve) => {
      queueTail = queueTail.then(async () => {
        try {
          result = await captureDishPosterSequential(dish, variantLabel);
        } finally {
          resolve();
        }
      });
    });

    if (result) {
      memoryCache.set(key, result);
      await writePosterToIdb(key, result);
    }
    return result;
  })().finally(() => {
    pendingMap.delete(key);
  });

  pendingMap.set(key, task);
  return task;
}

export async function clearAllCachedPosters(): Promise<void> {
  memoryCache.clear();
  try {
    const db = await openPosterDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {
    // Ignore
  }
}
