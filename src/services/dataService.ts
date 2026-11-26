import {
  Dish,
  CategoryInfo,
  OrderRecord,
  Coupon,
  AdminReservation,
  CustomerReview,
  NewsletterSubscriber,
  CafeSettings,
  CustomerSummary,
  OrderStatus,
  getCartItemKey,
} from '../types/cafe';
import { DISHES, CATEGORIES, BRAND, DEFAULT_FEATURED_PAIRING } from '../config/cafeConfig';
import {
  calcTotals,
  calculateExactDistanceKm,
  buildGoogleMapsPinUrl,
} from './orderService';

const STORAGE_PREFIX = 'tch_v4_';
const KEYS = {
  DISHES: `${STORAGE_PREFIX}dishes`,
  CATEGORIES: `${STORAGE_PREFIX}categories`,
  ORDERS: `${STORAGE_PREFIX}orders`,
  COUPONS: `${STORAGE_PREFIX}coupons`,
  RESERVATIONS: `${STORAGE_PREFIX}reservations`,
  REVIEWS: `${STORAGE_PREFIX}reviews`,
  SUBSCRIBERS: `${STORAGE_PREFIX}subscribers`,
  SETTINGS: `${STORAGE_PREFIX}settings`,
  GEO_INITIALIZED: `${STORAGE_PREFIX}cafe_geo_checked`,
  SAVED_ADDRESS: `${STORAGE_PREFIX}saved_customer_address`,
};

// Cross-tab BroadcastChannel for real-time Admin <-> Customer sync
const syncChannel =
  typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('tch_data_sync_channel')
    : null;

function notifyDataChange(key: string): void {
  if (syncChannel) {
    syncChannel.postMessage({ type: 'DATA_UPDATED', key, timestamp: Date.now() });
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('tch_data_changed', { detail: { key } }));
  }
}

export function subscribeToDataChanges(callback: (key: string) => void): () => void {
  const handleCustomEvent = (e: Event) => {
    const customEvent = e as CustomEvent<{ key: string }>;
    callback(customEvent.detail.key);
  };

  const handleBroadcast = (e: MessageEvent) => {
    if (e.data && e.data.type === 'DATA_UPDATED') {
      callback(e.data.key);
    }
  };

  window.addEventListener('tch_data_changed', handleCustomEvent);
  if (syncChannel) {
    syncChannel.addEventListener('message', handleBroadcast);
  }

  return () => {
    window.removeEventListener('tch_data_changed', handleCustomEvent);
    if (syncChannel) {
      syncChannel.removeEventListener('message', handleBroadcast);
    }
  };
}

// ============================================================================
// DEFAULT DATA SEEDERS (Tribeni, Chinsurah, West Bengal 712503)
// ============================================================================

export const DEFAULT_SETTINGS: CafeSettings = {
  cafeName: BRAND.name,
  alternateName: BRAND.alternateName,
  logoMain: BRAND.shortName,
  logoSub: BRAND.subName,
  tagline: BRAND.tagline,
  phone: BRAND.phone,
  whatsappNumber: BRAND.whatsappNumber,
  email: BRAND.email,
  address: BRAND.address,
  cafeLat: BRAND.coordinates.lat,
  cafeLng: BRAND.coordinates.lng,
  cafePinVerified: false,
  coordinates: {
    lat: BRAND.coordinates.lat,
    lng: BRAND.coordinates.lng,
  },
  deliveryEnabled: BRAND.deliveryEnabled,
  deliveryRadiusKm: BRAND.deliveryRadiusKm,
  minOrderDelivery: BRAND.minOrderDelivery,
  deliveryFeeTiers: BRAND.deliveryFeeTiers.map((t) => ({ ...t })),
  freeDeliveryAbove: BRAND.freeDeliveryAbove,
  upiId: BRAND.upiId,
  gstPercent: BRAND.gstPercent,
  estimatedPrepTimeMinutes: 18,
  isOpen: true,
  demoMode: true,
  pureVeg: false,
  seatingOptions: [...BRAND.seatingOptions],
  tableNumbers: [...BRAND.tableNumbers],
  heroAutoplaySeconds: 6,
  accentColor: '#B5472A',
  hoursSchedule: [
    { day: 'Monday', open: '10:00 AM', close: '10:00 PM', isClosed: false },
    { day: 'Tuesday', open: '10:00 AM', close: '10:00 PM', isClosed: false },
    { day: 'Wednesday', open: '10:00 AM', close: '10:00 PM', isClosed: false },
    { day: 'Thursday', open: '10:00 AM', close: '10:00 PM', isClosed: false },
    { day: 'Friday', open: '10:00 AM', close: '10:30 PM', isClosed: false },
    { day: 'Saturday', open: '10:00 AM', close: '10:30 PM', isClosed: false },
    { day: 'Sunday', open: '10:00 AM', close: '10:30 PM', isClosed: false },
  ],
  featuredPairing: {
    ...DEFAULT_FEATURED_PAIRING,
    items: DEFAULT_FEATURED_PAIRING.items.map((item) => ({ ...item })),
  },
};

