/**
 * Shared White & Blue Map Theme for Leaflet across:
 * Checkout (DeliveryLocationPicker), Live Order Tracking (LiveDeliveryMap),
 * Admin Settings (Cafe Pin Verification), and Admin Order Drawer.
 * Identical crisp light map styling in both Light and Dark site themes.
 */

export const MAP_PALETTE = {
  white: '#FFFFFF',
  lightBlue: '#E6F0FF',
  border: '#D6E4FF',
  blue: '#1E6BFF',
  deepBlue: '#0B3D91',
  text: '#0B1F4A',
  radiusFill: 'rgba(30, 107, 255, 0.08)',
  accuracyFill: 'rgba(30, 107, 255, 0.15)',
} as const;

export const CARTO_LIGHT_TILES =
  'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
export const OSM_FALLBACK_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const CARTO_ATTRIBUTION = '© OpenStreetMap contributors © CARTO';

const LEAFLET_JS_CDNS = [
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js',
];
const LEAFLET_CSS_CDN = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';

let leafletLoadPromise: Promise<any> | null = null;

/** Resolve Leaflet global L, dynamically injecting with multi-CDN fallback if needed */
export function ensureLeafletLoaded(): Promise<any> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if ((window as any).L) {
    return Promise.resolve((window as any).L);
  }
  if (leafletLoadPromise) return leafletLoadPromise;

  leafletLoadPromise = new Promise((resolve, reject) => {
    // Ensure Leaflet CSS is present
    if (!document.querySelector('link[href*="leaflet.css"]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = LEAFLET_CSS_CDN;
      link.crossOrigin = '';
      document.head.appendChild(link);
    }

    const tryLoadScript = (idx: number) => {
      if ((window as any).L) {
        resolve((window as any).L);
        return;
      }
      if (idx >= LEAFLET_JS_CDNS.length) {
        leafletLoadPromise = null;
        reject(new Error('Leaflet failed to load from CDNs'));
        return;
      }
      const script = document.createElement('script');
      script.src = LEAFLET_JS_CDNS[idx];
      script.async = true;
      script.crossOrigin = '';
      script.onload = () => {
        if ((window as any).L) {
          resolve((window as any).L);
        } else {
          tryLoadScript(idx + 1);
        }
      };
      script.onerror = () => {
        script.remove();
        tryLoadScript(idx + 1);
      };
      document.head.appendChild(script);
    };

    // If a Leaflet <script> tag from index.html is already loading, wait briefly first
    const existingScript = document.querySelector('script[src*="leaflet.js"]');
    if (existingScript) {
      let checks = 0;
      const poll = window.setInterval(() => {
        checks++;
        if ((window as any).L) {
          window.clearInterval(poll);
          resolve((window as any).L);
        } else if (checks >= 25) {
          window.clearInterval(poll);
          tryLoadScript(1); // Fallback to jsDelivr
        }
      }, 100);
    } else {
      tryLoadScript(0);
    }
  });

  return leafletLoadPromise;
}

