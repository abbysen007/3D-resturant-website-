import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  Tag,
  Truck,
  Store,
  UtensilsCrossed,
  ArrowRight,
  ArrowLeft,
  MessageCircle,
  AlertTriangle,
  MapPin,
  Clock,
  Info,
  ExternalLink,
  Smartphone,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import QRCode from 'qrcode';
import {
  CartItem,
  Dish,
  DishOption,
  DeliveryLocation,
  OrderRecord,
  formatCartItemName,
  formatItemCount,
  getCartItemUnitPrice,
  formatRupees,
  formatSignedRupees,
} from '../types/cafe';
import {
  getDishes,
  getSettings,
  validateCouponCode,
  incrementCouponUsage,
  saveOrder,
} from '../services/dataService';
import {
  calcTotals,
  generateOrderId,
  assignDeliveryPartner,
  generateTimeSlotsFromHours,
  getCafeOpenStatus,
  buildGoogleMapsPinUrl,
} from '../services/orderService';
import { CONFETTI_COLORS, MOTION_EASINGS, MOTION_SPRINGS } from '../config/motionTokens';
import { DeliveryLocationPicker } from './DeliveryLocationPicker';
import { DishImage } from './DishImage';
import { RollingNumber, useMotionMode } from './MotionPrimitives';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (itemKey: string, qty: number) => void;
  onRemove: (itemKey: string) => void;
  onClearCart: () => void;
  onAddToCart?: (dish: Dish, selectedOption?: DishOption) => void;
  onShowToast: (msg: string) => void;
  onOrderPlaced: (orderId: string) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemove,
  onClearCart,
  onAddToCart,
  onShowToast,
  onOrderPlaced,
}) => {
  const settings = getSettings();
  const openStatus = getCafeOpenStatus(settings);
  const motionMode = useMotionMode();

  const [step, setStep] = useState<'cart' | 'details' | 'review' | 'success'>('cart');
  const [orderType, setOrderType] = useState<'delivery' | 'dine-in' | 'pickup'>(() =>
    settings.deliveryEnabled ? 'delivery' : 'dine-in'
  );
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [tableNumber, setTableNumber] = useState(
    () => settings.tableNumbers?.[0] || 'Table 01'
  );
  const [pickupTime, setPickupTime] = useState('ASAP (~20 mins)');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'cash'>('upi');
  const [deliveryLocation, setDeliveryLocation] = useState<DeliveryLocation | null>(null);
  const [locationValid, setLocationValid] = useState(false);

  // Collapsible order summary inside Step 1 (Details)
  const [showOrderSummaryInDetails, setShowOrderSummaryInDetails] = useState(false);

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(
    null
  );
  const [couponError, setCouponError] = useState<string | null>(null);

  // Validation & shake state
  const [touchedDetails, setTouchedDetails] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);

  // UPI QR data URL
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string | null>(null);

  // Completed order reference
  const [placedOrder, setPlacedOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseDrawer();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!settings.deliveryEnabled && orderType === 'delivery') {
      setOrderType('pickup');
    }
  }, [settings.deliveryEnabled, orderType]);

  // Single authoritative integer-paise totals calculation
  const totals = useMemo(() => {
    const distanceKm =
      orderType === 'delivery' && deliveryLocation ? deliveryLocation.distanceKm : 0;
    return calcTotals({
      items,
      discount: appliedCoupon?.discount ?? 0,
      gstPercent: settings.gstPercent ?? 5,
      orderType: step === 'cart' ? 'pickup' : orderType,
      distanceKm,
      settings,
    });
  }, [items, appliedCoupon, settings, step, orderType, deliveryLocation]);

  // Re-validate coupon if subtotal drops below minOrder
  useEffect(() => {
    if (!appliedCoupon) return;
    const rawSubtotal = items.reduce(
      (sum, it) => sum + getCartItemUnitPrice(it) * it.quantity,
      0
    );
    const check = validateCouponCode(appliedCoupon.code, rawSubtotal);
    if (!check.valid) {
      setAppliedCoupon(null);
      setCouponError(check.error || 'Promo removed because subtotal changed.');
    } else if (check.discount !== appliedCoupon.discount) {
      setAppliedCoupon({ code: appliedCoupon.code, discount: check.discount });
    }
  }, [items, appliedCoupon]);

  // "Complete your meal" 3 suggestions from categories not yet in cart
  const suggestions = useMemo(() => {
    const allDishes = getDishes().filter((d) => d.available !== false);
    const inCartIds = new Set(items.map((it) => it.dish.id));
    const inCartCats = new Set(items.map((it) => it.dish.category));

    const fromOtherCats = allDishes.filter(
      (d) => !inCartIds.has(d.id) && !inCartCats.has(d.category)
    );
    const fallbackPool = allDishes.filter((d) => !inCartIds.has(d.id));
    const pool =
      fromOtherCats.length >= 3 ? fromOtherCats : [...fromOtherCats, ...fallbackPool];

    const unique: Dish[] = [];
    const seen = new Set<string>();
    for (const d of pool) {
      if (!seen.has(d.id)) {
        seen.add(d.id);
        unique.push(d);
      }
      if (unique.length === 3) break;
    }
    return unique;
  }, [items]);

  const pickupSlots = useMemo(() => generateTimeSlotsFromHours(settings), [settings]);

  // UPI deep link & QR code when upiId is configured
  const upiDeepLink = useMemo(() => {
    const pa = settings.upiId?.trim();
    if (!pa || totals.grandTotal <= 0) return null;
    const pn = encodeURIComponent(settings.cafeName);
    const tn = encodeURIComponent(`Order at ${settings.cafeName}`);
    return `upi://pay?pa=${encodeURIComponent(pa)}&pn=${pn}&am=${totals.grandTotal}&cu=INR&tn=${tn}`;
  }, [settings.upiId, settings.cafeName, totals.grandTotal]);

  useEffect(() => {
    if (!upiDeepLink || step !== 'review' || paymentMethod !== 'upi') {
      setUpiQrDataUrl(null);
      return;
    }
    let active = true;
    QRCode.toDataURL(upiDeepLink, {
      width: 172,
      margin: 1,
      color: { dark: '#2A1B14', light: '#FAF5EC' },
    })
      .then((url) => {
        if (active) setUpiQrDataUrl(url);
      })
      .catch(() => {
        if (active) setUpiQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [upiDeepLink, step, paymentMethod]);

  const totalItemCount = items.reduce((sum, it) => sum + it.quantity, 0);

  // Validation helpers
  const cleanPhoneDigits = customerPhone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
  const isNameValid = customerName.trim().length >= 2;
  const isPhoneValid = /^[6-9]\d{9}$/.test(cleanPhoneDigits);
  const isEmailValid =
    customerEmail.trim() === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim());
  const minDeliveryMet =
    orderType !== 'delivery' ||
    !settings.minOrderDelivery ||
    totals.subtotal >= settings.minOrderDelivery;
  const isDeliveryReady =
    orderType !== 'delivery' || (Boolean(deliveryLocation) && locationValid && minDeliveryMet);

  const canProceedToReview = isNameValid && isPhoneValid && isEmailValid && isDeliveryReady;
  const canPlaceOrder = openStatus.open && items.length > 0 && canProceedToReview;

  const disabledReason = !openStatus.open
    ? openStatus.reason || `${settings.cafeName} is currently closed for orders.`
    : !isNameValid
    ? 'Enter your name (at least 2 characters).'
    : !isPhoneValid
    ? 'Enter a valid 10-digit Indian mobile number.'
    : !isEmailValid
    ? 'Enter a valid email address or leave it blank.'
    : orderType === 'delivery' && !minDeliveryMet
    ? `Minimum order for delivery is ₹${settings.minOrderDelivery}.`
    : orderType === 'delivery' && (!deliveryLocation || !locationValid)
    ? `Drop a pin within ${settings.deliveryRadiusKm} km and tap "Confirm this location".`
    : null;

  const handleApplyCoupon = () => {
    setCouponError(null);
    if (!couponInput.trim()) return;
    const res = validateCouponCode(couponInput, totals.subtotal);
    if (res.valid && res.coupon) {
      setAppliedCoupon({ code: res.coupon.code, discount: res.discount });
      onShowToast(`Applied ${res.coupon.code}: saved ₹${res.discount}!`);
    } else {
      setAppliedCoupon(null);
      setCouponError(res.error || 'Promo code could not be applied.');
    }
  };

  const handleContinueToReview = () => {
    setTouchedDetails(true);
    if (!canProceedToReview) {
      setShakeKey((k) => k + 1);
      if (disabledReason) onShowToast(disabledReason);
      return;
    }
    setStep('review');
  };

  const handlePlaceOrder = () => {
    setTouchedDetails(true);
    if (!canPlaceOrder) {
      setShakeKey((k) => k + 1);
      if (disabledReason) onShowToast(disabledReason);
      return;
    }

    const orderId = generateOrderId();
    const now = Date.now();
    const estMins =
      orderType === 'delivery'
        ? deliveryLocation?.estimatedMinutes || 25
        : settings.estimatedPrepTimeMinutes || 18;

    const finalTotals = calcTotals({
      items,
      discount: appliedCoupon?.discount ?? 0,
      gstPercent: settings.gstPercent ?? 5,
      orderType,
      distanceKm:
        orderType === 'delivery' && deliveryLocation ? deliveryLocation.distanceKm : 0,
      settings,
    });

    const newOrder: OrderRecord = {
      id: orderId,
      items: items.map((it) => ({ ...it })),
      orderType,
      customerName: customerName.trim(),
      customerPhone: `+91 ${cleanPhoneDigits.slice(0, 5)} ${cleanPhoneDigits.slice(5)}`,
      customerEmail: customerEmail.trim() || undefined,
      tableNumber: orderType === 'dine-in' ? tableNumber.trim() || 'Table 01' : undefined,
      pickupTime: orderType === 'pickup' ? pickupTime : undefined,
      specialInstructions: specialInstructions.trim() || undefined,
      deliveryLocation:
        orderType === 'delivery' && deliveryLocation ? deliveryLocation : undefined,
      paymentMethod,
      subtotal: finalTotals.subtotal,
      discount: finalTotals.discount,
      couponCode: appliedCoupon?.code,
      gstPercent: finalTotals.gstPercent,
      tax: finalTotals.tax,
      deliveryFee: finalTotals.deliveryFee,
      roundOff: finalTotals.roundOff,
      grandTotal: finalTotals.grandTotal,
      status: 'confirmed',
      createdAt: now,
      estimatedDeliveryTime: now + estMins * 60 * 1000,
      deliveryPartner: orderType === 'delivery' ? assignDeliveryPartner(orderId) : undefined,
    };

    saveOrder(newOrder);
    if (appliedCoupon) {
      incrementCouponUsage(appliedCoupon.code);
    }

    setPlacedOrder(newOrder);
    setStep('success');
    onClearCart();
    setAppliedCoupon(null);
    setCouponInput('');

    if (motionMode === 'full') {
      confetti({
        particleCount: 40,
        spread: 60,
        ticks: 60,
        origin: { y: 0.65 },
        colors: [...CONFETTI_COLORS],
      });
    }
  };

  const buildWhatsAppLink = (order: OrderRecord) => {
    const itemLines = order.items
      .map(
        (it) =>
          `• ${it.quantity}× ${formatCartItemName(it)} — ₹${
            getCartItemUnitPrice(it) * it.quantity
          }`
      )
      .join('\n');

    const modeBlock =
      order.orderType === 'delivery' && order.deliveryLocation
        ? `Address: ${order.deliveryLocation.address}\n${
            order.deliveryLocation.landmark
              ? `Landmark: ${order.deliveryLocation.landmark}\n`
              : ''
          }Map Pin: ${
            order.deliveryLocation.mapsUrl ||
            buildGoogleMapsPinUrl(order.deliveryLocation.lat, order.deliveryLocation.lng)
          }\n`
        : order.orderType === 'dine-in'
        ? `Table: ${order.tableNumber || 'Table 01'}\n`
        : `Pickup at: ${order.pickupTime || 'ASAP'} (${settings.address})\n`;

    const roundOffLine =
      typeof order.roundOff === 'number' && order.roundOff !== 0
        ? `\nRound off: ${formatSignedRupees(order.roundOff)}`
        : '';

    const msg = `Hello ${settings.cafeName}!\nOrder *${order.id}* (${order.orderType.toUpperCase()})\nGuest: ${
      order.customerName
    } (${order.customerPhone})\n${modeBlock}\nItems:\n${itemLines}\n\nSubtotal: ${formatRupees(
      order.subtotal
    )}${order.discount > 0 ? `\nDiscount: -${formatRupees(order.discount)}` : ''}\nGST (${
      order.gstPercent ?? settings.gstPercent
    }%): ${formatRupees(order.tax, true)}${
      order.orderType === 'delivery'
        ? `\nDelivery Fee: ${order.deliveryFee === 0 ? 'FREE' : formatRupees(order.deliveryFee)}`
        : ''
    }${roundOffLine}\n*Grand Total: ₹${order.grandTotal}* (${order.paymentMethod.toUpperCase()})`;

    return `https://wa.me/${settings.whatsappNumber.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
      msg
    )}`;
  };

  const handleCloseDrawer = () => {
    if (step === 'success') {
      setStep('cart');
      setPlacedOrder(null);
      setTouchedDetails(false);
    }
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-[75] flex justify-end bg-ink/55 backdrop-blur-md"
          onClick={handleCloseDrawer}
          role="dialog"
          aria-modal="true"
          aria-label="Order Bag and Checkout"
        >
          <motion.div
            initial={motionMode === 'reduced' ? { opacity: 0 } : { x: '100%' }}
            animate={motionMode === 'reduced' ? { opacity: 1 } : { x: '0%' }}
            exit={motionMode === 'reduced' ? { opacity: 0 } : { x: '100%' }}
            transition={MOTION_SPRINGS.gentle}
            className="relative w-full sm:w-[480px] h-[100dvh] bg-surface border-l border-line shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Header */}
            <div className="relative z-10 px-5 py-4 border-b border-line bg-bg shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-primary-soft border border-primary/20 flex items-center justify-center text-primary shrink-0">
                    <ShoppingBag className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-serif text-2xl font-bold text-ink leading-none truncate">
                      {step === 'cart'
                        ? 'Your Order'
                        : step === 'details'
                        ? 'Checkout · Details'
                        : step === 'review'
                        ? 'Review & Pay'
                        : 'Order Confirmed'}
                    </h2>
                    <p className="text-xs font-mono text-primary mt-1 truncate font-semibold">
                      {step === 'cart' && totalItemCount > 0
                        ? `${formatItemCount(totalItemCount)} · ${settings.cafeName}`
                        : settings.cafeName}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCloseDrawer}
                  className="w-11 h-11 rounded-full bg-surface border border-line text-ink hover:bg-primary hover:text-on-primary hover:border-primary flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  aria-label="Close order drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 2-Step Checkout Indicator */}
              {(step === 'details' || step === 'review') && (
                <div className="mt-3.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setStep('details')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      step === 'details'
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'bg-mint/12 text-mint border border-mint/30'
                    }`}
                  >
                    <span>1. Details</span>
                  </button>
                  <div
                    className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                      step === 'review'
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'bg-surface-2 text-muted border border-line'
                    }`}
                  >
                    <span>2. Review &amp; Pay</span>
                  </div>
                </div>
              )}
            </div>

            {/* Scrollable Body */}
            <div className="relative z-10 flex-1 overflow-y-auto px-5 py-5 space-y-5">
              {!openStatus.open && step !== 'success' && (
                <div className="p-3.5 rounded-2xl bg-accent-soft border border-accent text-xs text-ink flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span>{openStatus.reason}</span>
                </div>
              )}

              <AnimatePresence mode="wait" initial={false}>
                {/* ==================== CART VIEW ==================== */}
                {step === 'cart' && (
                  <motion.div
                    key="step-cart"
                    initial={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, x: -16 }}
                    transition={{ duration: 0.24, ease: MOTION_EASINGS.expoOut }}
                    className="space-y-5"
                  >
                    {items.length === 0 ? (
                      <div className="py-12 text-center space-y-5">
                        <div className="w-20 h-20 mx-auto rounded-full bg-bg-alt border border-line flex items-center justify-center text-primary">
                          <ShoppingBag className="w-9 h-9" />
                        </div>
                        <div className="space-y-1.5">
                          <h3 className="font-serif text-2xl font-bold text-ink">
                            Your order bag is empty
                          </h3>
                          <p className="text-sm text-muted max-w-xs mx-auto">
                            Add freshly made Indian staples, shakes, sundaes, or mocktails to start
                            your order.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            handleCloseDrawer();
                            document
                              .getElementById('menu')
                              ?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="min-h-[52px] px-7 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-sm tracking-wide cursor-pointer shadow-lg transition-colors"
                        >
                          Browse menu
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* Line Items */}
                        <div className="space-y-3">
                          {items.map((item) => {
                            const unitPrice = getCartItemUnitPrice(item);
                            return (
                              <div
                                key={item.key}
                                className="p-3.5 rounded-2xl bg-surface-2 border border-line flex items-center gap-3.5"
                              >
                                <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-line bg-bg-alt">
                                  <DishImage
                                    dishId={item.dish.id}
                                    dishName={item.dish.name}
                                    category={item.dish.category}
                                    src={item.dish.image}
                                    alt={item.dish.imageMeta?.alt || item.dish.imageAlt}
                                    focalPoint={item.dish.focalPoint}
                                    sizes="80px"
                                  />
                                </div>

                                <div className="flex-1 min-w-0">
                                  <div className="flex items-start justify-between gap-2">
                                    <h4 className="font-serif text-lg font-bold text-ink leading-snug">
                                      {formatCartItemName(item)}
                                    </h4>
                                    <span className="font-num text-sm font-bold text-primary shrink-0">
                                      ₹{unitPrice * item.quantity}
                                    </span>
                                  </div>
                                  <p className="font-num text-xs text-muted mt-0.5">
                                    ₹{unitPrice} each
                                  </p>

                                  <div className="mt-2.5 flex items-center justify-between gap-2">
                                    <div className="inline-flex items-center rounded-full bg-surface border border-line p-0.5 shadow-xs">
                                      <button
                                        type="button"
                                        onClick={() => onUpdateQuantity(item.key, item.quantity - 1)}
                                        className="w-8 h-8 rounded-full flex items-center justify-center text-ink hover:text-primary cursor-pointer"
                                        aria-label={`Decrease ${item.dish.name} quantity`}
                                      >
                                        <Minus className="w-3.5 h-3.5" />
                                      </button>
                                      <span className="px-2.5 font-num text-sm font-bold text-ink">
                                        {item.quantity}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => onUpdateQuantity(item.key, item.quantity + 1)}
                                        className="w-8 h-8 rounded-full flex items-center justify-center text-ink hover:text-primary cursor-pointer"
                                        aria-label={`Increase ${item.dish.name} quantity`}
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => onRemove(item.key)}
                                      className="w-9 h-9 rounded-full flex items-center justify-center text-muted hover:text-danger transition-colors cursor-pointer"
                                      aria-label={`Remove ${item.dish.name}`}
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Complete Your Meal Strip */}
                        {onAddToCart && suggestions.length > 0 && (
                          <div className="space-y-2.5">
                            <p className="text-xs font-mono uppercase tracking-wider text-primary font-bold">
                              Complete your meal
                            </p>
                            <div className="grid grid-cols-3 gap-2.5">
                              {suggestions.map((dish) => {
                                const basePrice = dish.options?.[0]?.price ?? dish.price;
                                return (
                                  <div
                                    key={dish.id}
                                    className="rounded-xl bg-surface-2 border border-line p-2 flex flex-col justify-between gap-2"
                                  >
                                    <div>
                                      <div className="aspect-[4/3] rounded-lg overflow-hidden mb-1.5 border border-line bg-bg-alt">
                                        <DishImage
                                          dishId={dish.id}
                                          dishName={dish.name}
                                          category={dish.category}
                                          src={dish.image}
                                          alt={dish.imageMeta?.alt || dish.imageAlt}
                                          focalPoint={dish.focalPoint}
                                          sizes="120px"
                                        />
                                      </div>
                                      <p className="text-xs font-semibold text-ink line-clamp-1">
                                        {dish.name}
                                      </p>
                                      <p className="text-xs font-num font-bold text-primary">
                                        ₹{basePrice}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => onAddToCart(dish, dish.options?.[0])}
                                      className="w-full min-h-[34px] rounded-lg bg-surface border border-primary/35 text-primary hover:bg-primary hover:text-on-primary text-xs font-bold transition-colors cursor-pointer"
                                    >
                                      + Add
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Promo Code */}
                        <div className="p-4 rounded-2xl bg-surface-2 border border-line space-y-2.5">
                          <div className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-primary font-bold">
                            <Tag className="w-3.5 h-3.5" />
                            <span>Promo Code</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              placeholder="TRIVENI10 or HOUZZ50"
                              value={couponInput}
                              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                              className="flex-1 min-h-[48px] px-3.5 py-2 rounded-xl bg-surface border border-line text-base font-mono uppercase text-ink placeholder:text-muted/65 focus:outline-none focus:border-primary"
                            />
                            <button
                              type="button"
                              onClick={handleApplyCoupon}
                              className="min-h-[48px] px-4 rounded-xl border-2 border-primary text-primary hover:bg-primary hover:text-on-primary font-bold text-xs uppercase transition-colors cursor-pointer"
                            >
                              Apply
                            </button>
                          </div>
                          {couponError && <p className="text-xs text-danger">{couponError}</p>}
                          {appliedCoupon && (
                            <div className="flex items-center justify-between text-xs text-mint font-semibold">
                              <span>
                                {appliedCoupon.code} applied (-₹{appliedCoupon.discount})
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setAppliedCoupon(null);
                                  setCouponError(null);
                                }}
                                className="underline text-muted hover:text-ink cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Authoritative Paise Totals Summary */}
                        <div className="p-4 rounded-2xl bg-surface-2 border border-line space-y-2 text-sm font-num">
                          <div className="flex justify-between text-muted">
                            <span>Subtotal ({formatItemCount(totalItemCount)})</span>
                            <span className="text-ink font-medium">
                              {formatRupees(totals.subtotal)}
                            </span>
                          </div>
                          {totals.discount > 0 && (
                            <div className="flex justify-between text-mint font-medium">
                              <span>Discount ({appliedCoupon?.code})</span>
                              <span>-{formatRupees(totals.discount)}</span>
                            </div>
                          )}
                          <div className="flex justify-between text-muted">
                            <span>GST ({totals.gstPercent}%)</span>
                            <span className="text-ink font-medium">
                              {formatRupees(totals.tax, true)}
                            </span>
                          </div>
                          {totals.roundOff !== 0 && (
                            <div className="flex justify-between text-muted">
                              <span>Round off</span>
                              <span className="text-ink font-medium">
                                {formatSignedRupees(totals.roundOff)}
                              </span>
                            </div>
                          )}
                          <div className="pt-2.5 border-t border-line flex justify-between text-base font-bold text-ink">
                            <span>Estimated Total</span>
                            <span className="text-primary">
                              ₹<RollingNumber value={totals.grandTotal} />
                            </span>
                          </div>
                          <p className="text-xs font-sans text-muted">
                            Delivery fee (if applicable) is calculated by distance at checkout.
                          </p>
                        </div>
                      </>
                    )}
                  </motion.div>
                )}

                {/* ==================== STEP 1: DETAILS ==================== */}
                {step === 'details' && (
                  <motion.div
                    key={`step-details-${shakeKey}`}
                    initial={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, x: 16 }}
                    animate={
                      shakeKey > 0 && motionMode !== 'reduced'
                        ? { opacity: 1, x: [0, -6, 6, -4, 4, 0] }
                        : { opacity: 1, x: 0 }
                    }
                    exit={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, x: -16 }}
                    transition={{ duration: 0.28, ease: MOTION_EASINGS.expoOut }}
                    className="space-y-5"
                  >
                    {/* Collapsible "Your order" summary */}
                    <div className="rounded-2xl bg-surface-2 border border-line overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setShowOrderSummaryInDetails((s) => !s)}
                        className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between text-left cursor-pointer"
                      >
                        <span className="text-xs font-bold text-ink flex items-center gap-2">
                          <ShoppingBag className="w-4 h-4 text-primary" />
                          <span>
                            Your order ({formatItemCount(totalItemCount)}) · ₹{totals.grandTotal}
                          </span>
                        </span>
                        {showOrderSummaryInDetails ? (
                          <ChevronUp className="w-4 h-4 text-muted" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-muted" />
                        )}
                      </button>

                      {showOrderSummaryInDetails && (
                        <div className="px-4 pb-3.5 pt-1 border-t border-line space-y-1.5 text-xs">
                          {items.map((it) => (
                            <div key={it.key} className="flex justify-between gap-2 text-ink">
                              <span>
                                {it.quantity}× {formatCartItemName(it)}
                              </span>
                              <span className="font-num font-semibold text-primary shrink-0">
                                ₹{getCartItemUnitPrice(it) * it.quantity}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Segmented Order Mode */}
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        {
                          id: 'delivery' as const,
                          label: 'Delivery',
                          icon: Truck,
                          disabled: !settings.deliveryEnabled,
                        },
                        {
                          id: 'dine-in' as const,
                          label: 'Dine-in',
                          icon: UtensilsCrossed,
                          disabled: false,
                        },
                        {
                          id: 'pickup' as const,
                          label: 'Pickup',
                          icon: Store,
                          disabled: false,
                        },
                      ].map((opt) => {
                        const Icon = opt.icon;
                        const active = orderType === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={opt.disabled}
                            onClick={() => setOrderType(opt.id)}
                            className={`min-h-[56px] py-2 px-2 rounded-2xl border text-xs font-bold uppercase tracking-wider flex flex-col items-center justify-center gap-1 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              active
                                ? 'bg-primary text-on-primary border-primary shadow-md'
                                : 'bg-surface-2 text-ink border-line hover:border-primary/40'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Guest Info */}
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-ink mb-1">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Your name"
                          className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-surface border border-line text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-primary"
                        />
                        {touchedDetails && !isNameValid && (
                          <p className="text-xs text-danger mt-1">
                            Please enter at least 2 characters.
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-ink mb-1">
                          Mobile Number (India) *
                        </label>
                        <input
                          type="tel"
                          required
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="10-digit mobile number"
                          className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-surface border border-line text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-primary"
                        />
                        {touchedDetails && !isPhoneValid && (
                          <p className="text-xs text-danger mt-1">
                            Enter a valid 10-digit mobile number starting with 6–9.
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-ink mb-1">
                          Email (Optional)
                        </label>
                        <input
                          type="email"
                          value={customerEmail}
                          onChange={(e) => setCustomerEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-surface border border-line text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-primary"
                        />
                        {touchedDetails && !isEmailValid && (
                          <p className="text-xs text-danger mt-1">
                            Please enter a valid email address.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Mode-Specific Details */}
                    {orderType === 'dine-in' && (
                      <div className="p-4 rounded-2xl bg-surface-2 border border-line space-y-2">
                        <label className="block text-xs font-semibold text-ink">
                          Select Table *
                        </label>
                        <select
                          value={tableNumber}
                          onChange={(e) => setTableNumber(e.target.value)}
                          className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-surface border border-line text-base text-ink focus:outline-none focus:border-primary"
                        >
                          {(settings.tableNumbers || ['Table 01', 'Table 02', 'Table 03']).map(
                            (tbl) => (
                              <option key={tbl} value={tbl}>
                                {tbl}
                              </option>
                            )
                          )}
                        </select>
                      </div>
                    )}

                    {orderType === 'pickup' && (
                      <div className="p-4 rounded-2xl bg-surface-2 border border-line space-y-3">
                        <div className="flex items-start gap-2 text-xs text-ink">
                          <MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                          <div>
                            <p className="font-mono text-primary uppercase tracking-wider font-bold">
                              Pickup Location
                            </p>
                            <p className="text-sm text-ink mt-0.5">{settings.address}</p>
                          </div>
                        </div>
                        <div>
                          <label className="flex items-center gap-1.5 text-xs font-semibold text-ink mb-1">
                            <Clock className="w-3.5 h-3.5 text-primary" />
                            <span>Pickup Time</span>
                          </label>
                          <select
                            value={pickupTime}
                            onChange={(e) => setPickupTime(e.target.value)}
                            className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-surface border border-line text-base text-ink focus:outline-none focus:border-primary"
                          >
                            <option value="ASAP (~20 mins)">
                              ASAP (~{settings.estimatedPrepTimeMinutes || 18} mins)
                            </option>
                            {pickupSlots.map((slot) => (
                              <option key={slot} value={slot}>
                                Today · {slot}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    {orderType === 'delivery' && (
                      <>
                        {settings.minOrderDelivery > 0 &&
                          totals.subtotal < settings.minOrderDelivery && (
                            <div className="p-3 rounded-xl bg-accent-soft border border-accent text-xs text-ink">
                              Minimum order for delivery is ₹{settings.minOrderDelivery} (add ₹
                              {settings.minOrderDelivery - totals.subtotal} more).
                            </div>
                          )}
                        <DeliveryLocationPicker
                          subtotal={totals.subtotal}
                          initialLocation={deliveryLocation}
                          onLocationConfirmed={(loc, valid) => {
                            setDeliveryLocation(loc);
                            setLocationValid(valid);
                          }}
                          onSwitchOrderMode={(nextMode) => setOrderType(nextMode)}
                        />
                      </>
                    )}
                  </motion.div>
                )}

                {/* ==================== STEP 2: REVIEW & PAY ==================== */}
                {step === 'review' && (
                  <motion.div
                    key="step-review"
                    initial={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, x: 16 }}
                    transition={{ duration: 0.24, ease: MOTION_EASINGS.expoOut }}
                    className="space-y-5"
                  >
                    {/* Guest & Mode Summary */}
                    <div className="p-4 rounded-2xl bg-surface-2 border border-line space-y-1.5 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs uppercase tracking-wider text-primary font-bold">
                          {orderType === 'delivery'
                            ? 'Delivery Details'
                            : orderType === 'dine-in'
                            ? 'Dine-in Details'
                            : 'Pickup Details'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setStep('details')}
                          className="text-xs font-semibold text-primary underline cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                      <p className="text-ink font-semibold">
                        {customerName} · +91 {cleanPhoneDigits}
                      </p>
                      {orderType === 'delivery' && deliveryLocation && (
                        <p className="text-xs text-muted">{deliveryLocation.address}</p>
                      )}
                      {orderType === 'dine-in' && (
                        <p className="text-xs text-muted">{tableNumber}</p>
                      )}
                      {orderType === 'pickup' && (
                        <p className="text-xs text-muted">
                          Pickup at {pickupTime} · {settings.address}
                        </p>
                      )}
                    </div>

                    {/* Order Items */}
                    <div className="p-4 rounded-2xl bg-surface-2 border border-line space-y-2 text-sm">
                      <p className="font-mono text-xs uppercase tracking-wider text-primary font-bold">
                        Order Items ({formatItemCount(totalItemCount)})
                      </p>
                      {items.map((it) => (
                        <div key={it.key} className="flex justify-between gap-2 text-ink">
                          <span>
                            {it.quantity}× {formatCartItemName(it)}
                          </span>
                          <span className="font-num font-bold text-primary shrink-0">
                            ₹{getCartItemUnitPrice(it) * it.quantity}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Kitchen Notes */}
                    <div>
                      <label className="block text-xs font-semibold text-ink mb-1">
                        Kitchen Notes (Optional)
                      </label>
                      <textarea
                        rows={2}
                        value={specialInstructions}
                        onChange={(e) => setSpecialInstructions(e.target.value)}
                        placeholder="Less ice, extra butter, pack cutlery..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-line text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-primary"
                      />
                    </div>

                    {/* Payment Method */}
                    <div className="space-y-3">
                      <span className="block font-mono text-xs uppercase tracking-wider text-primary font-bold">
                        Payment Preference
                      </span>

                      <div className="grid grid-cols-1 gap-2">
                        {[
                          {
                            id: 'upi' as const,
                            label: 'UPI',
                            sub: settings.upiId
                              ? `Pay via UPI app (${settings.upiId})`
                              : 'Pay via UPI to our rider or at the counter',
                          },
                          {
                            id: 'cash' as const,
                            label:
                              orderType === 'delivery'
                                ? 'Cash or UPI on delivery'
                                : 'Cash or UPI at counter',
                            sub: 'Pay when your order arrives or at the counter',
                          },
                          {
                            id: 'card' as const,
                            label: 'Card at counter',
                            sub: 'Swipe or tap card at the cafe desk',
                          },
                        ].map((pm) => {
                          const active = paymentMethod === pm.id;
                          return (
                            <button
                              key={pm.id}
                              type="button"
                              onClick={() => setPaymentMethod(pm.id)}
                              className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                                active
                                  ? 'bg-primary-soft border-primary text-ink'
                                  : 'bg-surface border-line text-ink hover:border-primary/40'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-sm">{pm.label}</span>
                                <span
                                  className={`w-4 h-4 rounded-full border-2 ${
                                    active ? 'border-primary bg-primary' : 'border-muted/50'
                                  }`}
                                />
                              </div>
                              <p className="text-xs text-muted mt-0.5">{pm.sub}</p>
                            </button>
                          );
                        })}
                      </div>

                      {/* Honest Payment Disclosure */}
                      <div className="p-3 rounded-xl bg-surface-2 border border-line flex items-start gap-2 text-xs text-muted">
                        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        <span>
                          No online payment is collected on this website. Payment is settled
                          directly via UPI app, cash, or card on delivery/at the counter.
                        </span>
                      </div>

                      {/* UPI App Link + QR Code */}
                      {paymentMethod === 'upi' && (
                        <div className="p-4 rounded-2xl bg-surface-2 border border-line space-y-3">
                          {upiDeepLink ? (
                            <>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-xs font-mono text-primary font-bold">
                                  <Smartphone className="w-4 h-4" />
                                  <span>Direct UPI Payment</span>
                                </div>
                                <span className="text-xs font-mono text-muted">
                                  {settings.upiId}
                                </span>
                              </div>
                              {upiQrDataUrl && (
                                <div className="flex justify-center py-1">
                                  <img
                                    src={upiQrDataUrl}
                                    alt="UPI Payment QR Code"
                                    className="w-40 h-40 rounded-xl border border-line bg-bg p-1.5"
                                  />
                                </div>
                              )}
                              <a
                                href={upiDeepLink}
                                className="w-full min-h-[48px] px-4 rounded-full bg-surface border-2 border-primary text-primary hover:bg-primary hover:text-on-primary text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Pay with UPI app · ₹{totals.grandTotal}</span>
                              </a>
                            </>
                          ) : (
                            <p className="text-xs text-muted">
                              Pay via UPI directly to our delivery rider or at the{' '}
                              {settings.cafeName} counter when your order is ready.
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Authoritative Final Totals Breakdown */}
                    <div className="p-4 rounded-2xl bg-surface-2 border border-line space-y-2 text-sm font-num">
                      <div className="flex justify-between text-muted">
                        <span>Subtotal</span>
                        <span className="text-ink font-medium">
                          {formatRupees(totals.subtotal)}
                        </span>
                      </div>
                      {totals.discount > 0 && (
                        <div className="flex justify-between text-mint font-medium">
                          <span>Discount ({appliedCoupon?.code})</span>
                          <span>-{formatRupees(totals.discount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-muted">
                        <span>GST ({totals.gstPercent}%)</span>
                        <span className="text-ink font-medium">
                          {formatRupees(totals.tax, true)}
                        </span>
                      </div>
                      {orderType === 'delivery' && (
                        <div className="flex justify-between text-muted">
                          <span>Delivery Fee</span>
                          <span className="text-ink font-medium">
                            {totals.deliveryFee === 0
                              ? 'FREE'
                              : formatRupees(totals.deliveryFee)}
                          </span>
                        </div>
                      )}
                      {totals.roundOff !== 0 && (
                        <div className="flex justify-between text-muted">
                          <span>Round off</span>
                          <span className="text-ink font-medium">
                            {formatSignedRupees(totals.roundOff)}
                          </span>
                        </div>
                      )}
                      <div className="pt-2.5 border-t border-line flex justify-between text-base font-bold text-ink">
                        <span>Grand Total</span>
                        <span className="text-primary">
                          ₹<RollingNumber value={totals.grandTotal} />
                        </span>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ==================== CONFIRMATION ==================== */}
                {step === 'success' && placedOrder && (
                  <motion.div
                    key="step-success"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.32, ease: MOTION_EASINGS.expoOut }}
                    className="py-4 text-center space-y-5"
                  >
                    {/* Animated SVG Checkmark */}
                    <div className="w-16 h-16 mx-auto rounded-full bg-mint/12 border-2 border-mint flex items-center justify-center">
                      <svg
                        width="32"
                        height="32"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="text-mint"
                        aria-hidden="true"
                      >
                        <motion.path
                          d="M5 13l4 4L19 7"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.45, ease: MOTION_EASINGS.expoOut }}
                        />
                      </svg>
                    </div>

                    <div className="space-y-1.5">
                      <span className="font-mono text-xs uppercase tracking-[0.2em] text-primary font-bold">
                        Order Placed Successfully
                      </span>
                      <h3 className="font-serif text-3xl font-bold text-ink">{placedOrder.id}</h3>
                      <p className="text-sm text-muted">
                        {placedOrder.orderType === 'delivery' && placedOrder.deliveryLocation
                          ? `Delivering to ${placedOrder.deliveryLocation.address}`
                          : placedOrder.orderType === 'dine-in'
                          ? `${placedOrder.tableNumber || 'Table 01'} · Dine-in`
                          : `Pickup at ${placedOrder.pickupTime || 'ASAP'}`}
                      </p>
                      <p className="text-xs font-mono font-semibold text-mint">
                        Estimated ready time:{' '}
                        {new Date(placedOrder.estimatedDeliveryTime).toLocaleTimeString('en-IN', {
                          hour: 'numeric',
                          minute: '2-digit',
                          hour12: true,
                        })}
                      </p>
                    </div>

                    {/* Full Item + Exact Paise Breakdown */}
                    <div className="p-4 rounded-2xl bg-surface-2 border border-line text-left space-y-2 text-xs font-num">
                      {placedOrder.items.map((it) => (
                        <div key={it.key} className="flex justify-between gap-2 text-ink">
                          <span>
                            {it.quantity}× {formatCartItemName(it)}
                          </span>
                          <span className="font-bold text-primary shrink-0">
                            ₹{getCartItemUnitPrice(it) * it.quantity}
                          </span>
                        </div>
                      ))}

                      <div className="pt-2.5 border-t border-line space-y-1.5">
                        <div className="flex justify-between text-muted">
                          <span>Subtotal</span>
                          <span className="text-ink">{formatRupees(placedOrder.subtotal)}</span>
                        </div>
                        {placedOrder.discount > 0 && (
                          <div className="flex justify-between text-mint">
                            <span>
                              Discount {placedOrder.couponCode ? `(${placedOrder.couponCode})` : ''}
                            </span>
                            <span>-{formatRupees(placedOrder.discount)}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-muted">
                          <span>GST ({placedOrder.gstPercent ?? settings.gstPercent}%)</span>
                          <span className="text-ink">{formatRupees(placedOrder.tax, true)}</span>
                        </div>
                        {placedOrder.orderType === 'delivery' && (
                          <div className="flex justify-between text-muted">
                            <span>Delivery Fee</span>
                            <span className="text-ink">
                              {placedOrder.deliveryFee === 0
                                ? 'FREE'
                                : formatRupees(placedOrder.deliveryFee)}
                            </span>
                          </div>
                        )}
                        {typeof placedOrder.roundOff === 'number' &&
                          placedOrder.roundOff !== 0 && (
                            <div className="flex justify-between text-muted">
                              <span>Round off</span>
                              <span className="text-ink">
                                {formatSignedRupees(placedOrder.roundOff)}
                              </span>
                            </div>
                          )}
                        <div className="pt-2 border-t border-line flex justify-between font-bold text-sm text-ink">
                          <span>Grand Total ({placedOrder.paymentMethod.toUpperCase()})</span>
                          <span className="text-primary">₹{placedOrder.grandTotal}</span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onOrderPlaced(placedOrder.id)}
                        className="w-full min-h-[52px] px-6 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-lg transition-colors"
                      >
                        <span>Track my order</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <a
                        href={buildWhatsAppLink(placedOrder)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[48px] px-6 rounded-full border-2 border-mint text-mint hover:bg-mint hover:text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Send order on WhatsApp</span>
                      </a>

                      <button
                        type="button"
                        onClick={handleCloseDrawer}
                        className="w-full min-h-[44px] text-xs font-mono uppercase tracking-wider text-muted hover:text-primary cursor-pointer"
                      >
                        Back to menu
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Sticky Footer */}
            {items.length > 0 && step !== 'success' && (
              <div className="relative z-10 p-4 border-t border-line bg-bg shrink-0 space-y-2">
                {(step === 'review' || (step === 'details' && touchedDetails)) && disabledReason && (
                  <p className="text-xs text-danger font-medium text-center">{disabledReason}</p>
                )}
                <div className="flex items-center gap-2.5">
                  {step !== 'cart' && (
                    <button
                      type="button"
                      onClick={() => setStep(step === 'review' ? 'details' : 'cart')}
                      className="min-h-[52px] px-4 rounded-full border-2 border-line text-ink hover:border-primary hover:text-primary text-xs font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                  )}

                  {step === 'cart' && (
                    <button
                      type="button"
                      disabled={!openStatus.open}
                      onClick={() => setStep('details')}
                      className="flex-1 min-h-[52px] px-6 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-45 text-on-primary font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-lg transition-all"
                    >
                      <span>
                        Proceed to checkout · ₹<RollingNumber value={totals.grandTotal} />
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}

                  {step === 'details' && (
                    <button
                      type="button"
                      disabled={orderType === 'delivery' && !isDeliveryReady}
                      onClick={handleContinueToReview}
                      className="flex-1 min-h-[52px] px-6 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-45 disabled:cursor-not-allowed text-on-primary font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-lg transition-all"
                    >
                      <span>
                        Review &amp; Pay · ₹<RollingNumber value={totals.grandTotal} />
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}

                  {step === 'review' && (
                    <button
                      type="button"
                      disabled={!canPlaceOrder}
                      onClick={handlePlaceOrder}
                      className="flex-1 min-h-[52px] px-6 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-45 disabled:cursor-not-allowed text-on-primary font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-lg transition-all"
                    >
                      <span>
                        Place order · ₹<RollingNumber value={totals.grandTotal} />
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
