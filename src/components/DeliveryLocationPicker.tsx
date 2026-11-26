import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MapPin,
  LocateFixed,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Search,
  Crosshair,
  ExternalLink,
  ShieldCheck,
  Store,
  UtensilsCrossed,
  BookmarkCheck,
} from 'lucide-react';
import { DeliveryLocation } from '../types/cafe';
import {
  getSettings,
  getSavedCustomerAddress,
  saveCustomerAddress,
} from '../services/dataService';
import {
  isWithinDeliveryRadius,
  getDeliveryFeeForDistance,
  buildGoogleMapsPinUrl,
  fetchOsrmDrivingRoute,
} from '../services/orderService';
import {
  ensureLeafletLoaded,
  addWhiteBlueTileLayer,
  createCafeMarkerIcon,
  createCustomerMarkerIcon,
  createDeliveryRadiusCircle,
  MAP_PALETTE,
} from '../utils/mapTheme';

interface DeliveryLocationPickerProps {
  subtotal?: number;
  initialLocation?: DeliveryLocation | null;
  onLocationConfirmed: (loc: DeliveryLocation | null, isValid: boolean) => void;
  onSwitchOrderMode?: (mode: 'pickup' | 'dine-in') => void;
}

interface NominatimHit {
  display_name: string;
  lat: string;
  lon: string;
}

const reverseGeoCache = new Map<string, string>();
let lastNominatimCallTs = 0;

