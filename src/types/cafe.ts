export type Category =
  | 'Indian Staples'
  | 'Additional Items'
  | 'Desserts'
  | 'Shakes'
  | 'Mocktails';

export interface DishOption {
  label: string;
  price: number;
}

export interface DishImageMeta {
  source: string;
  alt: string;
}

export interface Dish {
  id: string;
  slug: string;
  name: string;
  subtitle?: string;
  category: Category;
  /** Lowest/default price in ₹ */
  basePrice: number;
  /** Alias kept in sync with basePrice for backwards compatibility */
  price: number;
  /** Optional selectable variants with individual prices */
  options?: DishOption[];
  description: string;
  /** Warm one-line serving note */
  servingSuggestion: string;
  rating: number;
  reviewsCount?: number;
  tag?: 'Bestseller' | 'New' | 'House Special' | 'Seasonal' | string;
  /** Optional per-dish dietary dot — hidden by default unless explicitly set */
  veg?: 'veg' | 'nonveg' | null;
  vegetarian?: boolean;
  /** Verified photo URL; empty string triggers 3D-model poster / 3D stage fallback (never SVG art) */
  image: string;
  imageAlt: string;
  /** Verified source & clean descriptive alt text */
  imageMeta?: DishImageMeta;
  /** CSS object-position focal point for full-bleed hero & cards (e.g. "50% 45%") */
  focalPoint?: string;
  /** True when the dish does not yet have a verified photograph and uses 3D stage/poster */
  needsPhoto?: boolean;
  /** Optional custom .glb/.gltf model URL uploaded or linked via Admin; empty uses procedural 3D generator */
  modelSrc: string;
  /** Optional USDZ URL for iOS Quick Look override */
  iosSrc?: string;
  /** Procedural 3D model preset identifier / description */
  modelPrompt: string;
  featured?: boolean;
  showInHero?: boolean;
  available?: boolean;
  prepTime?: string;
  heroTitle?: {
    line1: string;
    line2: string;
  };
  ghostWord?: string;
}

export interface CartItem {
  /** Unique key combining dish.id and selectedOption.label (if any) */
  key: string;
  dish: Dish;
  selectedOption?: DishOption;
  quantity: number;
}

/** Build a stable cart key so identical dish + option merge cleanly */
export function getCartItemKey(dishId: string, optionLabel?: string): string {
  return optionLabel ? `${dishId}::${optionLabel}` : dishId;
}

/** Resolve unit price of a cart item (variant price if selected, else basePrice) */
export function getCartItemUnitPrice(item: CartItem): number {
  return item.selectedOption?.price ?? item.dish.basePrice ?? item.dish.price;
}

/** Format display title for cart, receipt, WhatsApp, and admin ("Naan · Cheese") */
export function formatCartItemName(item: CartItem): string {
  return item.selectedOption
    ? `${item.dish.name} · ${item.selectedOption.label}`
    : item.dish.name;
}

