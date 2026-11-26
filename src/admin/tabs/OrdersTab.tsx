import React, { useState, useEffect, useRef } from 'react';
import {
  Printer,
  Search,
  Phone,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowRight,
  MapPin,
  ExternalLink,
  Navigation,
  Map as MapIcon,
} from 'lucide-react';
import {
  OrderRecord,
  OrderStatus,
  formatCartItemName,
  formatItemCount,
  getCartItemUnitPrice,
} from '../../types/cafe';
import { getSettings } from '../../services/dataService';
import {
  buildGoogleMapsPinUrl,
  buildGoogleMapsDirectionsUrl,
} from '../../services/orderService';
import {
  ensureLeafletLoaded,
  addWhiteBlueTileLayer,
  createCafeMarkerIcon,
  createCustomerMarkerIcon,
  createDeliveryRoutePolyline,
} from '../../utils/mapTheme';

interface OrdersTabProps {
  orders: OrderRecord[];
  onUpdateStatus: (orderId: string, status: OrderStatus) => void;
  onPrintReceipt: (order: OrderRecord) => void;
}

const NEXT_STATUS: Partial<Record<OrderStatus, { next: OrderStatus; label: string }>> = {
  confirmed: { next: 'preparing', label: 'Start Preparing' },
  preparing: { next: 'ready', label: 'Mark Ready' },
  ready: { next: 'out_for_delivery', label: 'Out for Delivery' },
  out_for_delivery: { next: 'delivered', label: 'Mark Delivered' },
};

/** Compact White & Blue Leaflet mini-map preview for delivery orders inside Admin */
const OrderMiniRouteMap: React.FC<{
  cafeLat: number;
  cafeLng: number;
  cafeName: string;
  destLat: number;
  destLng: number;
  customerName: string;
}> = ({ cafeLat, cafeLng, cafeName, destLat, destLng, customerName }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let mapInstance: any = null;
    let resizeTimer = 0;

    ensureLeafletLoaded()
      .then((L: any) => {
        if (cancelled || !containerRef.current) return;

        const map = L.map(containerRef.current, {
          center: [(cafeLat + destLat) / 2, (cafeLng + destLng) / 2],
          zoom: 13,
          zoomControl: true,
          scrollWheelZoom: false,
          attributionControl: false,
        });
        mapInstance = map;

        addWhiteBlueTileLayer(L, map);
        L.marker([cafeLat, cafeLng], { icon: createCafeMarkerIcon(L, cafeName) }).addTo(map);
        L.marker([destLat, destLng], {
          icon: createCustomerMarkerIcon(L, customerName.split(' ')[0] || 'Customer'),
        }).addTo(map);
        createDeliveryRoutePolyline(L, map, [
          [cafeLat, cafeLng],
          [destLat, destLng],
        ]);

        const bounds = L.latLngBounds([
          [cafeLat, cafeLng],
          [destLat, destLng],
        ]);
        map.fitBounds(bounds.pad(0.28), { maxZoom: 15 });
        resizeTimer = window.setTimeout(() => {
          if (!cancelled) map.invalidateSize();
        }, 180);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (resizeTimer) window.clearTimeout(resizeTimer);
      if (mapInstance) {
        mapInstance.remove();
        mapInstance = null;
      }
    };
  }, [cafeLat, cafeLng, cafeName, destLat, destLng, customerName]);

  return (
    <div className="tch-map-card relative h-44 w-full mt-2">
      <div ref={containerRef} className="w-full h-full z-0" />
      <div className="tch-map-tint" aria-hidden="true" />
    </div>
  );
};