const DEFAULT_COUPONS: Coupon[] = [
  {
    id: 'cpn-1',
    code: 'TRIVENI10',
    type: 'percent',
    value: 10,
    minOrder: 200,
    maxDiscount: 100,
    active: true,
    expiryDate: '2027-12-31',
    usedCount: 28,
    usageLimit: 500,
  },
  {
    id: 'cpn-2',
    code: 'HOUZZ50',
    type: 'flat',
    value: 50,
    minOrder: 350,
    active: true,
    expiryDate: '2027-12-31',
    usedCount: 15,
    usageLimit: 250,
  },
];

function createDemoOrders(): OrderRecord[] {
  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const HOUR = 60 * 60 * 1000;
  const MIN = 60 * 1000;

  const findDish = (id: string) => DISHES.find((d) => d.id === id) || DISHES[0];

  const makeItem = (dishId: string, qty: number, optionLabel?: string) => {
    const dish = findDish(dishId);
    const selectedOption = optionLabel
      ? dish.options?.find((o) => o.label === optionLabel)
      : dish.options?.[0];
    return {
      key: getCartItemKey(dish.id, selectedOption?.label),
      dish,
      selectedOption,
      quantity: qty,
    };
  };

  const buildOrder = (
    id: string,
    items: ReturnType<typeof makeItem>[],
    orderType: 'delivery' | 'dine-in' | 'pickup',
    customerName: string,
    customerPhone: string,
    paymentMethod: 'upi' | 'card' | 'cash',
    status: OrderStatus,
    createdAt: number,
    extras: Partial<OrderRecord> = {}
  ): OrderRecord => {
    const distanceKm = extras.deliveryLocation?.distanceKm ?? 0;
    const totals = calcTotals({
      items,
      discount: extras.discount ?? 0,
      gstPercent: DEFAULT_SETTINGS.gstPercent,
      orderType,
      distanceKm,
      settings: DEFAULT_SETTINGS,
    });
    return {
      id,
      items,
      orderType,
      customerName,
      customerPhone,
      paymentMethod,
      subtotal: totals.subtotal,
      discount: totals.discount,
      gstPercent: totals.gstPercent,
      tax: totals.tax,
      deliveryFee: totals.deliveryFee,
      roundOff: totals.roundOff,
      grandTotal: totals.grandTotal,
      status,
      createdAt,
      estimatedDeliveryTime: createdAt + 25 * MIN,
      ...extras,
    };
  };

  return [
    buildOrder(
      'TCH-1012',
      [makeItem('naan', 2, 'Cheese'), makeItem('cold-coffee-with-ice-cream', 1)],
      'delivery',
      'Aarav Sen',
      '+91 98000 22334',
      'upi',
      'confirmed',
      now - 4 * MIN,
      {
        deliveryLocation: {
          lat: 22.9872,
          lng: 88.3978,
          address: 'Station Road, near Tribeni Railway Crossing, Tribeni, West Bengal 712503',
          flatDetails: 'House 14, Ground Floor',
          landmark: 'Near Tribeni Station Gate',
          accuracyMeters: 18,
          distanceKm: 0.5,
          deliveryFee: 0,
          estimatedMinutes: 20,
          mapsUrl: buildGoogleMapsPinUrl(22.9872, 88.3978),
        },
        specialInstructions: 'Extra butter on naan please.',
      }
    ),
    buildOrder(
      'TCH-1011',
      [
        makeItem('stuffed-kulcha', 2, 'Paneer'),
        makeItem('yogurt-of-your-choice', 1, 'Pineapple Raita'),
      ],
      'dine-in',
      'Priya Banerjee',
      '+91 98000 33445',
      'card',
      'preparing',
      now - 14 * MIN,
      { tableNumber: 'Table 04' }
    ),
    buildOrder(
      'TCH-1010',
      [makeItem('coffee-houzz-fresh-fruit-sundae', 1), makeItem('virgin-mojito', 2)],
      'delivery',
      'Rohan Chatterjee',
      '+91 98000 44556',
      'upi',
      'ready',
      now - 24 * MIN,
      {
        deliveryLocation: {
          lat: 22.9612,
          lng: 88.3944,
          address: 'G.T. Road, Bansberia, Hooghly, West Bengal 712502',
          landmark: 'Near Hanseswari Temple Turn',
          accuracyMeters: 22,
          distanceKm: 3.4,
          deliveryFee: 30,
          estimatedMinutes: 28,
          mapsUrl: buildGoogleMapsPinUrl(22.9612, 88.3944),
        },
        deliveryPartner: {
          name: 'Subhajit Das',
          phone: '+91 98000 11223',
          vehicle: 'Honda Activa · WB 16 EK 4821',
          rating: 4.9,
          avatar: 'SD',
        },
      }
    ),
    buildOrder(
      'TCH-1009',
      [makeItem('chocolate-oreo-shake', 2), makeItem('papad-of-your-choice', 1, 'Masala')],
      'delivery',
      'Sneha Roy',
      '+91 98000 55667',
      'upi',
      'out_for_delivery',
      now - 36 * MIN,
      {
        deliveryLocation: {
          lat: 22.9278,
          lng: 88.3845,
          address: 'Bandel Bazaar Road, Bandel, Hooghly, West Bengal 712123',
          landmark: 'Opposite Bandel Church Road',
          accuracyMeters: 20,
          distanceKm: 7.2,
          deliveryFee: 30,
          estimatedMinutes: 32,
          mapsUrl: buildGoogleMapsPinUrl(22.9278, 88.3845),
        },
        deliveryPartner: {
          name: 'Arnab Mukherjee',
          phone: '+91 98000 22334',
          vehicle: 'TVS Jupiter · WB 16 MJ 9044',
          rating: 4.8,
          avatar: 'AM',
        },
      }
    ),
    buildOrder(
      'TCH-1008',
      [makeItem('roti', 4, 'Makhanwala'), makeItem('steamed-rice', 1), makeItem('garden-salad', 1)],
      'pickup',
      'Kabir Ghosh',
      '+91 98000 66778',
      'cash',
      'delivered',
      now - 3 * HOUR,
      { pickupTime: '06:30 PM' }
    ),
    buildOrder(
      'TCH-1007',
      [makeItem('tribeni-special', 2), makeItem('virgin-caribbean-sunset', 2)],
      'dine-in',
      'Meera Dutta',
      '+91 98000 77889',
      'card',
      'delivered',
      now - 5 * HOUR,
      {
        tableNumber: 'Table 06',
        discount: 44,
        couponCode: 'TRIVENI10',
        rating: {
          stars: 5,
          comment: 'Tribeni Special and Virgin Caribbean Sunset were absolute highlights!',
          submittedAt: now - 4 * HOUR,
        },
      }
    ),
    buildOrder(
      'TCH-1006',
      [makeItem('kitkat-shake', 2), makeItem('naan', 2, 'Lasooni')],
      'delivery',
      'Aarav Sen',
      '+91 98000 22334',
      'upi',
      'delivered',
      now - 1 * DAY - 2 * HOUR
    ),
    buildOrder(
      'TCH-1005',
      [makeItem('cold-coffee-with-ice-cream', 2), makeItem('choice-of-your-ice-cream', 2)],
      'dine-in',
      'Ananya Das',
      '+91 98000 88990',
      'upi',
      'delivered',
      now - 2 * DAY - 4 * HOUR,
      { tableNumber: 'Table 02' }
    ),
    buildOrder(
      'TCH-1004',
      [
        makeItem('the-queen-choice', 2),
        makeItem('cucumber-freezer', 1),
        makeItem('papad-of-your-choice', 1, 'Roasted'),
      ],
      'pickup',
      'Souvik Bose',
      '+91 98000 99001',
      'card',
      'delivered',
      now - 3 * DAY - 1 * HOUR
    ),
    buildOrder(
      'TCH-1003',
      [makeItem('chocolate-shake', 2), makeItem('stuffed-kulcha', 2, 'Masala')],
      'delivery',
      'Nisha Mukherjee',
      '+91 98000 00112',
      'upi',
      'delivered',
      now - 4 * DAY - 3 * HOUR
    ),
    buildOrder(
      'TCH-1002',
      [makeItem('coffee-houzz-fresh-fruit-sundae', 2), makeItem('virgin-mojito', 2)],
      'dine-in',
      'Siddharth Roy',
      '+91 98001 11223',
      'card',
      'delivered',
      now - 5 * DAY - 5 * HOUR,
      { tableNumber: 'Table 05' }
    ),
    buildOrder(
      'TCH-1001',
      [makeItem('naan', 3, 'Makhanwala'), makeItem('yogurt-of-your-choice', 2, 'Vegetable Raita')],
      'delivery',
      'Priya Banerjee',
      '+91 98000 33445',
      'upi',
      'delivered',
      now - 6 * DAY - 2 * HOUR
    ),
  ];
}

