import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShoppingBag, Search, Menu, X, Package } from 'lucide-react';
import { BrandLockup } from './Ornaments';
import { CafeSettings, formatItemCount } from '../types/cafe';
import { getSettings, subscribeToDataChanges } from '../services/dataService';
import { MOTION_SPRINGS, MOTION_DURATIONS, MOTION_EASINGS } from '../config/motionTokens';
import { useMotionMode } from './MotionPrimitives';

interface NavbarProps {
  cartCount: number;
  onOpenCart: () => void;
  onOpenSearch: () => void;
  onOpenOrderLookup: () => void;
  onNavigateHome?: () => void;
  isTrackingView?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  cartCount,
  onOpenCart,
  onOpenSearch,
  onOpenOrderLookup,
  onNavigateHome,
  isTrackingView = false,
}) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settings, setSettings] = useState<CafeSettings>(() => getSettings());
  const motionMode = useMotionMode();

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    const unsub = subscribeToDataChanges(() => setSettings(getSettings()));
    return () => {
      window.removeEventListener('scroll', handleScroll);
      unsub();
    };
  }, []);

  // Lock body scroll only while mobile overlay menu is open
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileMenuOpen]);

  const navLinks = [
    { label: 'Home', href: '#hero' },
    { label: 'Menu', href: '#menu' },
    { label: 'Our Story', href: '#story' },
    { label: 'Reserve', href: '#reserve' },
    { label: 'Contact', href: '#footer' },
  ];

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);

    if (isTrackingView && onNavigateHome) {
      onNavigateHome();
      window.setTimeout(() => {
        document.querySelector(href)?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
      return;
    }

    document.querySelector(href)?.scrollIntoView({ behavior: 'smooth' });
  };

  // Transparent over dark hero with cream text; solid --canvas with 1px --line after 24px scroll
  const overHero = !scrolled && !isTrackingView && !mobileMenuOpen;

  return (
    <>
      <header
        data-nav-state={overHero ? 'hero' : 'scrolled'}
        className={`fixed top-0 inset-x-0 z-50 h-[68px] flex items-center transition-colors duration-250 ${
          overHero
            ? 'bg-transparent text-on-dark'
            : 'bg-canvas border-b border-line text-ink'
        }`}
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left: Plain Wordmark (No Circle Logo) */}
          <a
            href="#hero"
            onClick={(e) => handleLinkClick(e, '#hero')}
            className="flex items-center focus-visible:outline-primary"
            aria-label={`${settings.cafeName} Home`}
          >
            <BrandLockup compact onDark={overHero} />
          </a>

          {/* Centre: Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-8" aria-label="Primary Navigation">
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                onClick={(e) => handleLinkClick(e, link.href)}
                className={`text-[15px] font-medium transition-colors py-1.5 ${
                  overHero
                    ? 'text-on-dark/90 hover:text-hero-accent'
                    : 'text-ink hover:text-primary'
                }`}
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Right: Search, Track Order (desktop text link), Espresso Cart Button, Mobile Hamburger */}
          <div className="flex items-center gap-2 sm:gap-4">
            <button
              type="button"
              onClick={onOpenSearch}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                overHero
                  ? 'text-on-dark hover:bg-on-dark/10'
                  : 'text-ink hover:bg-sand'
              }`}
              aria-label="Search menu"
              title="Search menu"
            >
              <Search className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onOpenOrderLookup}
              className={`hidden md:inline-flex items-center gap-1.5 text-[15px] font-medium transition-colors cursor-pointer ${
                overHero
                  ? 'text-on-dark/90 hover:text-hero-accent'
                  : 'text-ink hover:text-primary'
              }`}
            >
              <span>Track order</span>
            </button>

            {/* Cart Button: Espresso (--dark) fill, cream icon, small --honey count badge */}
            <motion.button
              type="button"
              data-cart-target="true"
              key={cartCount}
              initial={motionMode === 'reduced' ? false : { scale: 0.94 }}
              animate={{ scale: 1 }}
              transition={MOTION_SPRINGS.bouncy}
              onClick={onOpenCart}
              className={`inline-flex items-center gap-2 h-11 px-4 rounded-full font-semibold text-sm transition-colors cursor-pointer ${
                overHero
                  ? 'bg-dark-2 text-on-dark border border-on-dark/20 hover:border-on-dark/50'
                  : 'bg-dark text-on-dark hover:bg-dark-2'
              }`}
              aria-label={`Open order bag (${formatItemCount(cartCount)})`}
            >
              <ShoppingBag className="w-4 h-4 text-on-dark" />
              <span className="hidden sm:inline">Order</span>
              <span className="font-num font-bold min-w-[22px] h-[22px] px-1.5 rounded-full bg-honey text-ink text-xs inline-flex items-center justify-center leading-none">
                {cartCount}
              </span>
            </motion.button>

            {/* Mobile Hamburger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className={`lg:hidden w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                overHero
                  ? 'text-on-dark hover:bg-on-dark/10'
                  : 'text-ink hover:bg-sand'
              }`}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </header>

      {/* Full-Screen Espresso Mobile Overlay with Big Fraunces Links */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: MOTION_DURATIONS.fast, ease: MOTION_EASINGS.expoOut }}
            className="lg:hidden fixed inset-0 z-[60] bg-dark text-on-dark flex flex-col justify-between p-6 pt-5"
          >
            <div className="flex items-center justify-between h-[52px]">
              <BrandLockup compact onDark />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="w-11 h-11 rounded-full border border-on-dark/25 text-on-dark flex items-center justify-center cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex flex-col gap-3 my-auto" aria-label="Mobile Navigation">
              {navLinks.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={(e) => handleLinkClick(e, link.href)}
                  className="font-serif text-4xl font-semibold text-on-dark hover:text-hero-accent py-1.5 transition-colors"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div className="pt-6 border-t border-on-dark/15 space-y-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenOrderLookup();
                }}
                className="tch-btn-secondary-dark w-full"
              >
                <Package className="w-4 h-4" />
                <span>Track your order</span>
              </button>
              <p className="text-sm text-on-dark-muted text-center">
                {settings.address}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