/** Attach CartoDB Positron light_all tiles with automatic fallback to standard OSM (no dark filter) */
export function addWhiteBlueTileLayer(L: any, map: any) {
  let fellBack = false;
  let errorCount = 0;

  const primaryLayer = L.tileLayer(CARTO_LIGHT_TILES, {
    attribution: CARTO_ATTRIBUTION,
    subdomains: 'abcd',
    maxZoom: 19,
  }).addTo(map);

  primaryLayer.on('tileerror', () => {
    errorCount++;
    if (!fellBack && errorCount >= 3) {
      fellBack = true;
      try {
        map.removeLayer(primaryLayer);
      } catch {
        // Ignore
      }
      L.tileLayer(OSM_FALLBACK_TILES, {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);
    }
  });

  return primaryLayer;
}

/** Custom SVG Cafe Pin: Blue pin with white coffee cup icon and label */
export function createCafeMarkerIcon(L: any, cafeName = 'Triveni Coffee Houzz') {
  return L.divIcon({
    className: 'tch-map-marker-cafe',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">
        <div style="background:#FFFFFF;color:#0B1F4A;border:1.5px solid #1E6BFF;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(11,61,145,0.18);margin-bottom:4px;">
          ${cafeName}
        </div>
        <svg width="36" height="44" viewBox="0 0 36 44" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 4px 8px rgba(11,61,145,0.32));">
          <path d="M18 1C8.611 1 1 8.611 1 18c0 11.7 15.2 23.6 16.3 24.4a1.2 1.2 0 0 0 1.4 0C19.8 41.6 35 29.7 35 18 35 8.611 27.389 1 18 1z" fill="#1E6BFF" stroke="#FFFFFF" stroke-width="2"/>
          <path d="M11.5 14.5h10v5.5a4.5 4.5 0 0 1-4.5 4.5h-1a4.5 4.5 0 0 1-4.5-4.5v-5.5zm10 1.5h2a2.5 2.5 0 0 1 0 5h-2" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M14.5 11.5c0-1.2 1.2-1.2 1.2-2.4m3 2.4c0-1.2 1.2-1.2 1.2-2.4" stroke="#E6F0FF" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/** Custom SVG Customer Pin: White pin with deep-blue ring and label "You" */
export function createCustomerMarkerIcon(L: any, label = 'You') {
  return L.divIcon({
    className: 'tch-map-marker-customer',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">
        <div style="background:#0B3D91;color:#FFFFFF;border:1.5px solid #FFFFFF;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(11,61,145,0.24);margin-bottom:4px;">
          ${label}
        </div>
        <svg width="34" height="42" viewBox="0 0 34 42" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 4px 8px rgba(11,61,145,0.28));">
          <path d="M17 1.5C8.44 1.5 1.5 8.44 1.5 17c0 10.9 14.1 22 14.9 22.6a1 1 0 0 0 1.2 0C18.4 39 32.5 27.9 32.5 17 32.5 8.44 25.56 1.5 17 1.5z" fill="#FFFFFF" stroke="#0B3D91" stroke-width="3"/>
          <circle cx="17" cy="16.5" r="5.5" fill="#1E6BFF" stroke="#E6F0FF" stroke-width="2"/>
        </svg>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/** Custom SVG Rider Marker: Blue circle with white scooter icon */
export function createRiderMarkerIcon(L: any) {
  return L.divIcon({
    className: 'tch-map-marker-rider',
    html: `
      <div style="width:42px;height:42px;border-radius:50%;background:#1E6BFF;border:3px solid #FFFFFF;box-shadow:0 6px 16px rgba(11,61,145,0.38);display:flex;align-items:center;justify-content:center;transform:translate(-50%,-50%);">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="6.5" cy="17.5" r="2.5"/>
          <circle cx="17.5" cy="17.5" r="2.5"/>
          <path d="M9 17.5h6l2-7h-4l-1.5-3.5H15"/>
          <path d="M6.5 15L9 11h3"/>
        </svg>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/** Draw the 15 km delivery radius circle in dashed blue */
export function createDeliveryRadiusCircle(
  L: any,
  map: any,
  lat: number,
  lng: number,
  radiusKm: number
) {
  return L.circle([lat, lng], {
    radius: radiusKm * 1000,
    color: MAP_PALETTE.blue,
    weight: 2,
    dashArray: '8 6',
    fillColor: MAP_PALETTE.blue,
    fillOpacity: 0.08,
  }).addTo(map);
}

/** Draw blue dashed delivery route polyline */
export function createDeliveryRoutePolyline(
  L: any,
  map: any,
  coords: [number, number][]
) {
  return L.polyline(coords, {
    color: MAP_PALETTE.blue,
    weight: 3.5,
    dashArray: '8 8',
    opacity: 0.9,
  }).addTo(map);
}
