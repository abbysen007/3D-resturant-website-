import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  Dish,
  DishOption,
  CartItem,
  Category,
  OrderRecord,
  CafeSettings,
  getCartItemKey,
  formatItemCount,
} from './types/cafe';
import {
  getDishes,
  getSettings,
  subscribeToDataChanges,
  verifyInitialCafeCoordinates,
} from './services/dataService';
import { hydrateDishMediaCache } from './services/dishMediaService';
import { calcTotals } from './services/orderService';
import { MOTION_EASINGS } from './config/motionTokens';
import {
  SessionPreloader,
  FlyToCartLayer,
  RollingNumber,
  useMotionMode,
  useRevealSafetyNet,
} from './components/MotionPrimitives';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { MarqueeTicker } from './components/MarqueeTicker';
import { WhyChooseUs } from './components/WhyChooseUs';
import { ExploreCategories } from './components/ExploreCategories';
import { MenuSection } from './components/MenuSection';
import { PromoBanners } from './components/PromoBanners';
import { OurStory } from './components/OurStory';
import { Testimonials } from './components/Testimonials';
import { ReservationSection } from './components/ReservationSection';
import { Footer } from './components/Footer';
import { ARModal } from './components/ARModal';
import { CartDrawer } from './components/CartDrawer';
import { DishSearchModal } from './components/DishSearchModal';
import { OrderLookupModal } from './components/OrderLookupModal';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { SelfTestPage } from './pages/SelfTestPage';
import { AdminPortalPage } from './admin/AdminPortalPage';
import { CheckCircle2, Sparkles, AlertTriangle, ShoppingBag, ArrowRight } from 'lucide-react';

type AppRoute = {
  view: 'home' | 'track' | 'admin' | 'selftest';
  orderId?: string;
};