const DEFAULT_RESERVATIONS: AdminReservation[] = [
  {
    id: 'res-1',
    name: 'Diya Bose',
    phone: '+91 98000 45678',
    date: new Date().toISOString().split('T')[0],
    time: '07:30 PM',
    guests: 4,
    seating: 'Family table',
    specialRequests: 'Family dinner celebration.',
    status: 'confirmed',
    createdAt: Date.now() - 5 * 3600000,
  },
  {
    id: 'res-2',
    name: 'Siddharth Sen',
    phone: '+91 98000 56789',
    date: new Date().toISOString().split('T')[0],
    time: '06:00 PM',
    guests: 2,
    seating: 'Indoor',
    specialRequests: 'Evening mocktails and shakes.',
    status: 'pending',
    createdAt: Date.now() - 2 * 3600000,
  },
  {
    id: 'res-3',
    name: 'Kavya Ghosh',
    phone: '+91 98000 67890',
    date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    time: '01:00 PM',
    guests: 6,
    seating: 'Family table',
    specialRequests: 'Weekend family lunch.',
    status: 'pending',
    createdAt: Date.now() - 1 * 3600000,
  },
];

const DEFAULT_REVIEWS: CustomerReview[] = [
  {
    id: 'rev-1',
    orderId: 'TCH-1007',
    customerName: 'Meera Dutta',
    stars: 5,
    comment: 'Tribeni Special and Virgin Caribbean Sunset were absolute highlights!',
    dishTried: 'Tribeni Special',
    createdAt: Date.now() - 4 * 3600000,
    hidden: false,
  },
  {
    id: 'rev-2',
    orderId: 'TCH-1005',
    customerName: 'Ananya Das',
    stars: 5,
    comment:
      'The Cold Coffee with Ice Cream is creamy, bold, and refreshing. Viewing it in 3D before ordering made it even more fun.',
    dishTried: 'Cold Coffee with Ice Cream',
    createdAt: Date.now() - 2 * 86400000,
    hidden: false,
  },
  {
    id: 'rev-3',
    orderId: 'TCH-1002',
    customerName: 'Siddharth Roy',
    stars: 5,
    comment:
      'Coffee Houzz Fresh Fruit Sundae and Paneer Stuffed Kulcha are family favourites now. Warm hospitality every visit.',
    dishTried: 'Coffee Houzz Fresh Fruit Sundae',
    createdAt: Date.now() - 5 * 86400000,
    hidden: false,
  },
];

