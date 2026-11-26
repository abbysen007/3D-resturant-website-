import React, { useEffect, useRef } from 'react';
import { Navigation } from 'lucide-react';
import { OrderRecord } from '../types/cafe';
import { getSettings } from '../services/dataService';
import {
  ensureLeafletLoaded,
  addWhiteBlueTileLayer,
  createCafeMarkerIcon,
  createCustomerMarkerIcon,
  createDeliveryRadiusCircle,
  createDeliveryRoutePolyline,
  createRiderMarkerIcon,
  MAP_PALETTE,
} from '../utils/mapTheme';

interface LiveDeliveryMapProps {
  order: OrderRecord;
}

export const LiveDeliveryMap: React.FC<LiveDeliveryMapProps> = ({ order }) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);

  const settings = getSettings();
  const cafeLat = settings.cafeLat ?? settings.coordinates.lat;
  const cafeLng = settings.cafeLng ?? settings.coordinates.lng;
  const radiusKm = settings.deliveryRadiusKm || 15;
  const destLat = order.deliveryLocation?.lat ?? cafeLat + 0.012;
  const destLng = order.deliveryLocation?.lng ?? cafeLng + 0.01;

  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    let resizeTimer = 0;

    ensureLeafletLoaded()
      .then((L: any) => {
        if (cancelled || !mapRef.current) return;

        if (mapInstanceRef.current) {
          mapInstanceRef.current.remove();
          mapInstanceRef.current = null;
        }

        const map = L.map(mapRef.current, {
          center: [(cafeLat + destLat) / 2, (cafeLng + destLng) / 2],
          zoom: 14,
          zoomControl: true,
        });

        addWhiteBlueTileLayer(L, map);
        createDeliveryRadiusCircle(L, map, cafeLat, cafeLng, radiusKm);

        L.marker([cafeLat, cafeLng], {
          icon: createCafeMarkerIcon(L, settings.cafeName),
        }).addTo(map);

        L.marker([destLat, destLng], {
          icon: createCustomerMarkerIcon(L, 'You'),
        }).addTo(map);

        createDeliveryRoutePolyline(L, map, [
          [cafeLat, cafeLng],
          [destLat, destLng],
        ]);

        const targetProgress =
          order.status === 'delivered'
            ? 1
            : order.status === 'out_for_delivery'
            ? 0.62
            : order.status === 'ready'
            ? 0.14
            : 0;

        const startProgress = order.status === 'out_for_delivery' ? 0.2 : targetProgress;

        const riderMarker = L.marker(
          [
            cafeLat + (destLat - cafeLat) * startProgress,
            cafeLng + (destLng - cafeLng) * startProgress,
          ],
          { icon: createRiderMarkerIcon(L) }
        )
          .addTo(map)
          .bindPopup(order.deliveryPartner?.name || 'Delivery Partner');
        riderMarkerRef.current = riderMarker;

        const bounds = L.latLngBounds([
          [cafeLat, cafeLng],
          [destLat, destLng],
        ]);
        map.fitBounds(bounds, { padding: [48, 48] });

        mapInstanceRef.current = map;
        resizeTimer = window.setTimeout(() => {
          if (!cancelled) {
            map.invalidateSize();
            map.fitBounds(bounds, { padding: [48, 48] });
          }
        }, 220);

        // Smooth rAF easing of rider along the route when out for delivery
        if (order.status === 'out_for_delivery') {
          const animStart = performance.now();
          const duration = 2600;
          const step = (now: number) => {
            if (cancelled) return;
            const t = Math.min(1, (now - animStart) / duration);
            const eased = 1 - Math.pow(1 - t, 3);
            const p = startProgress + (targetProgress - startProgress) * eased;
            riderMarker.setLatLng([
              cafeLat + (destLat - cafeLat) * p,
              cafeLng + (destLng - cafeLng) * p,
            ]);
            if (t < 1) {
              rafId = requestAnimationFrame(step);
            }
          };
          rafId = requestAnimationFrame(step);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (resizeTimer) window.clearTimeout(resizeTimer);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [
    cafeLat,
    cafeLng,
    radiusKm,
    destLat,
    destLng,
    order.status,
    order.customerName,
    order.deliveryPartner?.name,
    settings.cafeName,
  ]);

  return (
    <div className="tch-card overflow-hidden">
      <div className="px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2 bg-surface-2">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-sky font-bold">
          <Navigation className="w-4 h-4" />
          <span>
            Live Route Preview
            {order.deliveryLocation?.roadDistanceKm
              ? ` · ${order.deliveryLocation.roadDistanceKm} km`
              : order.deliveryLocation?.distanceKm
              ? ` · ${order.deliveryLocation.distanceKm} km`
              : ''}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-ink">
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
              className="w-2.5 h-2.5 rounded-full border"
              style={{
                backgroundColor: MAP_PALETTE.blue,
                borderColor: MAP_PALETTE.white,
              }}
            />
            Rider
          </span>
        </div>
      </div>

      <div className="tch-map-card rounded-none border-0 relative">
        <div ref={mapRef} className="w-full h-72 sm:h-80 z-0" />
        <div className="tch-map-tint" aria-hidden="true" />
      </div>
    </div>
  );
};
