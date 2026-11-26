import React, { useState, useEffect, useRef } from 'react';
import {
  Store,
  Clock,
  Shield,
  Database,
  Download,
  Upload,
  RefreshCw,
  Power,
  Check,
  AlertTriangle,
  Bike,
  MapPin,
  Search,
  Plus,
  Trash2,
  CreditCard,
  Sliders,
  Activity,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { CafeSettings, CafeOpeningHour, DeliveryFeeTier } from '../../types/cafe';
import {
  changePassword,
  changeAdminId,
  evaluatePasswordStrength,
} from '../../services/authService';
import {
  ensureLeafletLoaded,
  addWhiteBlueTileLayer,
  createCafeMarkerIcon,
  createDeliveryRadiusCircle,
} from '../../utils/mapTheme';
import {
  setMotionPreference,
  getMotionPreference,
  getMotionDiagnostics,
} from '../../services/themeMotionService';
import { useMotionMode } from '../../components/MotionPrimitives';

interface SettingsTabProps {
  settings: CafeSettings;
  onSaveSettings: (settings: CafeSettings) => void;
  onExportJSON: () => void;
  onImportJSON: (jsonStr: string) => boolean;
  onResetDemo: () => void;
  adminId: string;
}

const DemoHintBadge: React.FC = () => (
  <span className="ml-2 px-1.5 py-0.5 rounded bg-accent/25 border border-accent/60 text-ink text-[10px] font-mono uppercase tracking-wider font-bold">
    Demo value
  </span>
);

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  onSaveSettings,
  onExportJSON,
  onImportJSON,
  onResetDemo,
  adminId,
}) => {
  const effectiveMotion = useMotionMode();
  const [motionPref, setMotionPrefState] = useState<'full' | 'lite'>(() => getMotionPreference());
  const motionDiag = getMotionDiagnostics();

  const [formData, setFormData] = useState<CafeSettings>({
    ...settings,
    deliveryFeeTiers: (settings.deliveryFeeTiers || []).map((t) => ({ ...t })),
    seatingOptions: [...(settings.seatingOptions || ['Indoor', 'Family table'])],
    tableNumbers: [...(settings.tableNumbers || ['Table 01', 'Table 02', 'Table 03', 'Table 04'])],
  });
  const [seatingText, setSeatingText] = useState(() =>
    (settings.seatingOptions || ['Indoor', 'Family table']).join(', ')
  );
  const [tablesText, setTablesText] = useState(() =>
    (settings.tableNumbers || ['Table 01', 'Table 02', 'Table 03', 'Table 04']).join(', ')
  );
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [pinSavedMsg, setPinSavedMsg] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Cafe pin verification map state (White & Blue theme)
  const [pinSearch, setPinSearch] = useState('');
  const [pinSearching, setPinSearching] = useState(false);
  const [pinSearchErr, setPinSearchErr] = useState<string | null>(null);
  const cafeMapRef = useRef<HTMLDivElement>(null);
  const cafeMapInstanceRef = useRef<L.Map | null>(null);
  const cafePinMarkerRef = useRef<L.Marker | null>(null);
  const cafeRadiusCircleRef = useRef<any>(null);

  // Security states
  const [currentPassForId, setCurrentPassForId] = useState('');
  const [newAdminId, setNewAdminId] = useState('');
  const [idChangeMsg, setIdChangeMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [currentPassForPass, setCurrentPassForPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passChangeMsg, setPassChangeMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const strength = evaluatePasswordStrength(newPass);

  // Initialize White & Blue "Verify cafe location" Leaflet map
  useEffect(() => {
    let cancelled = false;
    let resizeTimer = 0;

    ensureLeafletLoaded()
      .then((L: any) => {
        if (cancelled || !cafeMapRef.current || cafeMapInstanceRef.current) return;

        const initLat = formData.cafeLat ?? formData.coordinates.lat;
        const initLng = formData.cafeLng ?? formData.coordinates.lng;

        const map = L.map(cafeMapRef.current, {
          center: [initLat, initLng],
          zoom: 14,
          zoomControl: true,
        });
        cafeMapInstanceRef.current = map;

        addWhiteBlueTileLayer(L, map);

        const circle = createDeliveryRadiusCircle(
          L,
          map,
          initLat,
          initLng,
          formData.deliveryRadiusKm || 15
        );
        cafeRadiusCircleRef.current = circle;

        const marker = L.marker([initLat, initLng], {
          draggable: true,
          icon: createCafeMarkerIcon(L, formData.cafeName),
        }).addTo(map);
        cafePinMarkerRef.current = marker;

        const updatePin = (lat: number, lng: number) => {
          const roundedLat = Number(lat.toFixed(6));
          const roundedLng = Number(lng.toFixed(6));
          setFormData((prev) => ({
            ...prev,
            cafeLat: roundedLat,
            cafeLng: roundedLng,
            coordinates: { lat: roundedLat, lng: roundedLng },
          }));
          circle.setLatLng([roundedLat, roundedLng]);
        };

        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          updatePin(pos.lat, pos.lng);
        });

        map.on('click', (e: any) => {
          marker.setLatLng([e.latlng.lat, e.latlng.lng]);
          updatePin(e.latlng.lat, e.latlng.lng);
        });

        resizeTimer = window.setTimeout(() => {
          if (!cancelled) map.invalidateSize();
        }, 250);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (resizeTimer) window.clearTimeout(resizeTimer);
      if (cafeMapInstanceRef.current) {
        cafeMapInstanceRef.current.remove();
        cafeMapInstanceRef.current = null;
      }
      cafePinMarkerRef.current = null;
      cafeRadiusCircleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync map marker & radius circle when coordinates or radius change
  useEffect(() => {
    if (cafePinMarkerRef.current && cafeMapInstanceRef.current) {
      const lat = formData.cafeLat ?? formData.coordinates.lat;
      const lng = formData.cafeLng ?? formData.coordinates.lng;
      cafePinMarkerRef.current.setLatLng([lat, lng]);
      if (cafeRadiusCircleRef.current) {
        cafeRadiusCircleRef.current.setLatLng([lat, lng]);
        cafeRadiusCircleRef.current.setRadius((formData.deliveryRadiusKm || 15) * 1000);
      }
    }
  }, [formData.cafeLat, formData.cafeLng, formData.deliveryRadiusKm, formData.coordinates]);

  const handlePinSearch = async () => {
    if (!pinSearch.trim()) return;
    setPinSearching(true);
    setPinSearchErr(null);
    try {
      const q = encodeURIComponent(pinSearch.trim());
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${q}`
      );
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const lat = Number(Number(data[0].lat).toFixed(6));
        const lng = Number(Number(data[0].lon).toFixed(6));
        setFormData((prev) => ({
          ...prev,
          cafeLat: lat,
          cafeLng: lng,
          coordinates: { lat, lng },
        }));
        cafeMapInstanceRef.current?.setView([lat, lng], 16, { animate: true });
      } else {
        setPinSearchErr('No matching place found. Try a nearby landmark or drag the pin directly.');
      }
    } catch {
      setPinSearchErr('Location lookup failed. Drag the blue cafe pin directly on the map.');
    } finally {
      setPinSearching(false);
    }
  };

  const handleToggleBrandSpelling = () => {
    const isTribeni = formData.cafeName.toLowerCase().includes('tribeni');
    setFormData((prev) => ({
      ...prev,
      cafeName: isTribeni ? 'Triveni Coffee Houzz' : 'Tribeni Coffee Houzz',
      logoMain: isTribeni ? 'TRIVENI' : 'TRIBENI',
    }));
  };

  const handleScheduleChange = (
    idx: number,
    field: keyof CafeOpeningHour,
    value: string | boolean
  ) => {
    setFormData((prev) => ({
      ...prev,
      hoursSchedule: prev.hoursSchedule.map((h, i) => (i === idx ? { ...h, [field]: value } : h)),
    }));
  };

  const handleTierChange = (idx: number, field: keyof DeliveryFeeTier, value: number) => {
    setFormData((prev) => ({
      ...prev,
      deliveryFeeTiers: prev.deliveryFeeTiers.map((t, i) =>
        i === idx ? { ...t, [field]: value } : t
      ),
    }));
  };

  const handleAddTier = () => {
    const lastKm = formData.deliveryFeeTiers[formData.deliveryFeeTiers.length - 1]?.uptoKm || 5;
    setFormData((prev) => ({
      ...prev,
      deliveryFeeTiers: [...prev.deliveryFeeTiers, { uptoKm: lastKm + 5, fee: 50 }],
    }));
  };

  const handleRemoveTier = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      deliveryFeeTiers: prev.deliveryFeeTiers.filter((_, i) => i !== idx),
    }));
  };

  const buildNormalizedSettings = (markPinVerified = false): CafeSettings => {
    const seatingOptions = seatingText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const tableNumbers = tablesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    return {
      ...formData,
      cafePinVerified: markPinVerified ? true : formData.cafePinVerified,
      coordinates: { lat: Number(formData.cafeLat), lng: Number(formData.cafeLng) },
      minOrderDelivery: Number(formData.minOrderDelivery) || 0,
      deliveryFeeTiers: [...formData.deliveryFeeTiers].sort((a, b) => a.uptoKm - b.uptoKm),
      seatingOptions: seatingOptions.length > 0 ? seatingOptions : ['Indoor', 'Family table'],
      tableNumbers:
        tableNumbers.length > 0 ? tableNumbers : ['Table 01', 'Table 02', 'Table 03', 'Table 04'],
    };
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = buildNormalizedSettings(false);
    setFormData(normalized);
    onSaveSettings(normalized);
    setSaveSuccess(true);
    window.setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleQuickSavePin = () => {
    const normalized = buildNormalizedSettings(true);
    setFormData(normalized);
    onSaveSettings(normalized);
    setPinSavedMsg(true);
    window.setTimeout(() => setPinSavedMsg(false), 2600);
  };

  const handleChangeAdminIdSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await changeAdminId(currentPassForId, newAdminId);
    if (res.success) {
      setIdChangeMsg({ type: 'success', text: 'Admin ID updated successfully.' });
      setCurrentPassForId('');
      setNewAdminId('');
    } else {
      setIdChangeMsg({ type: 'error', text: res.error || 'Could not update Admin ID.' });
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass !== confirmPass) {
      setPassChangeMsg({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }
    const res = await changePassword(currentPassForPass, newPass);
    if (res.success) {
      setPassChangeMsg({ type: 'success', text: 'Admin password updated successfully.' });
      setCurrentPassForPass('');
      setNewPass('');
      setConfirmPass('');
    } else {
      setPassChangeMsg({ type: 'error', text: res.error || 'Could not update password.' });
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportJSON(String(reader.result || ''));
      setBackupNotice(
        ok
          ? { type: 'success', text: 'Backup imported and live store refreshed.' }
          : { type: 'error', text: 'Invalid JSON backup file.' }
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const inputClass =
    'w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink focus:outline-none focus:border-primary';

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-serif text-2xl font-bold text-ink">Cafe Settings &amp; Controls</h3>
          <p className="text-xs text-muted mt-0.5">
            Changes sync live across the public storefront, checkout, receipts, and tracking.
          </p>
        </div>

        <a
          href="#/selftest"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface border border-line text-primary hover:border-primary text-xs font-mono font-bold uppercase tracking-wider"
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Open Self-Test Suite</span>
        </a>
      </div>

      {saveSuccess && (
        <div className="p-3.5 rounded-2xl bg-mint/12 border border-mint/40 text-mint text-xs font-mono font-bold flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>All cafe settings saved and synced across the site!</span>
        </div>
      )}

      {/* Motion Preferences */}
      <div className="tch-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-line">
          <div className="flex items-center gap-2 text-primary">
            <Sparkles className="w-4 h-4" />
            <span className="font-serif text-base font-bold text-ink">
              Theme &amp; Motion Preferences
            </span>
          </div>
          <span className="text-[11px] font-mono text-muted">
            Palette: Terracotta Courtyard
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-surface-2 border border-line space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase text-ink">Animations</span>
            <span className="text-[11px] font-mono text-mint font-semibold">
              Active: {effectiveMotion.toUpperCase()}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 max-w-md">
            <button
              type="button"
              onClick={() => {
                setMotionPreference('full');
                setMotionPrefState('full');
              }}
              className={`py-2 px-3 rounded-xl text-xs font-mono font-bold border transition-all cursor-pointer ${
                motionPref === 'full' && effectiveMotion === 'full'
                  ? 'bg-primary text-on-primary border-primary shadow-sm'
                  : 'bg-surface border-line text-muted hover:text-ink'
              }`}
            >
              Full Motion
            </button>
            <button
              type="button"
              onClick={() => {
                setMotionPreference('lite');
                setMotionPrefState('lite');
              }}
              className={`py-2 px-3 rounded-xl text-xs font-mono font-bold border transition-all cursor-pointer ${
                motionPref === 'lite' || effectiveMotion === 'lite'
                  ? 'bg-primary text-on-primary border-primary shadow-sm'
                  : 'bg-surface border-line text-muted hover:text-ink'
              }`}
            >
              Lite Mode
            </button>
          </div>
          {motionDiag.autoLiteReason && (
            <p className="text-[11px] text-muted">
              Auto-Lite active: {motionDiag.autoLiteReason}
            </p>
          )}
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. Live Operational Switches */}
        <div className="tch-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-primary pb-2 border-b border-line">
            <Sliders className="w-4 h-4" />
            <span className="font-serif text-base font-bold text-ink">
              Live Operational Controls
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setFormData({ ...formData, isOpen: !formData.isOpen })}
              className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                formData.isOpen
                  ? 'bg-mint/10 border-mint/40'
                  : 'bg-danger/10 border-danger/40'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono font-bold uppercase">
                <span className={formData.isOpen ? 'text-mint' : 'text-danger'}>
                  Cafe: {formData.isOpen ? 'OPEN' : 'PAUSED'}
                </span>
                <Power className="w-4 h-4" />
              </div>
              <p className="text-xs text-muted mt-1">
                {formData.isOpen ? 'Accepting live orders' : 'Temporarily closed'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setFormData({ ...formData, demoMode: !formData.demoMode })}
              className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                formData.demoMode
                  ? 'bg-accent/20 border-accent/60'
                  : 'bg-surface-2 border-line'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono font-bold uppercase">
                <span className="text-ink">
                  Demo Mode: {formData.demoMode ? 'ON' : 'OFF'}
                </span>
              </div>
              <p className="text-xs text-muted mt-1">
                Shows &ldquo;Sample reviews&rdquo; badge on homepage
              </p>
            </button>

            <button
              type="button"
              onClick={() => setFormData({ ...formData, pureVeg: !formData.pureVeg })}
              className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                formData.pureVeg
                  ? 'bg-mint/10 border-mint/40'
                  : 'bg-surface-2 border-line'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono font-bold uppercase">
                <span className={formData.pureVeg ? 'text-mint' : 'text-muted'}>
                  Pure Veg Badge: {formData.pureVeg ? 'ON' : 'OFF'}
                </span>
              </div>
              <p className="text-xs text-muted mt-1">
                Show Pure Veg kitchen claim on public site
              </p>
            </button>
          </div>
        </div>

        {/* 2. Brand & Contact Details */}
        <div className="tch-card p-5 space-y-4 text-xs font-mono">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-line">
            <div className="flex items-center gap-2 text-primary">
              <Store className="w-4 h-4" />
              <span className="font-serif text-base font-bold text-ink">
                Brand &amp; Contact Details
              </span>
            </div>
            <button
              type="button"
              onClick={handleToggleBrandSpelling}
              className="px-3 py-1 rounded-full bg-surface-2 border border-line text-primary hover:bg-primary hover:text-on-primary text-[11px] font-bold transition-colors cursor-pointer"
            >
              Switch spelling: Triveni ⇄ Tribeni
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-muted uppercase font-bold mb-1">Cafe Name</label>
              <input
                type="text"
                value={formData.cafeName}
                onChange={(e) => setFormData({ ...formData, cafeName: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-muted uppercase font-bold mb-1">Logo Top Word</label>
              <input
                type="text"
                value={formData.logoMain}
                onChange={(e) => setFormData({ ...formData, logoMain: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-muted uppercase font-bold mb-1">Logo Subtitle</label>
              <input
                type="text"
                value={formData.logoSub}
                onChange={(e) => setFormData({ ...formData, logoSub: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-muted uppercase font-bold mb-1">Tagline</label>
              <input
                type="text"
                value={formData.tagline}
                onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-muted uppercase font-bold mb-1">
                Phone Number <DemoHintBadge />
              </label>
              <input
                type="text"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-muted uppercase font-bold mb-1">
                WhatsApp Number <DemoHintBadge />
              </label>
              <input
                type="text"
                value={formData.whatsappNumber}
                onChange={(e) => setFormData({ ...formData, whatsappNumber: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-muted uppercase font-bold mb-1">
                Email Address <DemoHintBadge />
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-muted uppercase font-bold mb-1">
                Hero Autoplay (seconds)
              </label>
              <input
                type="number"
                min={3}
                max={20}
                value={formData.heroAutoplaySeconds}
                onChange={(e) =>
                  setFormData({ ...formData, heroAutoplaySeconds: Number(e.target.value) })
                }
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-muted uppercase font-bold mb-1">Cafe Street Address</label>
            <textarea
              rows={2}
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-muted uppercase font-bold mb-1">
                Reservation Seating Options (comma-separated)
              </label>
              <input
                type="text"
                value={seatingText}
                onChange={(e) => setSeatingText(e.target.value)}
                placeholder="Indoor, Family table"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-muted uppercase font-bold mb-1">
                Dine-in Table Numbers (comma-separated)
              </label>
              <input
                type="text"
                value={tablesText}
                onChange={(e) => setTablesText(e.target.value)}
                placeholder="Table 01, Table 02, Table 03"
                className={inputClass}
              />
            </div>
          </div>
        </div>

        {/* 3. Verify Cafe Location Map (White & Blue Theme) */}
        <div className="tch-card p-5 space-y-4 text-xs font-mono">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-line">
            <div className="flex items-center gap-2 text-sky">
              <MapPin className="w-4 h-4" />
              <span className="font-serif text-base font-bold text-ink">
                Verify Cafe Location (Delivery Centre Pin)
              </span>
            </div>
            <span className="text-sky font-bold">
              Cafe pin: {Number(formData.cafeLat).toFixed(4)}, {Number(formData.cafeLng).toFixed(4)}
              {formData.cafePinVerified ? ' · Verified ✓' : ''}
            </span>
          </div>

          <p className="text-xs font-sans text-muted">
            Drag the blue cafe pin onto your exact shop door so 15 km delivery distances are
            accurate.
          </p>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pinSearch}
                onChange={(e) => setPinSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handlePinSearch();
                  }
                }}
                placeholder="Search e.g. UCO Bank Tribeni Chinsurah..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-surface-2 border border-line text-ink"
              />
            </div>
            <button
              type="button"
              onClick={handlePinSearch}
              disabled={pinSearching}
              className="min-h-[40px] px-4 rounded-xl bg-sky text-white hover:opacity-90 font-bold uppercase cursor-pointer"
            >
              {pinSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Locate'}
            </button>
          </div>
          {pinSearchErr && <p className="text-danger font-sans">{pinSearchErr}</p>}

          <div className="tch-map-card relative w-full h-64">
            <div ref={cafeMapRef} className="w-full h-full z-0" />
            <div className="tch-map-tint" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-muted uppercase font-bold mb-1">Cafe Latitude</label>
              <input
                type="number"
                step="0.000001"
                value={formData.cafeLat}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFormData({
                    ...formData,
                    cafeLat: val,
                    coordinates: { ...formData.coordinates, lat: val },
                  });
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-muted uppercase font-bold mb-1">Cafe Longitude</label>
              <input
                type="number"
                step="0.000001"
                value={formData.cafeLng}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFormData({
                    ...formData,
                    cafeLng: val,
                    coordinates: { ...formData.coordinates, lng: val },
                  });
                }}
                className={inputClass}
              />
            </div>
            <button
              type="button"
              onClick={handleQuickSavePin}
              className="min-h-[42px] px-4 rounded-xl bg-mint/15 border border-mint/45 text-mint hover:bg-mint hover:text-white font-bold uppercase transition-colors cursor-pointer"
            >
              {pinSavedMsg ? '✓ Pin Verified & Saved' : 'Save & Verify Cafe Pin'}
            </button>
          </div>
        </div>

        {/* 4. Delivery & Pricing Rules */}
        <div className="tch-card p-5 space-y-4 text-xs font-mono">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-line">
            <div className="flex items-center gap-2 text-primary">
              <Bike className="w-4 h-4" />
              <span className="font-serif text-base font-bold text-ink">
                Delivery &amp; Tax Rules
              </span>
            </div>

            <label className="flex items-center gap-2 cursor-pointer text-ink">
              <input
                type="checkbox"
                checked={formData.deliveryEnabled}
                onChange={(e) => setFormData({ ...formData, deliveryEnabled: e.target.checked })}
                className="accent-primary w-4 h-4"
              />
              <span>Delivery Enabled</span>
            </label>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
            <div>
              <label className="block text-muted uppercase font-bold mb-1">Radius (km)</label>
              <input
                type="number"
                min={1}
                max={50}
                value={formData.deliveryRadiusKm}
                onChange={(e) =>
                  setFormData({ ...formData, deliveryRadiusKm: Number(e.target.value) })
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-muted uppercase font-bold mb-1">Min Delivery (₹)</label>
              <input
                type="number"
                min={0}
                value={formData.minOrderDelivery}
                onChange={(e) =>
                  setFormData({ ...formData, minOrderDelivery: Number(e.target.value) })
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-muted uppercase font-bold mb-1">Free Above (₹)</label>
              <input
                type="number"
                min={0}
                placeholder="Optional"
                value={formData.freeDeliveryAbove ?? ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    freeDeliveryAbove: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-muted uppercase font-bold mb-1">Prep (mins)</label>
              <input
                type="number"
                min={5}
                value={formData.estimatedPrepTimeMinutes}
                onChange={(e) =>
                  setFormData({ ...formData, estimatedPrepTimeMinutes: Number(e.target.value) })
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-muted uppercase font-bold mb-1">GST (%)</label>
              <input
                type="number"
                min={0}
                max={28}
                value={formData.gstPercent}
                onChange={(e) =>
                  setFormData({ ...formData, gstPercent: Number(e.target.value) })
                }
                className={inputClass}
              />
            </div>
          </div>

          {/* Delivery Fee Tiers Editor */}
          <div className="pt-2 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-ink uppercase font-bold">Delivery Fee Distance Tiers</span>
              <button
                type="button"
                onClick={handleAddTier}
                className="px-3 py-1 rounded-full bg-surface-2 border border-line text-primary hover:bg-primary hover:text-on-primary font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Tier</span>
              </button>
            </div>

            <div className="space-y-2">
              {formData.deliveryFeeTiers.map((tier, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="text-muted shrink-0">Up to</span>
                  <input
                    type="number"
                    min={1}
                    value={tier.uptoKm}
                    onChange={(e) => handleTierChange(idx, 'uptoKm', Number(e.target.value))}
                    className="w-20 p-2 rounded-xl bg-surface-2 border border-line text-ink"
                  />
                  <span className="text-muted shrink-0">km → ₹</span>
                  <input
                    type="number"
                    min={0}
                    value={tier.fee}
                    onChange={(e) => handleTierChange(idx, 'fee', Number(e.target.value))}
                    className="w-24 p-2 rounded-xl bg-surface-2 border border-line text-primary font-bold"
                  />
                  {formData.deliveryFeeTiers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTier(idx)}
                      className="p-2 rounded-lg border border-danger/35 text-danger cursor-pointer"
                      aria-label="Remove delivery fee tier"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 5. Payments Card (UPI ID) */}
        <div className="tch-card p-5 space-y-3 text-xs font-mono">
          <div className="flex items-center gap-2 text-primary pb-2 border-b border-line">
            <CreditCard className="w-4 h-4" />
            <span className="font-serif text-base font-bold text-ink">
              Payments (Optional Direct UPI)
            </span>
          </div>

          <div>
            <label className="block text-muted uppercase font-bold mb-1">
              Merchant UPI ID (Optional)
            </label>
            <input
              type="text"
              value={formData.upiId || ''}
              onChange={(e) => setFormData({ ...formData, upiId: e.target.value.trim() })}
              placeholder="e.g. trivenicoffeehouzz@upi"
              className={inputClass}
            />
            <p className="text-xs font-sans text-muted mt-1.5">
              When filled, checkout shows a direct &ldquo;Pay with UPI app&rdquo; link and scannable
              QR code. When blank, guests are informed to pay via UPI or cash to the rider/counter.
            </p>
          </div>
        </div>

        {/* 6. Operating Hours */}
        <div className="tch-card p-5 space-y-4 text-xs font-mono">
          <div className="flex items-center gap-2 text-primary pb-2 border-b border-line">
            <Clock className="w-4 h-4" />
            <span className="font-serif text-base font-bold text-ink">
              Operating Hours Schedule
            </span>
            <DemoHintBadge />
          </div>

          <div className="space-y-2">
            {formData.hoursSchedule.map((h, idx) => (
              <div
                key={h.day}
                className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-xl bg-surface-2 border border-line"
              >
                <span className="w-24 font-bold text-ink">{h.day}</span>
                <div className="flex items-center gap-2 flex-1 justify-end">
                  <label className="flex items-center gap-1.5 text-muted cursor-pointer">
                    <input
                      type="checkbox"
                      checked={h.isClosed}
                      onChange={(e) => handleScheduleChange(idx, 'isClosed', e.target.checked)}
                      className="accent-primary"
                    />
                    <span>Closed</span>
                  </label>
                  {!h.isClosed && (
                    <>
                      <input
                        type="text"
                        value={h.open}
                        onChange={(e) => handleScheduleChange(idx, 'open', e.target.value)}
                        className="w-24 p-1.5 rounded-lg bg-surface border border-line text-center text-ink"
                      />
                      <span className="text-muted">to</span>
                      <input
                        type="text"
                        value={h.close}
                        onChange={(e) => handleScheduleChange(idx, 'close', e.target.value)}
                        className="w-24 p-1.5 rounded-lg bg-surface border border-line text-center text-ink"
                      />
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="min-h-[48px] px-7 py-3 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider cursor-pointer shadow-lg"
          >
            Save All Cafe Settings
          </button>
        </div>
      </form>

      {/* Admin Security & Credentials */}
      <div className="tch-card p-5 space-y-6 text-xs font-mono">
        <div className="flex items-center gap-2 text-primary pb-2 border-b border-line">
          <Shield className="w-4 h-4" />
          <span className="font-serif text-base font-bold text-ink">
            Admin Security &amp; Credentials
          </span>
        </div>

        <form onSubmit={handleChangeAdminIdSubmit} className="space-y-3 pb-4 border-b border-line">
          <h5 className="font-bold text-ink">Change Admin ID</h5>
          <p className="text-muted text-xs">
            Current Admin ID: <span className="text-primary font-bold">{adminId}</span>
          </p>
          {idChangeMsg && (
            <div
              className={`p-2.5 rounded-xl border ${
                idChangeMsg.type === 'success'
                  ? 'bg-mint/12 border-mint/40 text-mint'
                  : 'bg-danger/12 border-danger/40 text-danger'
              }`}
            >
              {idChangeMsg.text}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="New Admin ID"
              value={newAdminId}
              onChange={(e) => setNewAdminId(e.target.value)}
              className={inputClass}
            />
            <input
              type="password"
              required
              placeholder="Current Password to Confirm"
              value={currentPassForId}
              onChange={(e) => setCurrentPassForId(e.target.value)}
              className={inputClass}
            />
          </div>
          <button
            type="submit"
            className="min-h-[40px] px-4 py-2 rounded-full border border-primary hover:bg-primary hover:text-on-primary text-primary font-bold uppercase cursor-pointer"
          >
            Update Admin ID
          </button>
        </form>

        <form onSubmit={handleChangePasswordSubmit} className="space-y-3">
          <h5 className="font-bold text-ink">Change Password</h5>
          {passChangeMsg && (
            <div
              className={`p-2.5 rounded-xl border ${
                passChangeMsg.type === 'success'
                  ? 'bg-mint/12 border-mint/40 text-mint'
                  : 'bg-danger/12 border-danger/40 text-danger'
              }`}
            >
              {passChangeMsg.text}
            </div>
          )}
          <input
            type="password"
            required
            placeholder="Current Password *"
            value={currentPassForPass}
            onChange={(e) => setCurrentPassForPass(e.target.value)}
            className={inputClass}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              required
              placeholder="New Password (min 8 chars) *"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              className={inputClass}
            />
            <input
              type="password"
              required
              placeholder="Confirm New Password *"
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              className={inputClass}
            />
          </div>
          {newPass && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted">Strength:</span>
                <span className="text-primary font-bold">{strength.label}</span>
              </div>
              <div className="h-1.5 w-full bg-surface-2 rounded-full overflow-hidden flex gap-1">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className={`flex-1 h-full rounded-full ${
                      i < strength.score
                        ? strength.score >= 4
                          ? 'bg-mint'
                          : strength.score >= 3
                          ? 'bg-accent'
                          : 'bg-danger'
                        : 'bg-line'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}
          <button
            type="submit"
            className="min-h-[40px] px-4 py-2 rounded-full border border-primary hover:bg-primary hover:text-on-primary text-primary font-bold uppercase cursor-pointer"
          >
            Update Password
          </button>
        </form>
      </div>

      {/* Data Backups & Demo Reset */}
      <div className="tch-card p-5 space-y-4 text-xs font-mono">
        <div className="flex items-center gap-2 text-primary pb-2 border-b border-line">
          <Database className="w-4 h-4" />
          <span className="font-serif text-base font-bold text-ink">
            Data Management &amp; Backups
          </span>
        </div>

        {backupNotice && (
          <div
            className={`p-2.5 rounded-xl border ${
              backupNotice.type === 'success'
                ? 'bg-mint/12 border-mint/40 text-mint'
                : 'bg-danger/12 border-danger/40 text-danger'
            }`}
          >
            {backupNotice.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={onExportJSON}
            className="p-4 rounded-2xl bg-surface-2 border border-line hover:bg-primary hover:text-on-primary text-primary font-bold flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer text-center"
          >
            <Download className="w-5 h-5" />
            <span>Export Full Backup (JSON)</span>
          </button>

          <label className="p-4 rounded-2xl bg-surface-2 border border-line hover:bg-primary hover:text-on-primary text-primary font-bold flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer text-center">
            <Upload className="w-5 h-5" />
            <span>Import Backup (JSON)</span>
            <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
          </label>

          <button
            type="button"
            onClick={() => setIsResetConfirmOpen(true)}
            className="p-4 rounded-2xl border border-danger/40 text-danger hover:bg-danger/10 font-bold flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer text-center"
          >
            <RefreshCw className="w-5 h-5" />
            <span>Reset to Demo Data</span>
          </button>
        </div>
      </div>

      {isResetConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-ink/55 flex items-center justify-center p-4 backdrop-blur-sm"
          onClick={() => setIsResetConfirmOpen(false)}
        >
          <div
            className="tch-card border border-danger/45 p-6 max-w-sm w-full space-y-4 shadow-2xl text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-danger">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-serif text-xl font-bold">Reset All Demo Data?</h3>
            </div>
            <p className="text-xs text-muted leading-relaxed">
              This will restore all 18 {formData.cafeName} dishes, demo orders, coupons, and cafe
              settings to their initial state.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="px-4 py-2 rounded-full border border-line text-ink text-xs font-mono cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetDemo();
                  setIsResetConfirmOpen(false);
                }}
                className="px-4 py-2 rounded-full bg-danger text-white font-bold text-xs uppercase font-mono cursor-pointer"
              >
                Reset Everything
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