const DEFAULT_SUBSCRIBERS: NewsletterSubscriber[] = [
  { id: 'sub-1', email: 'aarav.sen@example.com', createdAt: Date.now() - 12 * 86400000 },
  { id: 'sub-2', email: 'priya.banerjee@example.com', createdAt: Date.now() - 6 * 86400000 },
  { id: 'sub-3', email: 'rohan.chatterjee@example.com', createdAt: Date.now() - 2 * 86400000 },
];

// ============================================================================
// GENERIC LOAD / SAVE HELPERS
// ============================================================================

function loadData<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(defaultValue));
      return defaultValue;
    }
    return JSON.parse(raw) as T;
  } catch {
    return defaultValue;
  }
}

function saveData<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    notifyDataChange(key);
  } catch (e) {
    console.error(`Failed to save data for key ${key}:`, e);
  }
}

// ============================================================================
// DISHES CRUD
// ============================================================================

export function getDishes(): Dish[] {
  const dishes = loadData<Dish[]>(KEYS.DISHES, DISHES);
  return dishes.map((d) => ({
    ...d,
    basePrice: d.basePrice ?? d.price,
    price: d.basePrice ?? d.price,
    available: d.available !== undefined ? d.available : true,
    showInHero: d.showInHero !== undefined ? d.showInHero : true,
  }));
}