export const DeliveryLocationPicker: React.FC<DeliveryLocationPickerProps> = ({
  subtotal = 0,
  initialLocation,
  onLocationConfirmed,
  onSwitchOrderMode,
}) => {
  const settings = getSettings();
  const cafeLat = settings.cafeLat ?? settings.coordinates.lat;
  const cafeLng = settings.cafeLng ?? settings.coordinates.lng;
  const deliveryRadiusKm = settings.deliveryRadiusKm || 15;

  const savedAddr = useRef(getSavedCustomerAddress());

  // NO preset customer pin and NO prefilled address when opening fresh
  const [pinPos, setPinPos] = useState<{ lat: number; lng: number } | null>(
    initialLocation ? { lat: initialLocation.lat, lng: initialLocation.lng } : null
  );
  const [confirmed, setConfirmed] = useState<boolean>(Boolean(initialLocation));

  const [address, setAddress] = useState<string>(initialLocation?.address ?? '');
  const [flatDetails, setFlatDetails] = useState<string>(initialLocation?.flatDetails ?? '');
  const [landmark, setLandmark] = useState<string>(initialLocation?.landmark ?? '');
  const [saveOnDevice, setSaveOnDevice] = useState<boolean>(false);

  // GPS state
  const [locating, setLocating] = useState(false);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(
    initialLocation?.accuracyMeters ?? null
  );
  const [geoError, setGeoError] = useState<string | null>(null);
  const [iframeBlocked, setIframeBlocked] = useState(false);

  // Search box state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<NominatimHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [geocodingPin, setGeocodingPin] = useState(false);

  // OSRM driving route state
  const [roadInfo, setRoadInfo] = useState<{ roadKm: number; driveMinutes: number } | null>(null);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const radiusCircleRef = useRef<any>(null);
  const accuracyCircleRef = useRef<any>(null);
  const addressTextareaRef = useRef<HTMLTextAreaElement>(null);
  const watchIdRef = useRef<number | null>(null);
  const watchTimerRef = useRef<number | null>(null);
  const reverseTimerRef = useRef<number | null>(null);

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  // Auto-grow street address textarea
  useEffect(() => {
    const el = addressTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(58, Math.min(136, el.scrollHeight))}px`;
  }, [address]);

  // Authoritative Haversine radius check (only when pin is placed)
  const radiusCheck = pinPos
    ? isWithinDeliveryRadius(pinPos.lat, pinPos.lng, settings)
    : null;
  const withinRadius = radiusCheck ? radiusCheck.allowed : false;
  const distanceKm = radiusCheck ? radiusCheck.distanceKm : 0;
  const deliveryFee =
    pinPos && withinRadius ? getDeliveryFeeForDistance(distanceKm, settings, subtotal) : 0;

  const prepMins = settings.estimatedPrepTimeMinutes || 18;
  const travelMins = roadInfo
    ? Math.max(5, roadInfo.driveMinutes)
    : Math.max(5, Math.round(distanceKm * 3.5));
  const totalEtaMins = prepMins + travelMins;

  const fallbackCoordLabel = (la: number, ln: number) =>
    `Pinned location (${la.toFixed(5)}, ${ln.toFixed(5)})`;

  // Debounced, cached, <=1 req/s reverse geocode
  const scheduleReverseGeocode = useCallback((newLat: number, newLng: number) => {
    if (reverseTimerRef.current) {
      window.clearTimeout(reverseTimerRef.current);
    }

    const cacheKey = `${newLat.toFixed(4)},${newLng.toFixed(4)}`;
    const cached = reverseGeoCache.get(cacheKey);
    if (cached) {
      setAddress(cached);
      setGeocodingPin(false);
      return;
    }

    setGeocodingPin(true);
    const now = Date.now();
    const minWait = Math.max(600, 1050 - (now - lastNominatimCallTs));

    reverseTimerRef.current = window.setTimeout(async () => {
      lastNominatimCallTs = Date.now();
      try {
        const resp = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&zoom=18&addressdetails=1&lat=${newLat}&lon=${newLng}`,
          { headers: { Accept: 'application/json' } }
        );
        if (!resp.ok) throw new Error('Reverse geocode failed');
        const data = await resp.json();
        const resolved =
          typeof data?.display_name === 'string' && data.display_name.trim().length > 0
            ? data.display_name.trim()
            : fallbackCoordLabel(newLat, newLng);
        reverseGeoCache.set(cacheKey, resolved);
        setAddress(resolved);
      } catch {
        setAddress((prev) =>
          prev.trim().length >= 4 ? prev : fallbackCoordLabel(newLat, newLng)
        );
      } finally {
        setGeocodingPin(false);
      }
    }, minWait);
  }, []);

  const stopGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (watchTimerRef.current !== null) {
      window.clearTimeout(watchTimerRef.current);
      watchTimerRef.current = null;
    }
    setLocating(false);
  }, []);

  useEffect(() => {
    return () => {
      stopGpsWatch();
      if (reverseTimerRef.current) window.clearTimeout(reverseTimerRef.current);
    };
  }, [stopGpsWatch]);

  // Fetch OSRM driving route when pin moves within radius
  useEffect(() => {
    if (!pinPos || !withinRadius) {
      setRoadInfo(null);
      return;
    }
    let cancelled = false;
    const t = window.setTimeout(async () => {
      const route = await fetchOsrmDrivingRoute(cafeLat, cafeLng, pinPos.lat, pinPos.lng);
      if (!cancelled) {
        setRoadInfo(route);
      }
    }, 650);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [cafeLat, cafeLng, pinPos, withinRadius]);

  // Place or move customer pin on map (always resets confirmation until customer taps Confirm)
  const placeOrMovePin = useCallback(
    (
      nextLat: number,
      nextLng: number,
      options?: {
        acc?: number | null;
        zoom?: number;
        skipGeocode?: boolean;
        autoFit?: boolean;
      }
    ) => {
      const L = window.L;
      setPinPos({ lat: nextLat, lng: nextLng });
      setConfirmed(false);
      setAccuracyMeters(options?.acc ?? null);

      const map = mapInstanceRef.current;
      if (L && map) {
        if (!markerRef.current) {
          const customerIcon = createCustomerMarkerIcon(L, 'You');
          const marker = L.marker([nextLat, nextLng], {
            draggable: true,
            icon: customerIcon,
          }).addTo(map);

          marker.on('dragend', () => {
            const pos = marker.getLatLng();
            setPinPos({ lat: pos.lat, lng: pos.lng });
            setConfirmed(false);
            setAccuracyMeters(null);
            if (accuracyCircleRef.current) {
              accuracyCircleRef.current.remove();
              accuracyCircleRef.current = null;
            }
            scheduleReverseGeocode(pos.lat, pos.lng);
          });
          markerRef.current = marker;
        } else {
          markerRef.current.setLatLng([nextLat, nextLng]);
        }

        if (accuracyCircleRef.current) {
          accuracyCircleRef.current.remove();
          accuracyCircleRef.current = null;
        }
        if (options?.acc && options.acc > 0) {
          accuracyCircleRef.current = L.circle([nextLat, nextLng], {
            radius: options.acc,
            color: MAP_PALETTE.blue,
            weight: 1.5,
            fillColor: MAP_PALETTE.blue,
            fillOpacity: 0.14,
            interactive: false,
          }).addTo(map);
        }

        if (options?.zoom) {
          map.setView([nextLat, nextLng], options.zoom);
        } else if (options?.autoFit) {
          const bounds = L.latLngBounds([
            [cafeLat, cafeLng],
            [nextLat, nextLng],
          ]);
          map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
        }
      }

      if (!options?.skipGeocode) {
        scheduleReverseGeocode(nextLat, nextLng);
      }
    },
    [cafeLat, cafeLng, scheduleReverseGeocode]
  );

  // Initialize White & Blue Leaflet map showing Cafe + 15 km dashed blue circle ONLY when no pin exists
  useEffect(() => {
    let cancelled = false;
    let resizeTimer = 0;

    ensureLeafletLoaded()
      .then((L: any) => {
        if (cancelled || !mapContainerRef.current || mapInstanceRef.current) return;

        const map = L.map(mapContainerRef.current, {
          center: [cafeLat, cafeLng],
          zoom: 11,
          zoomControl: true,
        });

        addWhiteBlueTileLayer(L, map);

        // 15 km dashed blue delivery radius circle
        const circle = createDeliveryRadiusCircle(L, map, cafeLat, cafeLng, deliveryRadiusKm);
        radiusCircleRef.current = circle;

        // Cafe marker (blue pin with coffee cup + label)
        L.marker([cafeLat, cafeLng], {
          icon: createCafeMarkerIcon(L, settings.cafeName),
        }).addTo(map);

        // If an already-confirmed location was passed back from Review step, render it; otherwise fit the 15 km circle
        if (initialLocation) {
          const marker = L.marker([initialLocation.lat, initialLocation.lng], {
            draggable: true,
            icon: createCustomerMarkerIcon(L, 'You'),
          }).addTo(map);

          marker.on('dragend', () => {
            const pos = marker.getLatLng();
            setPinPos({ lat: pos.lat, lng: pos.lng });
            setConfirmed(false);
            setAccuracyMeters(null);
            scheduleReverseGeocode(pos.lat, pos.lng);
          });
          markerRef.current = marker;

          const bounds = L.latLngBounds([
            [cafeLat, cafeLng],
            [initialLocation.lat, initialLocation.lng],
          ]);
          map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
        } else {
          map.fitBounds(circle.getBounds(), { padding: [18, 18] });
        }

        map.on('click', (e: L.LeafletMouseEvent) => {
          placeOrMovePin(e.latlng.lat, e.latlng.lng, { acc: null });
        });

        mapInstanceRef.current = map;

        resizeTimer = window.setTimeout(() => {
          if (cancelled) return;
          map.invalidateSize();
          if (!initialLocation && radiusCircleRef.current) {
            map.fitBounds(radiusCircleRef.current.getBounds(), { padding: [18, 18] });
          }
        }, 260);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (resizeTimer) window.clearTimeout(resizeTimer);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      markerRef.current = null;
      radiusCircleRef.current = null;
      accuracyCircleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cafeLat, cafeLng, deliveryRadiusKm, settings.cafeName]);

  // Emit confirmed location ONLY when user explicitly confirmed a valid in-radius pin + address
  useEffect(() => {
    const trimmedAddr = address.trim();
    const isReady = Boolean(pinPos) && withinRadius && trimmedAddr.length >= 4 && confirmed;

    if (isReady && pinPos) {
      const fullAddress = [flatDetails.trim(), trimmedAddr, landmark.trim()]
        .filter(Boolean)
        .join(', ');

      if (saveOnDevice) {
        saveCustomerAddress({
          lat: pinPos.lat,
          lng: pinPos.lng,
          address: trimmedAddr,
          flatDetails: flatDetails.trim() || undefined,
          landmark: landmark.trim() || undefined,
        });
      }

      onLocationConfirmed(
        {
          lat: pinPos.lat,
          lng: pinPos.lng,
          address: fullAddress,
          flatDetails: flatDetails.trim() || undefined,
          landmark: landmark.trim() || undefined,
          distanceKm,
          roadDistanceKm: roadInfo?.roadKm,
          accuracyMeters: accuracyMeters ?? undefined,
          deliveryFee,
          estimatedMinutes: totalEtaMins,
          mapsUrl: buildGoogleMapsPinUrl(pinPos.lat, pinPos.lng),
        },
        true
      );
    } else {
      onLocationConfirmed(null, false);
    }
  }, [
    pinPos,
    confirmed,
    address,
    flatDetails,
    landmark,
    distanceKm,
    roadInfo?.roadKm,
    accuracyMeters,
    deliveryFee,
    totalEtaMins,
    withinRadius,
    saveOnDevice,
    onLocationConfirmed,
  ]);

  // High-accuracy GPS detection using watchPosition
  const handleDetectLocation = () => {
    setGeoError(null);
    setIframeBlocked(false);

    if (
      typeof window !== 'undefined' &&
      !window.isSecureContext &&
      window.location.hostname !== 'localhost'
    ) {
      setGeoError(
        'GPS requires a secure HTTPS connection. Please search your area or tap the map instead.'
      );
      return;
    }

    if (!navigator.geolocation) {
      setGeoError(
        'Location detection is not supported by your browser. Search or tap the map below.'
      );
      return;
    }

    stopGpsWatch();
    setLocating(true);

    let bestAccuracy = Number.POSITIVE_INFINITY;
    let receivedFix = false;

    watchTimerRef.current = window.setTimeout(() => {
      if (!receivedFix) {
        setGeoError(
          'GPS took too long to lock. Move near a window, search your landmark, or tap the map.'
        );
      }
      stopGpsWatch();
    }, 12000);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        const acc = Math.round(pos.coords.accuracy || 0);
        receivedFix = true;

        if (acc < bestAccuracy || bestAccuracy === Number.POSITIVE_INFINITY) {
          bestAccuracy = acc;
          placeOrMovePin(nextLat, nextLng, { acc, zoom: 16 });
        }

        if (acc > 0 && acc <= 25) {
          stopGpsWatch();
        }
      },
      (err) => {
        stopGpsWatch();
        if (err.code === err.PERMISSION_DENIED) {
          if (isInIframe) {
            setIframeBlocked(true);
            setGeoError(
              'Location is blocked in this preview frame. Open the site in its own tab, or search/tap the map.'
            );
          } else {
            setGeoError(
              'Location permission was denied. Enable it in browser settings, or search and tap the map.'
            );
          }
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoError('Could not read GPS signal. Search your area or tap the map.');
        } else if (err.code === err.TIMEOUT) {
          setGeoError('Location request timed out. Search your area or tap the map.');
        } else {
          setGeoError('Could not detect GPS location. Search your area or tap the map.');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  // Nominatim search biased to 15 km viewbox around cafe
  const handleSearchAddress = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;

    setSearching(true);
    setGeoError(null);
    try {
      const dLat = 0.14;
      const dLng = 0.15;
      const viewbox = `${(cafeLng - dLng).toFixed(4)},${(cafeLat + dLat).toFixed(4)},${(
        cafeLng + dLng
      ).toFixed(4)},${(cafeLat - dLat).toFixed(4)}`;

      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=in&viewbox=${viewbox}&q=${encodeURIComponent(
        q
      )}`;
      const resp = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!resp.ok) throw new Error('Search unavailable');
      const hits: NominatimHit[] = await resp.json();
      setSearchResults(hits);
      if (hits.length === 0) {
        setGeoError('No matching places found nearby. Try a landmark name or tap the map.');
      }
    } catch {
      setGeoError('Search is temporarily unavailable. Tap the map to drop your pin.');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSearchResult = (hit: NominatimHit) => {
    const nextLat = Number(hit.lat);
    const nextLng = Number(hit.lon);
    if (!Number.isFinite(nextLat) || !Number.isFinite(nextLng)) return;
    setAddress(hit.display_name);
    setSearchResults([]);
    setSearchQuery('');
    placeOrMovePin(nextLat, nextLng, { acc: null, zoom: 16, skipGeocode: true });
  };

  const handleUseSavedAddress = () => {
    const s = savedAddr.current;
    if (!s) return;
    setAddress(s.address);
    setFlatDetails(s.flatDetails ?? '');
    setLandmark(s.landmark ?? '');
    placeOrMovePin(s.lat, s.lng, { acc: null, zoom: 16, skipGeocode: true });
  };

  const handleRecenter = () => {
    const map = mapInstanceRef.current;
    const L = window.L;
    if (!map || !L) return;
    if (pinPos && withinRadius) {
      const bounds = L.latLngBounds([
        [cafeLat, cafeLng],
        [pinPos.lat, pinPos.lng],
      ]);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    } else if (pinPos) {
      map.setView([pinPos.lat, pinPos.lng], 14);
    } else if (radiusCircleRef.current) {
      map.fitBounds(radiusCircleRef.current.getBounds(), { padding: [18, 18] });
    }
  };

  const canConfirmLocation = Boolean(pinPos) && withinRadius && address.trim().length >= 4;

  const accuracyBadge =
    accuracyMeters !== null
      ? accuracyMeters <= 30
        ? {
            cls: 'bg-mint/12 border-mint/35 text-mint',
            text: `GPS accurate to ±${accuracyMeters}m`,
          }
        : accuracyMeters <= 100
        ? {
            cls: 'bg-accent-soft border-accent text-ink',
            text: `Approximate GPS (±${accuracyMeters}m) — drag pin if needed`,
          }
        : {
            cls: 'bg-danger/10 border-danger/35 text-danger',
            text: `Low accuracy (±${accuracyMeters}m). Tap the map to place your exact doorstep.`,
          }
      : null;

  return (
    <div className="p-4 rounded-2xl bg-surface-2 border border-line space-y-3.5">
      {/* Header + GPS CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-primary font-bold">
          <MapPin className="w-4 h-4" />
          <span>Delivery Pin ({deliveryRadiusKm} km radius)</span>
        </div>

        <button
          type="button"
          onClick={locating ? stopGpsWatch : handleDetectLocation}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-full bg-surface border border-sky text-sky hover:bg-sky hover:text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs"
        >
          {locating ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Refining GPS...</span>
            </>
          ) : (
            <>
              <LocateFixed className="w-3.5 h-3.5" />
              <span>Use my current location</span>
            </>
          )}
        </button>
      </div>

      {/* Optional one-tap saved address helper (never prefilled automatically) */}
      {savedAddr.current && !pinPos && (
        <button
          type="button"
          onClick={handleUseSavedAddress}
          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-surface border border-line hover:border-primary/40 text-left flex items-center gap-2.5 text-xs text-ink transition-colors cursor-pointer"
        >
          <BookmarkCheck className="w-4 h-4 text-primary shrink-0" />
          <span className="truncate flex-1">
            Use saved address: <strong>{savedAddr.current.address}</strong>
          </span>
        </button>
      )}

      {/* Search Area / Landmark */}
      <div className="relative">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSearchAddress();
                }
              }}
              placeholder="Search area or landmark"
              className="w-full min-h-[48px] pl-10 pr-3 py-2.5 rounded-xl bg-surface border border-line text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-primary"
            />
          </div>
          <button
            type="button"
            onClick={() => handleSearchAddress()}
            disabled={searching}
            className="min-h-[48px] px-4 rounded-xl bg-primary hover:bg-primary-hover text-on-primary text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Find'}
          </button>
        </div>

        {searchResults.length > 0 && (
          <div className="mt-1.5 rounded-xl bg-surface border border-line divide-y divide-line shadow-lg overflow-hidden z-20 relative">
            {searchResults.map((hit, idx) => (
              <button
                key={`${hit.lat}-${hit.lon}-${idx}`}
                type="button"
                onClick={() => handleSelectSearchResult(hit)}
                className="w-full text-left px-3.5 py-2.5 text-sm text-ink hover:bg-surface-2 transition-colors flex items-start gap-2 cursor-pointer"
              >
                <MapPin className="w-4 h-4 text-sky shrink-0 mt-0.5" />
                <span className="line-clamp-2">{hit.display_name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* White & Blue Interactive Map + Legend + Recenter */}
      <div className="tch-map-card relative">
        <div ref={mapContainerRef} className="w-full h-56 z-0" />
        <div className="tch-map-tint" aria-hidden="true" />

        {/* Legend Pill */}
        <div
          className="absolute top-2.5 left-2.5 z-[400] px-2.5 py-1 rounded-full border shadow-sm flex flex-wrap items-center gap-2.5 text-[11px] font-semibold"
          style={{
            backgroundColor: MAP_PALETTE.white,
            borderColor: MAP_PALETTE.border,
            color: MAP_PALETTE.text,
          }}
        >
          <span className="inline-flex items-center gap-1">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: MAP_PALETTE.blue }}
            />
            Cafe
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="w-2.5 h-2.5 rounded-full border-2"
              style={{
                backgroundColor: MAP_PALETTE.white,
                borderColor: MAP_PALETTE.deepBlue,
              }}
            />
            You
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="w-3 h-0 border-t-2 border-dashed"
              style={{ borderColor: MAP_PALETTE.blue }}
            />
            {deliveryRadiusKm} km delivery area
          </span>
        </div>

        {/* White Recenter Button */}
        <button
          type="button"
          onClick={handleRecenter}
          title="Recenter map"
          aria-label="Recenter map"
          className="absolute bottom-3 right-3 z-[400] min-h-[38px] px-3 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer transition-transform active:scale-95"
          style={{
            backgroundColor: MAP_PALETTE.white,
            borderColor: MAP_PALETTE.border,
            color: MAP_PALETTE.deepBlue,
          }}
        >
          <Crosshair className="w-3.5 h-3.5" style={{ color: MAP_PALETTE.blue }} />
          <span>Recenter</span>
        </button>
      </div>

      {/* Prompt when no pin placed yet */}
      {!pinPos && (
        <div className="p-3 rounded-xl bg-surface border border-sky/30 text-xs text-ink flex items-center gap-2">
          <MapPin className="w-4 h-4 text-sky shrink-0" />
          <span>
            Tap anywhere inside the blue {deliveryRadiusKm} km circle, search a landmark, or use
            GPS to place your delivery pin.
          </span>
        </div>
      )}

      {/* GPS Accuracy Badge */}
      {accuracyBadge && (
        <div className={`px-3 py-2 rounded-xl border text-xs font-medium ${accuracyBadge.cls}`}>
          {accuracyBadge.text}
        </div>
      )}

      {/* GPS Error & Iframe Notice */}
      {geoError && (
        <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-xs text-ink space-y-2">
          <p>{geoError}</p>
          {iframeBlocked && (
            <a
              href={typeof window !== 'undefined' ? window.location.href : '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary text-on-primary font-bold text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open in new tab</span>
            </a>
          )}
        </div>
      )}

      {/* Distance, ETA Breakdown & Delivery Fee Banner */}
      {pinPos && withinRadius && (
        <div className="p-3.5 rounded-xl border bg-mint/10 border-mint/35 text-ink space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 text-mint">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {roadInfo ? `${roadInfo.roadKm} km by road` : `${distanceKm} km from cafe`}
              </span>
            </span>
            <span className="font-num font-bold text-primary">
              {deliveryFee === 0 ? 'FREE Delivery' : `₹${deliveryFee} delivery`}
            </span>
          </div>
          <p className="text-xs text-muted font-medium">
            Est. {prepMins} min prep + {travelMins} min travel = {totalEtaMins} min
          </p>
        </div>
      )}

      {pinPos && !withinRadius && (
        <div className="p-3.5 rounded-xl border bg-danger/10 border-danger/35 text-ink space-y-2.5">
          <div className="flex items-start gap-2 text-xs text-danger font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Sorry, we deliver within {deliveryRadiusKm} km of {settings.cafeName}, Tribeni (your
              pin is {distanceKm} km away).
            </span>
          </div>
          {onSwitchOrderMode && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onSwitchOrderMode('pickup')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-full bg-surface border border-primary text-primary text-xs font-bold hover:bg-primary hover:text-on-primary cursor-pointer transition-colors"
              >
                <Store className="w-3.5 h-3.5" />
                <span>Switch to Pickup</span>
              </button>
              <button
                type="button"
                onClick={() => onSwitchOrderMode('dine-in')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-full bg-surface border border-primary text-primary text-xs font-bold hover:bg-primary hover:text-on-primary cursor-pointer transition-colors"
              >
                <UtensilsCrossed className="w-3.5 h-3.5" />
                <span>Switch to Dine-in</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Address Fields (Auto-growing 2-line textarea + short placeholders + 16px text) */}
      <div className="space-y-2.5">
        <div>
          <label className="flex items-center justify-between text-xs font-semibold text-ink mb-1">
            <span>Street Address / Locality *</span>
            {geocodingPin && (
              <span className="text-[11px] text-muted flex items-center gap-1 font-normal">
                <Loader2 className="w-3 h-3 animate-spin" /> Looking up pin...
              </span>
            )}
          </label>
          <textarea
            ref={addressTextareaRef}
            rows={2}
            required
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              setConfirmed(false);
            }}
            placeholder="Street, area, locality"
            className="w-full min-h-[58px] px-3.5 py-2.5 rounded-xl bg-surface border border-line text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-primary resize-none leading-snug"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            value={flatDetails}
            onChange={(e) => setFlatDetails(e.target.value)}
            placeholder="Flat / House / Floor"
            className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-surface border border-line text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-primary"
          />
          <input
            type="text"
            value={landmark}
            onChange={(e) => setLandmark(e.target.value)}
            placeholder="Landmark (optional)"
            className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-surface border border-line text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-primary"
          />
        </div>

        <label className="flex items-center gap-2.5 text-xs text-muted pt-0.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={saveOnDevice}
            onChange={(e) => setSaveOnDevice(e.target.checked)}
            className="w-4 h-4 accent-primary rounded cursor-pointer"
          />
          <span>Save this address on this device</span>
        </label>
      </div>

      {/* Explicit "Confirm this location" Gate Button */}
      <button
        type="button"
        disabled={!canConfirmLocation}
        onClick={() => {
          if (canConfirmLocation) {
            setConfirmed(true);
          }
        }}
        className={`w-full min-h-[52px] px-5 rounded-full font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
          confirmed
            ? 'bg-mint text-white shadow-md'
            : 'bg-sky hover:opacity-95 text-white shadow-md'
        }`}
      >
        <CheckCircle2 className="w-4 h-4" />
        <span>
          {confirmed ? 'Location confirmed ✓' : 'Confirm this location'}
        </span>
      </button>

      {/* Privacy Notice */}
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <ShieldCheck className="w-3.5 h-3.5 text-mint shrink-0" />
        <span>Your location is used only to deliver this order.</span>
      </p>
    </div>
  );
};