/** Proper English pluralisation ("1 item", "2 items") */
export function formatItemCount(count: number): string {
  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

/** Format rupees cleanly (with 2 decimal places when requested, e.g. GST / Round off) */
export function formatRupees(amount: number, showDecimals = false): string {
  if (!Number.isFinite(amount)) return '₹0';
  if (showDecimals) {
    const sign = amount < 0 ? '-' : '';
    return `${sign}₹${Math.abs(amount).toFixed(2)}`;
  }
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}₹${Math.abs(rounded)}`;
}

/** Format round-off line cleanly ("+₹0.40" / "-₹0.25" / "₹0.00") */
export function formatSignedRupees(amount: number): string {
  if (!Number.isFinite(amount) || Math.abs(amount) < 0.005) return '₹0.00';
  const sign = amount > 0 ? '+' : '-';
  return `${sign}₹${Math.abs(amount).toFixed(2)}`;
}

export interface CategoryInfo {
  id: Category | string;
  name: string;
  subtitle?: string;
  description: string;
  count: number;
  image: string;
  icon: string;
}

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  quote: string;
  rating: number;
  avatar: string;
  dishTried: string;
}

export interface ReservationData {
  name: string;
  phone: string;
  /** Stored as dd/mm/yyyy */
  date: string;
  time: string;
  guests: number;
  seating: string;
  specialRequests?: string;
}

export type OrderStatus =
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface DeliveryFeeTier {
  uptoKm: number;
  fee: number;
}

export interface DeliveryLocation {
  lat: number;
  lng: number;
  address: string;
  landmark?: string;
  flatDetails?: string;
  accuracyMeters?: number;
  distanceKm: number;
  roadDistanceKm?: number;
  deliveryFee: number;
  prepMinutes?: number;
  travelMinutes?: number;
  estimatedMinutes: number;
  mapsUrl?: string;
}

export interface DeliveryPartner {
  name: string;
  phone: string;
  vehicle: string;
  rating: number;
  avatar: string;
}

export interface OrderRating {
  stars: number;
  comment: string;
  submittedAt: number;
}

export interface OrderTotals {
  subtotal: number;
  discount: number;
  gstPercent: number;
  /** Exact GST rounded to 2 decimal places (computed in paise) */
  tax: number;
  deliveryFee: number;
  /** Round-off adjustment to reach whole-rupee grandTotal */
  roundOff: number;
  /** Whole-rupee payable grand total */
  grandTotal: number;
}

export interface OrderRecord {
  id: string;
  items: CartItem[];
  orderType: 'delivery' | 'dine-in' | 'pickup';
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  tableNumber?: string;
  pickupTime?: string;
  specialInstructions?: string;
  deliveryLocation?: DeliveryLocation;
  paymentMethod: 'upi' | 'card' | 'cash';
  subtotal: number;
  discount: number;
  couponCode?: string;
  gstPercent?: number;
  tax: number;
  deliveryFee: number;
  roundOff?: number;
  grandTotal: number;
  status: OrderStatus;
  createdAt: number;
  estimatedDeliveryTime: number;
  deliveryPartner?: DeliveryPartner;
  rating?: OrderRating;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percent' | 'flat';
  value: number;
  minOrder: number;
  maxDiscount?: number;
  active: boolean;
  expiryDate?: string;
  usedCount: number;
  usageLimit?: number;
}

export interface FeaturedPairingItem {
  dishId: string;
  optionLabel?: string;
}

export interface FeaturedPairing {
  badge: string;
  title: string;
  description: string;
  items: FeaturedPairingItem[];
}

export interface AdminReservation extends ReservationData {
  id: string;
  status: 'pending' | 'confirmed' | 'declined' | 'seated';
  createdAt: number;
}

export interface CustomerReview {
  id: string;
  orderId?: string;
  customerName: string;
  stars: number;
  comment: string;
  dishTried?: string;
  createdAt: number;
  hidden?: boolean;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  createdAt: number;
}

export interface CafeOpeningHour {
  day: string;
  open: string;
  close: string;
  isClosed: boolean;
}

export interface CafeSettings {
  cafeName: string;
  alternateName: string;
  logoMain: string;
  logoSub: string;
  tagline: string;
  phone: string;
  whatsappNumber: string;
  email: string;
  address: string;
  cafeLat: number;
  cafeLng: number;
  cafePinVerified?: boolean;
  coordinates: {
    lat: number;
    lng: number;
  };
  deliveryEnabled: boolean;
  deliveryRadiusKm: number;
  minOrderDelivery: number;
  deliveryFeeTiers: DeliveryFeeTier[];
  freeDeliveryAbove?: number;
  upiId?: string;
  gstPercent: number;
  estimatedPrepTimeMinutes: number;
  isOpen: boolean;
  demoMode: boolean;
  pureVeg: boolean;
  seatingOptions: string[];
  tableNumbers: string[];
  heroAutoplaySeconds: number;
  accentColor: string;
  hoursSchedule: CafeOpeningHour[];
  featuredPairing: FeaturedPairing;
}

export interface CustomerSummary {
  phone: string;
  name: string;
  orderCount: number;
  totalSpent: number;
  firstOrderTimestamp: number;
  lastOrderTimestamp: number;
}