export function saveDish(dish: Dish): void {
  const dishes = getDishes();
  const lowestPrice =
    dish.options && dish.options.length > 0
      ? Math.min(...dish.options.map((o) => Number(o.price) || 0))
      : Number(dish.basePrice || dish.price || 0);

  const normalized: Dish = {
    ...dish,
    basePrice: lowestPrice,
    price: lowestPrice,
    slug: dish.slug || dish.id,
    imageAlt: dish.imageAlt || `${dish.name} at ${getSettings().cafeName}`,
  };

  const index = dishes.findIndex((d) => d.id === normalized.id);
  if (index >= 0) {
    dishes[index] = normalized;
  } else {
    dishes.unshift(normalized);
  }
  saveData(KEYS.DISHES, dishes);
}

export function deleteDish(dishId: string): void {
  const dishes = getDishes().filter((d) => d.id !== dishId);
  saveData(KEYS.DISHES, dishes);
}

export function toggleDishAvailability(dishId: string): void {
  const dishes = getDishes();
  const target = dishes.find((d) => d.id === dishId);
  if (target) {
    target.available = target.available === false ? true : false;
    saveData(KEYS.DISHES, dishes);
  }
}

// ============================================================================
// CATEGORIES CRUD
// ============================================================================

export function getCategories(): CategoryInfo[] {
  return loadData<CategoryInfo[]>(KEYS.CATEGORIES, CATEGORIES);
}

export function saveCategory(cat: CategoryInfo): void {
  const cats = getCategories();
  const idx = cats.findIndex((c) => c.id === cat.id);
  if (idx >= 0) {
    cats[idx] = cat;
  } else {
    cats.push(cat);
  }
  saveData(KEYS.CATEGORIES, cats);
}

export function deleteCategory(catId: string): void {
  const cats = getCategories().filter((c) => c.id !== catId);
  saveData(KEYS.CATEGORIES, cats);
}

// ============================================================================
// ORDERS CRUD (Single unified store)
// ============================================================================

export function getOrders(): OrderRecord[] {
  const raw = localStorage.getItem(KEYS.ORDERS);
  if (!raw) {
    const demo = createDemoOrders();
    localStorage.setItem(KEYS.ORDERS, JSON.stringify(demo));
    return demo;
  }
  try {
    return JSON.parse(raw) as OrderRecord[];
  } catch {
    return createDemoOrders();
  }
}

export function getOrderById(orderId: string): OrderRecord | null {
  const orders = getOrders();
  return orders.find((o) => o.id.toLowerCase() === orderId.toLowerCase()) || null;
}

export function saveOrder(order: OrderRecord): void {
  const orders = getOrders();
  const idx = orders.findIndex((o) => o.id === order.id);
  if (idx >= 0) {
    orders[idx] = order;
  } else {
    orders.unshift(order);
  }
  saveData(KEYS.ORDERS, orders);
}

