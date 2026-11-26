import {
  CartItem,
  CafeSettings,
  DeliveryPartner,
  OrderRating,
  OrderRecord,
  OrderStatus,
  OrderTotals,
  getCartItemUnitPrice,
} from '../types/cafe';
import {
  getOrders as loadOrdersFromStore,
  getOrderById as findOrderInStore,
  saveOrder as persistOrderToStore,
  updateOrderStatus as updateStatusInStore,
  addReview,
} from './dataService';

const DELIVERY_PARTNERS: DeliveryPartner[] = [
  {
    name: 'Subhajit Das',
    phone: '+91 98000 11223',
    vehicle: 'Honda Activa · WB 16 EK 4821',
    rating: 4.9,
    avatar: 'SD',
  },
  {
    name: 'Arnab Mukherjee',
    phone: '+91 98000 22334',
    vehicle: 'TVS Jupiter · WB 16 MJ 9044',
    rating: 4.8,
    avatar: 'AM',
  },
  {
    name: 'Sourav Ghosh',
    phone: '+91 98000 33445',
    vehicle: 'Hero Electric · WB 16 CX 1102',
    rating: 4.9,
    avatar: 'SG',
  },
];

/**
 * SINGLE AUTHORITATIVE PAISE-BASED TOTALS ENGINE
 * Computes every rupee in integer paise:
 * - Subtotal (whole ₹)
 * - Discount (clamped to subtotal)
 * - GST (exact to 2 decimal places in ₹)
 * - Delivery fee (per Settings tiers)
 * - Round off (adjustment to whole-rupee Grand Total)
 * - Grand Total (whole ₹)
 * Used identically across Cart, Checkout, Confirmation, Tracking, Receipt, Admin, WhatsApp & Self-Test.
 */
export function calcTotals(params: {
  items: CartItem[];
  discount?: number;
  gstPercent: number;
  orderType: 'delivery' | 'dine-in' | 'pickup';
  distanceKm?: number;
  settings: CafeSettings;
}): OrderTotals {
  const { items, gstPercent, orderType, distanceKm, settings } = params;

  const subtotalPaise = items.reduce(
    (sum, item) => sum + Math.round(getCartItemUnitPrice(item) * 100) * item.quantity,
    0
  );
  const rawDiscountPaise = Math.round((params.discount || 0) * 100);
  const discountPaise = Math.max(0, Math.min(rawDiscountPaise, subtotalPaise));
  const taxablePaise = Math.max(0, subtotalPaise - discountPaise);

  const safeGst = Number(gstPercent) || 0;
  const taxPaise = Math.round((taxablePaise * safeGst) / 100);

  let deliveryFeeRupees = 0;
  if (orderType === 'delivery') {
    deliveryFeeRupees = getDeliveryFeeForDistance(
      distanceKm ?? 0,
      settings,
      subtotalPaise / 100
    );
  }
  const deliveryFeePaise = Math.round(deliveryFeeRupees * 100);

  const rawTotalPaise = taxablePaise + taxPaise + deliveryFeePaise;
  const grandTotal = Math.round(rawTotalPaise / 100);
  const roundOffPaise = grandTotal * 100 - rawTotalPaise;

  return {
    subtotal: Number((subtotalPaise / 100).toFixed(2)),
    discount: Number((discountPaise / 100).toFixed(2)),
    gstPercent: safeGst,
    tax: Number((taxPaise / 100).toFixed(2)),
    deliveryFee: Number((deliveryFeePaise / 100).toFixed(2)),
    roundOff: Number((roundOffPaise / 100).toFixed(2)),
    grandTotal,
  };
}

/** Resolve delivery fee from Settings.deliveryFeeTiers & optional freeDeliveryAbove */
export function getDeliveryFeeForDistance(
  distanceKm: number,
  settings: CafeSettings,
  subtotal = 0
): number {
  if (
    settings.freeDeliveryAbove &&
    settings.freeDeliveryAbove > 0 &&
    subtotal >= settings.freeDeliveryAbove
  ) {
    return 0;
  }

  const tiers = [...(settings.deliveryFeeTiers || [])].sort((a, b) => a.uptoKm - b.uptoKm);
  if (tiers.length === 0) return 0;

  for (const tier of tiers) {
    if (distanceKm <= tier.uptoKm) {
      return Math.max(0, Number(tier.fee) || 0);
    }
  }
  return Math.max(0, Number(tiers[tiers.length - 1].fee) || 0);
}