function parseRouteFromHash(hash: string): AppRoute {
  if (hash.startsWith('#/admin-login') || hash.startsWith('#/admin')) {
    return { view: 'admin' };
  }
  if (hash.startsWith('#/selftest')) {
    return { view: 'selftest' };
  }
  const match = hash.match(/^#\/track\/([^/?#]+)/);
  return match ? { view: 'track', orderId: match[1] } : { view: 'home' };
}

export function App() {
  const motionMode = useMotionMode();
  useRevealSafetyNet();

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isOrderLookupOpen, setIsOrderLookupOpen] = useState(false);
  const [arDish, setArDish] = useState<Dish | null>(null);
  const [arOption, setArOption] = useState<DishOption | undefined>(undefined);
  const [selectedCategory, setSelectedCategory] = useState<Category | 'All'>('All');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [cafeSettings, setCafeSettings] = useState<CafeSettings>(() => getSettings());
  const [routeCurtainKey, setRouteCurtainKey] = useState(0);

  const [currentRoute, setCurrentRoute] = useState<AppRoute>(() =>
    parseRouteFromHash(window.location.hash)
  );

  // Hydrate IndexedDB media overrides once on mount
  useEffect(() => {
    hydrateDishMediaCache().catch(() => {});
  }, []);

  // Sync document.title live with Settings cafeName
  useEffect(() => {
    document.title = `${cafeSettings.cafeName} — Coffee, Indian Staples, Shakes & AR Menu`;
  }, [cafeSettings.cafeName]);

  // Verify initial Tribeni coordinates once via Nominatim if not yet verified
  useEffect(() => {
    verifyInitialCafeCoordinates().catch(() => {});
  }, []);

  // Check ?ar=<dishId> query parameter (from QR scan)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const arParam = params.get('ar');
    if (arParam) {
      const match = getDishes().find((d) => d.id === arParam || d.slug === arParam);
      if (match) {
        setArDish(match);
        setArOption(match.options?.[0]);
      }
    }
  }, []);

  // Listen to hash changes & hidden Ctrl/Cmd+Shift+A shortcut
  useEffect(() => {
    const handleHashChange = () => {
      const next = parseRouteFromHash(window.location.hash);
      setCurrentRoute((prev) => {
        if (prev.view !== next.view) {
          setRouteCurtainKey((k) => k + 1);
        }
        return next;
      });
      if (next.view !== 'home') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        window.location.hash = '#/admin-login';
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('keydown', handleKeyDown);

    const unsubscribe = subscribeToDataChanges(() => {
      setCafeSettings(getSettings());
    });

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('keydown', handleKeyDown);
      unsubscribe();
    };
  }, []);

  const navigateToTrackOrder = useCallback((orderId: string) => {
    window.location.hash = `#/track/${orderId}`;
    setCurrentRoute({ view: 'track', orderId });
    setRouteCurtainKey((k) => k + 1);
    setIsCartOpen(false);
    setIsOrderLookupOpen(false);
  }, []);

  const navigateToHome = useCallback(() => {
    window.location.hash = '';
    setCurrentRoute({ view: 'home' });
    setRouteCurtainKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateToAdmin = useCallback(() => {
    window.location.hash = '#/admin';
    setCurrentRoute({ view: 'admin' });
    setRouteCurtainKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const handleAddToCart = (dish: Dish, selectedOption?: DishOption) => {
    const chosenOption =
      selectedOption ?? (dish.options && dish.options.length > 0 ? dish.options[0] : undefined);
    const key = getCartItemKey(dish.id, chosenOption?.label);

    setCart((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { key, dish, selectedOption: chosenOption, quantity: 1 }];
    });

    const label = chosenOption ? `${dish.name} · ${chosenOption.label}` : dish.name;
    showToast(`Added ${label} to your order`);
  };

  const handleUpdateQuantity = (itemKey: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((item) => item.key !== itemKey));
    } else {
      setCart((prev) =>
        prev.map((item) => (item.key === itemKey ? { ...item, quantity: qty } : item))
      );
    }
  };

  const handleRemoveFromCart = (itemKey: string) => {
    setCart((prev) => prev.filter((item) => item.key !== itemKey));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  const handleReorder = (order: OrderRecord) => {
    setCart(
      order.items.map((item) => ({
        key: item.key || getCartItemKey(item.dish.id, item.selectedOption?.label),
        dish: item.dish,
        selectedOption: item.selectedOption,
        quantity: item.quantity,
      }))
    );
    navigateToHome();
    window.setTimeout(() => {
      setIsCartOpen(true);
      showToast(`Items from Order ${order.id} added to cart`);
    }, 180);
  };

  const handleOpenAR = (dish: Dish, selectedOption?: DishOption) => {
    setArDish(dish);
    setArOption(selectedOption ?? dish.options?.[0]);
  };

  const handleSelectCategoryFromExplore = (cat: Category | 'All') => {
    setSelectedCategory(cat);
    document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleExploreAllAR = () => {
    const liveDishes = getDishes();
    const featured = liveDishes.find((d) => d.featured) || liveDishes[0];
    if (featured) {
      handleOpenAR(featured);
    }
  };

  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  const mobileBarTotals = useMemo(
    () =>
      calcTotals({
        items: cart,
        gstPercent: cafeSettings.gstPercent,
        orderType: 'pickup',
        distanceKm: 0,
        settings: cafeSettings,
      }),
    [cart, cafeSettings]
  );

  const showMobileOrderBar =
    totalCartItems > 0 && !isCartOpen && currentRoute.view === 'home' && !arDish;

  return (
    <div className="min-h-screen bg-canvas text-ink relative">
      {/* Espresso (--dark) 360ms route curtain transition */}
      <AnimatePresence>
        {routeCurtainKey > 0 && motionMode !== 'reduced' && (
          <motion.div
            key={routeCurtainKey}
            aria-hidden="true"
            initial={{ scaleY: 0, originY: 1 }}
            animate={{ scaleY: [0, 1, 0], originY: [1, 1, 0] }}
            transition={{ duration: 0.36, ease: MOTION_EASINGS.expoOut }}
            className="fixed inset-0 z-[92] bg-dark pointer-events-none"
          />
        )}
      </AnimatePresence>

      {currentRoute.view === 'admin' ? (
        <AdminPortalPage onExitAdmin={navigateToHome} />
      ) : currentRoute.view === 'selftest' ? (
        <SelfTestPage onBackToAdmin={navigateToAdmin} onBackToHome={navigateToHome} />
      ) : (
        <LayoutGroup>
          <SessionPreloader brandName={cafeSettings.cafeName} />
          <FlyToCartLayer />

          {/* Cafe Temporarily Closed Notice */}
          {!cafeSettings.isOpen && (
            <div className="fixed top-[68px] inset-x-0 z-[45] bg-honey text-ink text-center py-2 px-4 text-xs font-semibold flex items-center justify-center gap-2 border-b border-ink/15">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                <strong>Cafe Notice:</strong> {cafeSettings.cafeName} is currently paused for live
                orders. Feel free to explore our 3D &amp; AR menu.
              </span>
            </div>
          )}

          {/* Navigation */}
          <Navbar
            cartCount={totalCartItems}
            onOpenCart={() => setIsCartOpen(true)}
            onOpenSearch={() => setIsSearchOpen(true)}
            onOpenOrderLookup={() => setIsOrderLookupOpen(true)}
            onNavigateHome={navigateToHome}
            isTrackingView={currentRoute.view === 'track'}
          />

          {/* Main Route Views — Alternating --canvas and --sand sections, zero wave dividers */}
          {currentRoute.view === 'track' && currentRoute.orderId ? (
            <OrderTrackingPage
              orderId={currentRoute.orderId}
              onBackToHome={navigateToHome}
              onReorder={handleReorder}
              onOpenOrderLookup={() => setIsOrderLookupOpen(true)}
            />
          ) : (
            <main>
              <Hero
                onOpenAR={handleOpenAR}
                onAddToCart={handleAddToCart}
                onExploreMenu={() => {
                  document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });
                }}
              />

              <MarqueeTicker />

              {/* Alternating --canvas / --sand rhythm with exact 48px mobile / 72px desktop vertical padding */}
              <WhyChooseUs />
              <ExploreCategories
                onSelectCategory={handleSelectCategoryFromExplore}
                onExploreAllAR={handleExploreAllAR}
              />
              <MenuSection
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                cart={cart}
                onOpenAR={handleOpenAR}
                onAddToCart={handleAddToCart}
                onUpdateQuantity={handleUpdateQuantity}
              />
              <PromoBanners onAddToCart={handleAddToCart} onShowToast={showToast} />
              <OurStory />
              <Testimonials />
              <ReservationSection onShowToast={showToast} />
            </main>
          )}

          {/* Footer */}
          <Footer onShowToast={showToast} />

          {/* Mobile Sticky Bottom "View order · ₹X" Bar */}
          <AnimatePresence>
            {showMobileOrderBar && (
              <motion.div
                initial={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, y: 20 }}
                className="lg:hidden fixed bottom-3 inset-x-3 z-40"
              >
                <button
                  type="button"
                  onClick={() => setIsCartOpen(true)}
                  className="w-full min-h-[54px] px-5 py-3 rounded-full bg-dark text-on-dark shadow-xl flex items-center justify-between gap-3 cursor-pointer active:scale-[0.98] transition-transform"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-full bg-dark-2 flex items-center justify-center">
                      <ShoppingBag className="w-4 h-4 text-on-dark" />
                    </span>
                    <div className="text-left leading-tight">
                      <span className="block text-[12px] font-semibold text-on-dark-muted">
                        {formatItemCount(totalCartItems)}
                      </span>
                      <span className="block font-semibold text-[15px]">
                        View order · ₹<RollingNumber value={mobileBarTotals.subtotal} />
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold px-4 py-1.5 rounded-full bg-primary text-on-primary">
                    <span>Checkout</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* AR 3D Model Modal */}
          <ARModal
            dish={arDish}
            initialOption={arOption}
            onClose={() => {
              setArDish(null);
              setArOption(undefined);
            }}
            onAddToCart={handleAddToCart}
            onSelectDish={(nextDish) => {
              setArDish(nextDish);
              setArOption(nextDish.options?.[0]);
            }}
          />

          {/* Cart & Checkout Drawer */}
          <CartDrawer
            isOpen={isCartOpen}
            onClose={() => setIsCartOpen(false)}
            items={cart}
            onUpdateQuantity={handleUpdateQuantity}
            onRemove={handleRemoveFromCart}
            onAddToCart={handleAddToCart}
            onClearCart={handleClearCart}
            onShowToast={showToast}
            onOrderPlaced={navigateToTrackOrder}
          />

          {/* Dish Search Modal */}
          <DishSearchModal
            isOpen={isSearchOpen}
            onClose={() => setIsSearchOpen(false)}
            onOpenAR={handleOpenAR}
            onAddToCart={handleAddToCart}
          />

          {/* Order Lookup Modal */}
          <OrderLookupModal
            isOpen={isOrderLookupOpen}
            onClose={() => setIsOrderLookupOpen(false)}
            onTrackOrder={navigateToTrackOrder}
          />

          {/* Floating Toast Notification */}
          <AnimatePresence>
            {toastMessage && (
              <motion.div
                initial={{ opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.96 }}
                className={`fixed right-4 sm:right-6 z-[70] max-w-sm ${
                  showMobileOrderBar ? 'bottom-20 lg:bottom-6' : 'bottom-6'
                }`}
                role="status"
                aria-live="polite"
              >
                <div className="flex items-center gap-3 px-4 py-3 rounded-[16px] bg-surface border border-line shadow-lg text-sm text-ink">
                  <div className="w-8 h-8 rounded-full bg-sand flex items-center justify-center shrink-0">
                    {toastMessage.toLowerCase().includes('added') ? (
                      <CheckCircle2 className="w-4 h-4 text-olive" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-primary" />
                    )}
                  </div>
                  <p className="font-medium leading-snug">{toastMessage}</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </LayoutGroup>
      )}
    </div>
  );
}

export default App;