export function updateOrderStatus(orderId: string, status: OrderStatus): void {
  const orders = getOrders();
  const target = orders.find((o) => o.id === orderId);
  if (target) {
    target.status = status;
    saveData(KEYS.ORDERS, orders);
  }
}

export function deleteOrder(orderId: string): void {
  const orders = getOrders().filter((o) => o.id !== orderId);
  saveData(KEYS.ORDERS, orders);
}

// ============================================================================
// COUPONS CRUD
// ============================================================================

export function getCoupons(): Coupon[] {
  return loadData<Coupon[]>(KEYS.COUPONS, DEFAULT_COUPONS);
}

export function saveCoupon(coupon: Coupon): void {
  const coupons = getCoupons();
  const idx = coupons.findIndex((c) => c.id === coupon.id);
  if (idx >= 0) {
    coupons[idx] = coupon;
  } else {
    coupons.unshift(coupon);
  }
  saveData(KEYS.COUPONS, coupons);
}

export function deleteCoupon(couponId: string): void {
  const coupons = getCoupons().filter((c) => c.id !== couponId);
  saveData(KEYS.COUPONS, coupons);
}

export function validateCouponCode(
  code: string,
  subtotal: number
): { valid: boolean; discount: number; error?: string; coupon?: Coupon } {
  const coupons = getCoupons();
  const target = coupons.find((c) => c.code.toUpperCase() === code.trim().toUpperCase());

  if (!target) {
    return { valid: false, discount: 0, error: 'Invalid coupon code.' };
  }
  if (!target.active) {
    return { valid: false, discount: 0, error: 'This coupon is currently inactive.' };
  }
  if (target.expiryDate && new Date(target.expiryDate).getTime() < Date.now()) {
    return { valid: false, discount: 0, error: 'This coupon has expired.' };
  }
  if (target.usageLimit && target.usedCount >= target.usageLimit) {
    return { valid: false, discount: 0, error: 'Coupon usage limit reached.' };
  }
  if (subtotal < target.minOrder) {
    return {
      valid: false,
      discount: 0,
      error: `Minimum order of ₹${target.minOrder} required for ${target.code}.`,
    };
  }

  let discount = 0;
  if (target.type === 'percent') {
    discount = Math.round((subtotal * target.value) / 100);
    if (target.maxDiscount && discount > target.maxDiscount) {
      discount = target.maxDiscount;
    }
  } else {
    discount = target.value;
  }

  if (discount > subtotal) discount = subtotal;

  return { valid: true, discount, coupon: target };
}

export function incrementCouponUsage(code: string): void {
  const coupons = getCoupons();
  const target = coupons.find((c) => c.code.toUpperCase() === code.toUpperCase());
  if (target) {
    target.usedCount += 1;
    saveData(KEYS.COUPONS, coupons);
  }
}

// ============================================================================
// RESERVATIONS CRUD
// ============================================================================

export function getReservations(): AdminReservation[] {
  return loadData<AdminReservation[]>(KEYS.RESERVATIONS, DEFAULT_RESERVATIONS);
}

export function addReservation(
  res: Omit<AdminReservation, 'id' | 'status' | 'createdAt'>
): AdminReservation {
  const list = getReservations();
  const newRes: AdminReservation = {
    ...res,
    id: `res-${Date.now().toString(36)}`,
    status: 'pending',
    createdAt: Date.now(),
  };
  list.unshift(newRes);
  saveData(KEYS.RESERVATIONS, list);
  return newRes;
}

export function updateReservationStatus(
  id: string,
  status: 'pending' | 'confirmed' | 'declined' | 'seated'
): void {
  const list = getReservations();
  const target = list.find((r) => r.id === id);
  if (target) {
    target.status = status;
    saveData(KEYS.RESERVATIONS, list);
  }
}

export function deleteReservation(id: string): void {
  const list = getReservations().filter((r) => r.id !== id);
  saveData(KEYS.RESERVATIONS, list);
}

// ============================================================================
// REVIEWS & SUBSCRIBERS
// ============================================================================