/** Calculate straight-line Haversine distance in km (rounded to 1 decimal place) */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/** Exact (unrounded) Haversine distance in km for strict geofence boundary checks */
export function calculateExactDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/** Geofence rule: straight-line Haversine distance <= settings.deliveryRadiusKm (default 15 km) */
export function isWithinDeliveryRadius(
  lat: number,
  lng: number,
  settings: CafeSettings
): { allowed: boolean; distanceKm: number; exactKm: number } {
  const cafeLat = settings.cafeLat ?? settings.coordinates.lat;
  const cafeLng = settings.cafeLng ?? settings.coordinates.lng;
  const exactKm = calculateExactDistanceKm(cafeLat, cafeLng, lat, lng);
  const distanceKm = Math.round(exactKm * 10) / 10;
  const radius = settings.deliveryRadiusKm || 15;
  return {
    allowed: exactKm <= radius,
    distanceKm,
    exactKm,
  };
}

export function buildGoogleMapsPinUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function buildGoogleMapsDirectionsUrl(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${fromLat.toFixed(6)},${fromLng.toFixed(
    6
  )}&destination=${toLat.toFixed(6)},${toLng.toFixed(6)}&travelmode=driving`;
}

/** Query OSRM public driving router with graceful fallback */
export async function fetchOsrmDrivingRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): Promise<{ roadKm: number; driveMinutes: number } | null> {
  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLng.toFixed(
      6
    )},${fromLat.toFixed(6)};${toLng.toFixed(6)},${toLat.toFixed(6)}?overview=false`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timeoutId);
    if (!res.ok) return null;
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route) return null;
    return {
      roadKm: Math.round((route.distance / 1000) * 10) / 10,
      driveMinutes: Math.max(5, Math.round(route.duration / 60)),
    };
  } catch {
    return null;
  }
}

/** Parse time string like "10:00 AM" into minutes from midnight */
export function parseTimeToMinutes(timeStr: string): number {
  const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return 10 * 60;
  let hours = Number(m[1]);
  const mins = Number(m[2]);
  const period = m[3].toUpperCase();
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return hours * 60 + mins;
}

