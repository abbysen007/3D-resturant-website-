import React, { useState, useEffect, useRef } from 'react';
import {
  MapPin,
  Phone,
  Mail,
  Send,
  Instagram,
  Facebook,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { CAFE_CONFIG } from '../config/cafeConfig';
import {
  addSubscriber,
  getSettings,
  subscribeToDataChanges,
} from '../services/dataService';
import { buildGoogleMapsPinUrl } from '../services/orderService';
import { toggleMotionPreference } from '../services/themeMotionService';
import {
  ensureLeafletLoaded,
  addWhiteBlueTileLayer,
  createCafeMarkerIcon,
} from '../utils/mapTheme';
import { CafeSettings } from '../types/cafe';
import { BrandLockup } from './Ornaments';
import { useMotionMode } from './MotionPrimitives';

interface FooterProps {
  onShowToast: (msg: string) => void;
}

const XLogoIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

function parseTimeToMinutes(timeStr: string): number | null {
  const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return null;
  let hr = Number(m[1]);
  const min = Number(m[2]);
  const period = m[3].toUpperCase();
  if (period === 'PM' && hr !== 12) hr += 12;
  if (period === 'AM' && hr === 12) hr = 0;
  return hr * 60 + min;
}

function computeIsOpenNow(settings: CafeSettings): boolean {
  if (!settings.isOpen) return false;
  const now = new Date();
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayName = dayNames[now.getDay()];
  const row = settings.hoursSchedule.find((h) => h.day === todayName);
  if (!row || row.isClosed) return false;
  const openMin = parseTimeToMinutes(row.open);
  const closeMin = parseTimeToMinutes(row.close);
  if (openMin === null || closeMin === null) return settings.isOpen;
  const curMin = now.getHours() * 60 + now.getMinutes();
  return curMin >= openMin && curMin <= closeMin;
}

/** Lazy-loaded White & Blue Leaflet Mini Map inside Footer Visit Column */
const FooterCafeMiniMap: React.FC<{ lat: number; lng: number; cafeName: string }> = ({
  lat,
  lng,
  cafeName,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShouldLoad(true);
          obs.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!shouldLoad || !hostRef.current) return;
    let cancelled = false;

    ensureLeafletLoaded()
      .then((L: any) => {
        if (cancelled || !hostRef.current) return;
        if (mapRef.current) {
          mapRef.current.remove();
          mapRef.current = null;
        }
        const map = L.map(hostRef.current, {
          center: [lat, lng],
          zoom: 15,
          zoomControl: false,
          scrollWheelZoom: false,
          dragging: true,
          attributionControl: false,
        });
        addWhiteBlueTileLayer(L, map);
        L.marker([lat, lng], {
          icon: createCafeMarkerIcon(L, cafeName.split(' ')[0] || 'Triveni'),
        }).addTo(map);
        mapRef.current = map;
        window.setTimeout(() => {
          if (!cancelled && mapRef.current) {
            mapRef.current.invalidateSize();
          }
        }, 200);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [shouldLoad, lat, lng, cafeName]);

  return (
    <div
      data-footer-map="true"
      className="tch-map-card h-[144px] w-full mt-3"
    >
      <div ref={hostRef} className="w-full h-full" />
      <div className="tch-map-tint" aria-hidden="true" />
    </div>
  );
};

export const Footer: React.FC<FooterProps> = ({ onShowToast }) => {
  const [email, setEmail] = useState('');
  const [settings, setSettings] = useState<CafeSettings>(() => getSettings());
  const motionMode = useMotionMode();
  const tapTimestampsRef = useRef<number[]>([]);

  useEffect(() => {
    return subscribeToDataChanges(() => {
      setSettings(getSettings());
    });
  }, []);

  /** Hidden staff entrance: 5 taps on the © symbol within 3 seconds */
  const handleHiddenCopyrightTap = () => {
    const now = Date.now();
    const recent = tapTimestampsRef.current.filter((t) => now - t <= 3000);
    recent.push(now);
    tapTimestampsRef.current = recent;
    if (recent.length >= 5) {
      tapTimestampsRef.current = [];
      window.location.hash = '#/admin-login';
    }
  };

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    const res = addSubscriber(email);
    onShowToast(res.message);
    if (res.success) setEmail('');
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const monFri = settings.hoursSchedule[0];
  const weekend = settings.hoursSchedule[5];
  const directionsUrl = buildGoogleMapsPinUrl(settings.cafeLat, settings.cafeLng);
  const openNow = computeIsOpenNow(settings);

  return (
    <footer
      id="footer"
      className="relative bg-dark text-on-dark pt-12 md:pt-[72px] pb-24 lg:pb-10 px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-7xl mx-auto">
        {/* Top CTA Band */}
        <div className="pb-10 mb-10 border-b border-on-dark/15 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <span className="tch-eyebrow text-hero-accent">Visit or Order Online</span>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold leading-[1.08] text-on-dark">
              Hungry? Order from your{' '}
              <span className="italic font-medium text-hero-accent">table</span> or your home.
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => scrollToSection('menu')}
              className="tch-btn-primary"
            >
              Order now
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('reserve')}
              className="tch-btn-secondary-dark"
            >
              Reserve a table
            </button>
          </div>
        </div>

        {/* 4 Columns on Desktop / Full Visible Single Column on Mobile (NO accordions) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10 pb-10 border-b border-on-dark/15">
          {/* Column 1: Wordmark + Tagline + Social Icons */}
          <div className="lg:col-span-3 space-y-4">
            <BrandLockup onDark />
            <p className="font-serif italic text-lg text-hero-accent">
              &ldquo;{settings.tagline || CAFE_CONFIG.tagline}&rdquo;
            </p>
            <p className="text-[14px] sm:text-[15px] text-on-dark-muted leading-relaxed">
              Freshly prepared Indian staples, shakes, fruit sundaes, and non-alcoholic
              cocktails in Tribeni — every dish previewable in 3D &amp; AR.
            </p>
            <div className="flex items-center gap-2.5 pt-1">
              <a
                href={CAFE_CONFIG.social.instagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="w-10 h-10 rounded-full bg-dark-2 border border-on-dark/20 text-on-dark hover:bg-primary hover:border-primary flex items-center justify-center transition-colors"
              >
                <Instagram className="w-4 h-4" />
              </a>
              <a
                href={CAFE_CONFIG.social.facebook}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="w-10 h-10 rounded-full bg-dark-2 border border-on-dark/20 text-on-dark hover:bg-primary hover:border-primary flex items-center justify-center transition-colors"
              >
                <Facebook className="w-4 h-4" />
              </a>
              <a
                href={CAFE_CONFIG.social.x}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X"
                className="w-10 h-10 rounded-full bg-dark-2 border border-on-dark/20 text-on-dark hover:bg-primary hover:border-primary flex items-center justify-center transition-colors"
              >
                <XLogoIcon className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Column 2: Explore Links */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="font-serif text-xl font-semibold text-on-dark">Explore</h3>
            <ul className="space-y-2.5 text-[15px] text-on-dark-muted">
              {[
                { label: 'Home', href: '#hero' },
                { label: 'Menu', href: '#menu' },
                { label: 'Our Story', href: '#story' },
                { label: 'Guest Notes', href: '#testimonials' },
                { label: 'Reserve a Table', href: '#reserve' },
              ].map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    className="inline-block py-0.5 hover:text-hero-accent transition-colors"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Visit + Directions + Lazy White & Blue Leaflet Map Card */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="font-serif text-xl font-semibold text-on-dark">Visit</h3>
            <div className="flex items-start gap-2.5 text-[14px] sm:text-[15px] text-on-dark-muted">
              <MapPin className="w-4 h-4 text-hero-accent shrink-0 mt-1" />
              <div className="space-y-1.5">
                <p className="text-on-dark leading-relaxed">{settings.address}</p>
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-hero-accent hover:text-on-dark underline underline-offset-4 transition-colors"
                >
                  <span>Get directions</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
            <FooterCafeMiniMap
              lat={settings.cafeLat}
              lng={settings.cafeLng}
              cafeName={settings.cafeName}
            />
          </div>

          {/* Column 4: Hours (2-row table + Open/Closed pill) + Contact + Newsletter */}
          <div className="lg:col-span-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-serif text-xl font-semibold text-on-dark">Hours &amp; Contact</h3>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold ${
                  openNow
                    ? 'bg-olive text-on-dark'
                    : 'bg-danger text-on-primary'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    openNow ? 'bg-honey' : 'bg-on-primary'
                  }`}
                />
                <span>{openNow ? 'Open now' : 'Closed'}</span>
              </span>
            </div>

            {/* Clean 2-Row Hours Table */}
            <div className="rounded-[14px] bg-dark-2 border border-on-dark/12 divide-y divide-on-dark/10 text-[14px]">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-on-dark-muted">Mon – Fri</span>
                <span className="font-semibold tabular-nums text-on-dark">
                  {monFri ? `${monFri.open} – ${monFri.close}` : CAFE_CONFIG.hours.weekday}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-on-dark-muted">Sat – Sun</span>
                <span className="font-semibold tabular-nums text-on-dark">
                  {weekend ? `${weekend.open} – ${weekend.close}` : CAFE_CONFIG.hours.weekend}
                </span>
              </div>
            </div>

            {/* Tappable Phone & Email */}
            <div className="space-y-2 text-[14px] sm:text-[15px]">
              <a
                href={`tel:${settings.phone.replace(/\s+/g, '')}`}
                className="flex items-center gap-2.5 text-on-dark hover:text-hero-accent transition-colors tabular-nums font-medium"
              >
                <Phone className="w-4 h-4 text-hero-accent shrink-0" />
                <span>{settings.phone}</span>
              </a>
              <a
                href={`mailto:${settings.email}`}
                className="flex items-center gap-2.5 text-on-dark hover:text-hero-accent transition-colors break-all"
              >
                <Mail className="w-4 h-4 text-hero-accent shrink-0" />
                <span>{settings.email}</span>
              </a>
            </div>

            {/* Compact Newsletter Form */}
            <form onSubmit={handleSubscribe} className="pt-1 flex items-center gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email for seasonal offers"
                aria-label="Email address for newsletter"
                className="flex-1 min-h-[48px] px-4 rounded-[14px] bg-dark-2 border border-on-dark/20 text-[15px] text-on-dark placeholder:text-on-dark-muted focus:outline-none focus:border-primary"
              />
              <button
                type="submit"
                aria-label="Subscribe to newsletter"
                className="tch-btn-primary !min-h-[48px] !px-4 shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>Join</span>
              </button>
            </form>
          </div>
        </div>

        {/* Bottom Copyright Row — NO Admin link, NO dark-mode toggle */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-[14px] text-on-dark-muted">
          <p className="select-none text-center sm:text-left">
            <span
              onClick={handleHiddenCopyrightTap}
              className="cursor-default px-0.5"
              aria-label="Copyright"
            >
              ©
            </span>{' '}
            {new Date().getFullYear()} {settings.cafeName}. All rights reserved.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <a href="#menu" className="hover:text-on-dark transition-colors">
              Menu
            </a>
            <a href="#reserve" className="hover:text-on-dark transition-colors">
              Reservations
            </a>
            <button
              type="button"
              data-motion-toggle="true"
              onClick={() => {
                const next = toggleMotionPreference();
                onShowToast(
                  next === 'lite' ? 'Animations set to Lite mode' : 'Animations set to Full mode'
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-dark-2 border border-on-dark/20 hover:border-on-dark/45 text-[13px] font-medium text-on-dark transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-hero-accent" />
              <span>Animations: {motionMode === 'full' ? 'Full' : 'Lite'}</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