export function getReviews(): CustomerReview[] {
  return loadData<CustomerReview[]>(KEYS.REVIEWS, DEFAULT_REVIEWS);
}

export function addReview(review: Omit<CustomerReview, 'id' | 'createdAt'>): CustomerReview {
  const list = getReviews();
  const newRev: CustomerReview = {
    ...review,
    id: `rev-${Date.now().toString(36)}`,
    createdAt: Date.now(),
    hidden: false,
  };
  list.unshift(newRev);
  saveData(KEYS.REVIEWS, list);
  return newRev;
}

export function toggleReviewVisibility(id: string): void {
  const list = getReviews();
  const target = list.find((r) => r.id === id);
  if (target) {
    target.hidden = !target.hidden;
    saveData(KEYS.REVIEWS, list);
  }
}

export function getSubscribers(): NewsletterSubscriber[] {
  return loadData<NewsletterSubscriber[]>(KEYS.SUBSCRIBERS, DEFAULT_SUBSCRIBERS);
}

export function addSubscriber(email: string): { success: boolean; message: string } {
  const list = getSubscribers();
  if (list.some((s) => s.email.toLowerCase() === email.toLowerCase())) {
    return { success: false, message: 'Email is already subscribed.' };
  }
  list.unshift({
    id: `sub-${Date.now().toString(36)}`,
    email: email.trim().toLowerCase(),
    createdAt: Date.now(),
  });
  saveData(KEYS.SUBSCRIBERS, list);
  return { success: true, message: `Welcome to the ${getSettings().cafeName} circle!` };
}

// ============================================================================
// SETTINGS & FIRST-RUN CAFE GEOCODING
// ============================================================================

export function getSettings(): CafeSettings {
  const stored = loadData<Partial<CafeSettings>>(KEYS.SETTINGS, DEFAULT_SETTINGS);
  const cafeLat = stored.cafeLat ?? stored.coordinates?.lat ?? DEFAULT_SETTINGS.cafeLat;
  const cafeLng = stored.cafeLng ?? stored.coordinates?.lng ?? DEFAULT_SETTINGS.cafeLng;

  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    cafeLat,
    cafeLng,
    coordinates: { lat: cafeLat, lng: cafeLng },
    deliveryFeeTiers:
      stored.deliveryFeeTiers && stored.deliveryFeeTiers.length > 0
        ? stored.deliveryFeeTiers
        : DEFAULT_SETTINGS.deliveryFeeTiers,
    seatingOptions:
      stored.seatingOptions && stored.seatingOptions.length > 0
        ? stored.seatingOptions
        : DEFAULT_SETTINGS.seatingOptions,
    tableNumbers:
      stored.tableNumbers && stored.tableNumbers.length > 0
        ? stored.tableNumbers
        : DEFAULT_SETTINGS.tableNumbers,
    hoursSchedule:
      stored.hoursSchedule && stored.hoursSchedule.length === 7
        ? stored.hoursSchedule
        : DEFAULT_SETTINGS.hoursSchedule,
  };
}

export function saveSettings(settings: CafeSettings): void {
  const lat = Number(settings.cafeLat ?? settings.coordinates?.lat ?? DEFAULT_SETTINGS.cafeLat);
  const lng = Number(settings.cafeLng ?? settings.coordinates?.lng ?? DEFAULT_SETTINGS.cafeLng);
  const normalized: CafeSettings = {
    ...settings,
    cafeLat: lat,
    cafeLng: lng,
    coordinates: { lat, lng },
  };
  saveData(KEYS.SETTINGS, normalized);
}

/**
 * First-run Nominatim geocode of the real Tribeni, Chinsurah address.
 * Accepts the result ONLY if it lies within 5 km of fallback (22.9906, 88.4012).
 */