export function formatMinutesToTime(totalMins: number): string {
  const hrs24 = Math.floor(totalMins / 60) % 24;
  const mins = totalMins % 60;
  const period = hrs24 >= 12 ? 'PM' : 'AM';
  const hrs12 = hrs24 % 12 === 0 ? 12 : hrs24 % 12;
  return `${String(hrs12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

/** Local today YYYY-MM-DD helper */
export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Format YYYY-MM-DD as dd/mm/yyyy */
export function formatDateDdMmYyyy(isoOrDdMm: string): string {
  if (!isoOrDdMm) return '';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(isoOrDdMm)) return isoOrDdMm;
  const m = isoOrDdMm.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoOrDdMm;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Parse dd/mm/yyyy -> YYYY-MM-DD (or null if invalid calendar date) */
export function parseDdMmYyyyToIso(ddMmYyyy: string): string | null {
  const m = ddMmYyyy.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(year, month - 1, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Generate valid 30-min time slots respecting Settings.hoursSchedule for a given YYYY-MM-DD
 * or dd/mm/yyyy date. Automatically excludes past slots when date is today.
 */
export function generateTimeSlotsFromHours(
  settings: CafeSettings,
  dateStr?: string,
  excludePastForToday = true
): string[] {
  const iso =
    dateStr && /^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)
      ? parseDdMmYyyyToIso(dateStr) || getTodayIsoDate()
      : dateStr || getTodayIsoDate();

  const targetDate = new Date(`${iso}T12:00:00`);
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayName = dayNames[targetDate.getDay()];
  const schedule = settings.hoursSchedule.find(
    (h) => h.day.toLowerCase() === dayName.toLowerCase()
  );

  if (!schedule || schedule.isClosed) return [];

  const start = parseTimeToMinutes(schedule.open);
  const end = parseTimeToMinutes(schedule.close);
  const isToday = iso === getTodayIsoDate();
  const now = new Date();
  const minAllowedMinute = isToday && excludePastForToday ? now.getHours() * 60 + now.getMinutes() + 15 : -1;

  const slots: string[] = [];
  for (let m = start; m <= end - 30; m += 30) {
    if (m > minAllowedMinute) {
      slots.push(formatMinutesToTime(m));
    }
  }
  return slots;
}

/** Check whether the cafe is open right now based on both isOpen master toggle and today's hours */
export function getCafeOpenStatus(settings: CafeSettings): {
  open: boolean;
  reason?: string;
  todayHours?: string;
} {
  if (!settings.isOpen) {
    return {
      open: false,
      reason: `${settings.cafeName} has temporarily paused online orders. Please check back shortly.`,
    };
  }
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const now = new Date();
  const today = settings.hoursSchedule.find(
    (h) => h.day.toLowerCase() === dayNames[now.getDay()].toLowerCase()
  );
  if (!today) return { open: true };
  if (today.isClosed) {
    return {
      open: false,
      reason: `Closed on ${today.day}s according to our opening hours.`,
    };
  }
  const todayHours = `${today.open} – ${today.close}`;
  return { open: true, todayHours };
}

/** Generate a unique order ID like TCH-4821 */
export function generateOrderId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `TCH-${num}`;
}

/** Pick a deterministic delivery partner based on order ID */
export function assignDeliveryPartner(orderId: string): DeliveryPartner {
  const hash = orderId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return DELIVERY_PARTNERS[hash % DELIVERY_PARTNERS.length];
}

/** Unified orders store backed by dataService */
export function getAllOrders(): OrderRecord[] {
  return loadOrdersFromStore();
}

export function saveOrder(order: OrderRecord): void {
  persistOrderToStore(order);
}

export function getOrderById(orderId: string): OrderRecord | null {
  return findOrderInStore(orderId);
}

export function getOrdersByPhone(phone: string): OrderRecord[] {
  const cleanPhone = phone.replace(/\D/g, '');
  if (!cleanPhone) return [];
  return loadOrdersFromStore().filter((o) =>
    o.customerPhone.replace(/\D/g, '').includes(cleanPhone)
  );
}

export function updateOrderStatus(orderId: string, status: OrderStatus): OrderRecord | null {
  updateStatusInStore(orderId, status);
  return findOrderInStore(orderId);
}

export function saveOrderRating(orderId: string, rating: OrderRating): OrderRecord | null {
  const existing = findOrderInStore(orderId);
  if (!existing) return null;
  const updated: OrderRecord = { ...existing, rating };
  persistOrderToStore(updated);

  if (rating.comment.trim()) {
    addReview({
      orderId: existing.id,
      customerName: existing.customerName,
      stars: rating.stars,
      comment: rating.comment.trim(),
      dishTried: existing.items[0]?.dish.name,
    });
  }

  return updated;
}

/** Format timestamp to readable time like "2:35 PM" */
export function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/** Get human-friendly status message */
export function getStatusCopy(
  status: OrderStatus,
  orderType: 'delivery' | 'dine-in' | 'pickup',
  cafeName = 'Triveni Coffee Houzz'
): { title: string; subtitle: string; badge: string } {
  switch (status) {
    case 'confirmed':
      return {
        title: 'Order Confirmed',
        subtitle: `${cafeName} has received your order and queued it for our kitchen.`,
        badge: 'CONFIRMED',
      };
    case 'preparing':
      return {
        title: 'Freshly Preparing Your Order',
        subtitle: 'Our kitchen is preparing your staples, shakes, sundaes, and mocktails fresh.',
        badge: 'PREPARING',
      };
    case 'ready':
      return {
        title: orderType === 'delivery' ? 'Packed & Ready for Dispatch' : 'Ready for Serving',
        subtitle:
          orderType === 'delivery'
            ? 'Carefully sealed and ready for our delivery partner to pick up.'
            : orderType === 'dine-in'
            ? 'Bringing your freshly prepared order straight to your table!'
            : `Your order is packed and ready at the ${cafeName} counter.`,
        badge: 'READY',
      };
    case 'out_for_delivery':
      return {
        title: 'Out for Delivery',
        subtitle: 'Your delivery partner is on the way to your doorstep with your order.',
        badge: 'ON THE WAY',
      };
    case 'delivered':
      return {
        title: orderType === 'delivery' ? 'Order Delivered' : 'Order Completed',
        subtitle: `Enjoy every sip and bite! Thank you for ordering from ${cafeName}.`,
        badge: 'DELIVERED',
      };
    case 'cancelled':
      return {
        title: 'Order Cancelled',
        subtitle: 'This order was cancelled. Reach out to us if you need any assistance.',
        badge: 'CANCELLED',
      };
  }
}