export const OrdersTab: React.FC<OrdersTabProps> = ({
  orders,
  onUpdateStatus,
  onPrintReceipt,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedMapId, setExpandedMapId] = useState<string | null>(null);
  const settings = getSettings();
  const cafeLat = settings.cafeLat ?? settings.coordinates.lat;
  const cafeLng = settings.cafeLng ?? settings.coordinates.lng;

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      o.id.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.customerPhone.includes(q)
    );
  });

  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'confirmed':
        return 'bg-sky/12 text-sky border-sky/35';
      case 'preparing':
        return 'bg-accent/20 text-ink border-accent/55';
      case 'ready':
        return 'bg-primary/12 text-primary border-primary/35';
      case 'out_for_delivery':
        return 'bg-sky/15 text-sky border-sky/45';
      case 'delivered':
        return 'bg-mint/15 text-mint border-mint/40';
      case 'cancelled':
        return 'bg-danger/12 text-danger border-danger/35';
      default:
        return 'bg-surface-2 text-muted border-line';
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              'all',
              'confirmed',
              'preparing',
              'ready',
              'out_for_delivery',
              'delivered',
              'cancelled',
            ] as const
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-full text-xs font-mono font-bold uppercase tracking-wider transition-all cursor-pointer border ${
                statusFilter === st
                  ? 'bg-primary text-on-primary border-primary shadow-sm'
                  : 'bg-surface border-line text-muted hover:text-primary hover:border-primary/40'
              }`}
            >
              {st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search ID, customer, phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface border border-line text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      {/* Orders Grid */}
      {filtered.length === 0 ? (
        <div className="tch-card p-12 text-center text-muted text-sm">
          No orders matching your current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {filtered.map((order) => {
            const nextStep = NEXT_STATUS[order.status];
            const isDelivery = order.orderType === 'delivery';
            const hasCoords = Boolean(order.deliveryLocation?.lat && order.deliveryLocation?.lng);
            const mapExpanded = expandedMapId === order.id;

            return (
              <div key={order.id} className="tch-card p-5 space-y-4">
                {/* Top Header */}
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-line">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-primary">{order.id}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono uppercase tracking-wider font-bold border ${getStatusBadge(
                          order.status
                        )}`}
                      >
                        {order.status.replace(/_/g, ' ')}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-mono uppercase bg-surface-2 text-muted border border-line">
                        {order.orderType}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-1.5 text-xs text-muted">
                      <span className="font-semibold text-ink">{order.customerName}</span>
                      <span className="flex items-center gap-1 font-mono">
                        <Phone className="w-3 h-3 text-primary" />
                        {order.customerPhone}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-lg font-bold text-ink">
                      ₹{order.grandTotal}
                    </div>
                    <div className="text-[11px] font-mono text-muted flex items-center justify-end gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(order.createdAt).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                </div>

                {/* Delivery / Table Info + White & Blue Map Preview */}
                {isDelivery && order.deliveryLocation ? (
                  <div className="p-3.5 rounded-2xl bg-surface-2 border border-line space-y-2 text-xs">
                    <div className="flex items-start gap-2 text-ink">
                      <MapPin className="w-3.5 h-3.5 text-sky shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium leading-snug">
                          {order.deliveryLocation.address}
                        </p>
                        {order.deliveryLocation.landmark && (
                          <p className="text-muted text-[11px] mt-0.5">
                            Landmark: {order.deliveryLocation.landmark}
                          </p>
                        )}
                        <p className="text-sky font-mono text-[11px] mt-1 font-semibold">
                          {order.deliveryLocation.distanceKm} km from cafe
                          {order.deliveryLocation.estimatedMinutes
                            ? ` · Est. ${order.deliveryLocation.estimatedMinutes} min`
                            : ''}
                          {order.deliveryFee === 0 ? ' · FREE Delivery' : ` · Delivery ₹${order.deliveryFee}`}
                        </p>
                      </div>
                    </div>

                    {hasCoords && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setExpandedMapId(mapExpanded ? null : order.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface border border-sky/40 text-sky hover:bg-sky hover:text-white text-[11px] font-mono font-semibold transition-colors cursor-pointer"
                        >
                          <MapIcon className="w-3 h-3" />
                          <span>{mapExpanded ? 'Hide Route Map' : 'Show Route Map'}</span>
                        </button>
                        <a
                          href={buildGoogleMapsPinUrl(
                            order.deliveryLocation.lat,
                            order.deliveryLocation.lng
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface border border-line text-ink hover:border-sky hover:text-sky text-[11px] font-mono transition-colors"
                        >
                          <ExternalLink className="w-3 h-3 text-sky" />
                          <span>Open Pin</span>
                        </a>
                        <a
                          href={buildGoogleMapsDirectionsUrl(
                            cafeLat,
                            cafeLng,
                            order.deliveryLocation.lat,
                            order.deliveryLocation.lng
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky/10 border border-sky/35 text-sky hover:bg-sky hover:text-white text-[11px] font-mono font-semibold transition-colors"
                        >
                          <Navigation className="w-3 h-3" />
                          <span>Directions</span>
                        </a>
                      </div>
                    )}

                    {mapExpanded && hasCoords && (
                      <OrderMiniRouteMap
                        cafeLat={cafeLat}
                        cafeLng={cafeLng}
                        cafeName={settings.cafeName}
                        destLat={order.deliveryLocation.lat}
                        destLng={order.deliveryLocation.lng}
                        customerName={order.customerName}
                      />
                    )}
                  </div>
                ) : order.orderType === 'dine-in' && order.tableNumber ? (
                  <div className="px-3 py-2 rounded-xl bg-surface-2 border border-line text-xs font-mono text-primary font-semibold">
                    Dine-In · {order.tableNumber}
                  </div>
                ) : (
                  <div className="px-3 py-2 rounded-xl bg-surface-2 border border-line text-xs font-mono text-muted">
                    Self-Pickup at Counter
                  </div>
                )}

                {/* Items List */}
                <div className="space-y-1.5 text-xs">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
                    {formatItemCount(order.items.reduce((s, it) => s + it.quantity, 0))}
                  </div>
                  {order.items.map((item) => (
                    <div
                      key={item.key || item.dish.id}
                      className="flex items-center justify-between text-ink"
                    >
                      <span className="truncate pr-2">
                        <span className="font-mono font-bold text-primary mr-1.5">
                          {item.quantity}×
                        </span>
                        {formatCartItemName(item)}
                      </span>
                      <span className="font-mono text-muted shrink-0">
                        ₹{getCartItemUnitPrice(item) * item.quantity}
                      </span>
                    </div>
                  ))}
                  {order.specialInstructions && (
                    <div className="mt-2 p-2.5 rounded-xl bg-accent/15 border border-accent/40 text-ink text-xs">
                      <span className="font-mono font-bold uppercase text-[10px] mr-1.5">Note:</span>
                      {order.specialInstructions}
                    </div>
                  )}
                </div>

                {/* Paise Tax & Round-Off Breakdown */}
                <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-muted">
                  <span>Sub ₹{order.subtotal.toFixed(2)}</span>
                  {order.discount > 0 && (
                    <span className="text-mint">Disc -₹{order.discount.toFixed(2)}</span>
                  )}
                  <span>GST ₹{order.tax.toFixed(2)}</span>
                  {typeof order.roundOff === 'number' && Math.abs(order.roundOff) >= 0.005 && (
                    <span>
                      Round off {order.roundOff >= 0 ? '+' : ''}₹{order.roundOff.toFixed(2)}
                    </span>
                  )}
                  <span className="font-bold text-ink">Total ₹{order.grandTotal}</span>
                </div>

                {/* Action Footer */}
                <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onPrintReceipt(order)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-2 border border-line text-ink hover:border-primary hover:text-primary text-xs font-mono font-semibold transition-colors cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Receipt</span>
                  </button>

                  <div className="flex items-center gap-2">
                    {order.status !== 'delivered' && order.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(order.id, 'cancelled')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-danger/35 text-danger hover:bg-danger/10 text-xs font-mono font-semibold transition-colors cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}

                    {nextStep && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(order.id, nextStep.next)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer shadow-sm"
                      >
                        <span>{nextStep.label}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {order.status === 'delivered' && (
                      <span className="inline-flex items-center gap-1 text-mint text-xs font-mono font-bold">
                        <CheckCircle2 className="w-4 h-4" />
                        Completed
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