export async function verifyInitialCafeCoordinates(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if (localStorage.getItem(KEYS.GEO_INITIALIZED)) return;
    localStorage.setItem(KEYS.GEO_INITIALIZED, '1');

    const current = getSettings();
    const query = encodeURIComponent('Tribeni, Chinsurah, West Bengal 712503, India');
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${query}`
    );
    if (!resp.ok) return;
    const results = await resp.json();
    const hit = results?.[0];
    if (!hit) return;

    const lat = Number(hit.lat);
    const lng = Number(hit.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const distFromFallback = calculateExactDistanceKm(
      BRAND.coordinates.lat,
      BRAND.coordinates.lng,
      lat,
      lng
    );
    if (distFromFallback <= 5) {
      saveSettings({
        ...current,
        cafeLat: Number(lat.toFixed(6)),
        cafeLng: Number(lng.toFixed(6)),
        coordinates: { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) },
      });
    }
  } catch {
    // Keep fallback coordinates 22.9906, 88.4012 silently
  }
}

export interface SavedCustomerAddress {
  lat: number;
  lng: number;
  address: string;
  flatDetails?: string;
  landmark?: string;
}

export function getSavedCustomerAddress(): SavedCustomerAddress | null {
  try {
    const raw = localStorage.getItem(KEYS.SAVED_ADDRESS);
    return raw ? (JSON.parse(raw) as SavedCustomerAddress) : null;
  } catch {
    return null;
  }
}

export function saveCustomerAddress(addr: SavedCustomerAddress): void {
  try {
    localStorage.setItem(KEYS.SAVED_ADDRESS, JSON.stringify(addr));
  } catch {
    // ignore quota errors
  }
}

// ============================================================================
// CUSTOMERS AGGREGATION
// ============================================================================

export function getCustomers(): CustomerSummary[] {
  const orders = getOrders();
  const map = new Map<string, CustomerSummary>();

  orders.forEach((order) => {
    const phone = order.customerPhone.trim();
    const existing = map.get(phone);
    if (existing) {
      existing.orderCount += 1;
      existing.totalSpent += order.grandTotal;
      if (order.createdAt < existing.firstOrderTimestamp) {
        existing.firstOrderTimestamp = order.createdAt;
      }
      if (order.createdAt > existing.lastOrderTimestamp) {
        existing.lastOrderTimestamp = order.createdAt;
        existing.name = order.customerName;
      }
    } else {
      map.set(phone, {
        phone,
        name: order.customerName,
        orderCount: 1,
        totalSpent: order.grandTotal,
        firstOrderTimestamp: order.createdAt,
        lastOrderTimestamp: order.createdAt,
      });
    }
  });

  return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
}

// ============================================================================
// DATA BACKUP / IMPORT / RESET
// ============================================================================

export function exportAllDataAsJSON(): string {
  const settings = getSettings();
  const dump = {
    version: '2.0',
    brand: settings.cafeName,
    exportedAt: new Date().toISOString(),
    dishes: getDishes(),
    categories: getCategories(),
    orders: getOrders(),
    coupons: getCoupons(),
    reservations: getReservations(),
    reviews: getReviews(),
    subscribers: getSubscribers(),
    settings,
  };
  return JSON.stringify(dump, null, 2);
}

export function importAllDataFromJSON(jsonString: string): boolean {
  try {
    const data = JSON.parse(jsonString);
    if (data.dishes) saveData(KEYS.DISHES, data.dishes);
    if (data.categories) saveData(KEYS.CATEGORIES, data.categories);
    if (data.orders) saveData(KEYS.ORDERS, data.orders);
    if (data.coupons) saveData(KEYS.COUPONS, data.coupons);
    if (data.reservations) saveData(KEYS.RESERVATIONS, data.reservations);
    if (data.reviews) saveData(KEYS.REVIEWS, data.reviews);
    if (data.subscribers) saveData(KEYS.SUBSCRIBERS, data.subscribers);
    if (data.settings) saveData(KEYS.SETTINGS, data.settings);
    return true;
  } catch (e) {
    console.error('Import failed:', e);
    return false;
  }
}

export function resetAllDemoData(): void {
  Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  notifyDataChange('RESET_ALL');
}

export function compressImageFile(file: File, maxWidth = 1080, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2d context not available'));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Image failed to load'));
      img.src = event.target?.result as string;
    };
    reader.onerror = () => reject(new Error('File reading failed'));
    reader.readAsDataURL(file);
  });
}
