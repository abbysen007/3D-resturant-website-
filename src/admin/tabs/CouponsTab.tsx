import React, { useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  TicketPercent,
  X,
  Check,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import {
  Coupon,
  Dish,
  CafeSettings,
  FeaturedPairing,
  FeaturedPairingItem,
} from '../../types/cafe';
import {
  DEFAULT_FEATURED_PAIRING,
  resolveFeaturedPairing,
} from '../../config/cafeConfig';

interface CouponsTabProps {
  coupons: Coupon[];
  dishes: Dish[];
  settings: CafeSettings;
  onSaveCoupon: (coupon: Coupon) => void;
  onDeleteCoupon: (id: string) => void;
  onSaveSettings: (settings: CafeSettings) => void;
}

export const CouponsTab: React.FC<CouponsTabProps> = ({
  coupons,
  dishes,
  settings,
  onSaveCoupon,
  onDeleteCoupon,
  onSaveSettings,
}) => {
  // Featured Pairing Editor state (Phase 6 — data-driven Cheese Naan + Vegetable Raita = ₹110)
  const [pairingDraft, setPairingDraft] = useState<FeaturedPairing>(() => ({
    ...(settings.featuredPairing || DEFAULT_FEATURED_PAIRING),
    items: (settings.featuredPairing?.items || DEFAULT_FEATURED_PAIRING.items).map((it) => ({
      ...it,
    })),
  }));
  const [pairingSaved, setPairingSaved] = useState(false);

  const resolvedPairing = resolveFeaturedPairing(pairingDraft, dishes);

  const handlePairingItemDishChange = (index: number, newDishId: string) => {
    const selectedDish = dishes.find((d) => d.id === newDishId);
    const defaultOpt = selectedDish?.options?.[0]?.label;
    setPairingDraft((prev) => {
      const nextItems = prev.items.map((it, i) =>
        i === index ? { dishId: newDishId, optionLabel: defaultOpt } : it
      );
      return { ...prev, items: nextItems };
    });
  };

  const handlePairingItemOptionChange = (index: number, optionLabel: string) => {
    setPairingDraft((prev) => ({
      ...prev,
      items: prev.items.map((it, i) =>
        i === index ? { ...it, optionLabel: optionLabel || undefined } : it
      ),
    }));
  };

  const handleAddPairingItem = () => {
    const fallbackDish = dishes[0];
    if (!fallbackDish) return;
    const nextItem: FeaturedPairingItem = {
      dishId: fallbackDish.id,
      optionLabel: fallbackDish.options?.[0]?.label,
    };
    setPairingDraft((prev) => ({ ...prev, items: [...prev.items, nextItem] }));
  };

  const handleRemovePairingItem = (index: number) => {
    setPairingDraft((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const handleSavePairing = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...settings,
      featuredPairing: {
        ...pairingDraft,
        title: pairingDraft.title.trim() || resolvedPairing.labelSummary,
        badge: pairingDraft.badge.trim() || 'Houzz Favourite Pairing',
      },
    });
    setPairingSaved(true);
    window.setTimeout(() => setPairingSaved(false), 2500);
  };

  // Coupons Modal State
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState<Partial<Coupon>>({});

  const handleOpenAdd = () => {
    setEditingCoupon(null);
    setFormData({
      code: '',
      type: 'percent',
      value: 10,
      minOrder: 200,
      maxDiscount: 150,
      active: true,
      expiryDate: new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0],
      usedCount: 0,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (coupon: Coupon) => {
    setEditingCoupon(coupon);
    setFormData({ ...coupon });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.code) return;
    const coupon: Coupon = {
      id: editingCoupon?.id || `c_${Date.now()}`,
      code: formData.code.toUpperCase().replace(/\s+/g, ''),
      type: formData.type || 'percent',
      value: Number(formData.value) || 0,
      minOrder: Number(formData.minOrder) || 0,
      maxDiscount: formData.maxDiscount ? Number(formData.maxDiscount) : undefined,
      active: formData.active ?? true,
      expiryDate: formData.expiryDate || '2026-12-31',
      usedCount: editingCoupon?.usedCount || 0,
      usageLimit: formData.usageLimit ? Number(formData.usageLimit) : undefined,
    };
    onSaveCoupon(coupon);
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-8">
      {/* 1. Data-Driven Featured Pairing Editor */}
      <form onSubmit={handleSavePairing} className="tch-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-line">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-primary">
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              Homepage Featured Pairing Card
            </span>
            <h3 className="font-serif text-2xl font-bold text-ink">
              Featured Pairing Editor
            </h3>
            <p className="text-xs text-muted">
              Price is automatically computed from the live sum of selected menu options so the
              homepage banner can never drift out of sync with menu pricing.
            </p>
          </div>

          <div className="px-4 py-2.5 rounded-2xl bg-surface-2 border border-line text-right">
            <div className="text-[10px] font-mono uppercase tracking-wider text-muted">
              Computed Live Total
            </div>
            <div className="font-mono text-2xl font-bold text-primary">
              ₹{resolvedPairing.totalPrice}
            </div>
            <div className="text-[11px] text-muted">
              {resolvedPairing.resolvedItems.map((i) => `₹${i.unitPrice}`).join(' + ')}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
          <div>
            <label className="block text-muted uppercase font-bold mb-1">Pairing Title</label>
            <input
              type="text"
              value={pairingDraft.title}
              onChange={(e) => setPairingDraft({ ...pairingDraft, title: e.target.value })}
              placeholder="Cheese Naan + Vegetable Raita"
              className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-muted uppercase font-bold mb-1">Eyebrow Badge</label>
            <input
              type="text"
              value={pairingDraft.badge}
              onChange={(e) => setPairingDraft({ ...pairingDraft, badge: e.target.value })}
              placeholder="Houzz Favourite Pairing"
              className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="text-xs font-mono">
          <label className="block text-muted uppercase font-bold mb-1">Description</label>
          <input
            type="text"
            value={pairingDraft.description}
            onChange={(e) => setPairingDraft({ ...pairingDraft, description: e.target.value })}
            className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink focus:outline-none focus:border-primary"
          />
        </div>

        {/* Pairing Items */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-ink">
              Included Menu Items ({pairingDraft.items.length})
            </span>
            <button
              type="button"
              onClick={handleAddPairingItem}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-surface-2 border border-line text-primary hover:border-primary text-xs font-mono font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Dish</span>
            </button>
          </div>

          <div className="space-y-2">
            {pairingDraft.items.map((item, idx) => {
              const dish = dishes.find((d) => d.id === item.dishId);
              const resolved = resolvedPairing.resolvedItems[idx];
              return (
                <div
                  key={`${item.dishId}-${idx}`}
                  className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-3 rounded-2xl bg-surface-2 border border-line"
                >
                  <select
                    value={item.dishId}
                    onChange={(e) => handlePairingItemDishChange(idx, e.target.value)}
                    className="flex-1 p-2 rounded-xl bg-surface border border-line text-xs text-ink font-medium"
                  >
                    {dishes.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} (from ₹{d.basePrice ?? d.price})
                      </option>
                    ))}
                  </select>

                  {dish?.options && dish.options.length > 0 ? (
                    <select
                      value={item.optionLabel || dish.options[0].label}
                      onChange={(e) => handlePairingItemOptionChange(idx, e.target.value)}
                      className="sm:w-52 p-2 rounded-xl bg-surface border border-line text-xs font-mono text-ink"
                    >
                      {dish.options.map((opt) => (
                        <option key={opt.label} value={opt.label}>
                          {opt.label} — ₹{opt.price}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="sm:w-52 px-3 py-2 rounded-xl bg-surface border border-line text-xs font-mono text-muted">
                      Standard — ₹{dish?.basePrice ?? dish?.price ?? 0}
                    </span>
                  )}

                  <div className="flex items-center justify-between sm:justify-end gap-2">
                    <span className="font-mono text-sm font-bold text-primary min-w-[48px] text-right">
                      ₹{resolved?.unitPrice ?? 0}
                    </span>
                    {pairingDraft.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePairingItem(idx)}
                        className="p-2 rounded-xl border border-danger/30 text-danger hover:bg-danger/10 cursor-pointer"
                        aria-label="Remove pairing item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          <span className="text-xs text-muted">
            Preview label:{' '}
            <strong className="text-ink">
              {resolvedPairing.labelSummary} — ₹{resolvedPairing.totalPrice}
            </strong>
          </span>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider cursor-pointer shadow-sm"
          >
            {pairingSaved ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Saved to Homepage</span>
              </>
            ) : (
              <span>Save Featured Pairing</span>
            )}
          </button>
        </div>
      </form>

      {/* 2. Promo Codes & Coupons */}
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="font-serif text-2xl font-bold text-ink">
              Promo Codes &amp; Vouchers
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Active codes are validated automatically in customer checkout.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Create Coupon</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {coupons.map((coupon) => (
            <div
              key={coupon.id}
              className="tch-card p-5 space-y-4 relative overflow-hidden"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <TicketPercent className="w-5 h-5 text-primary" />
                    <span className="font-mono text-xl font-bold text-ink tracking-wider">
                      {coupon.code}
                    </span>
                  </div>
                  <p className="text-xs text-muted mt-1">
                    {coupon.type === 'percent'
                      ? `${coupon.value}% off${coupon.maxDiscount ? ` (up to ₹${coupon.maxDiscount})` : ''}`
                      : `Flat ₹${coupon.value} off`}{' '}
                    on orders ₹{coupon.minOrder}+
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSaveCoupon({ ...coupon, active: !coupon.active })}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border cursor-pointer ${
                    coupon.active
                      ? 'bg-mint/15 text-mint border-mint/40'
                      : 'bg-danger/12 text-danger border-danger/35'
                  }`}
                >
                  {coupon.active ? 'Active' : 'Paused'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
                <div className="p-2.5 rounded-xl bg-surface-2 border border-line">
                  <div className="text-[10px] uppercase text-muted">Discount</div>
                  <div className="font-bold text-primary text-sm mt-0.5">
                    {coupon.type === 'percent' ? `${coupon.value}% OFF` : `₹${coupon.value} OFF`}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-surface-2 border border-line">
                  <div className="text-[10px] uppercase text-muted">Min Order</div>
                  <div className="font-bold text-ink text-sm mt-0.5">₹{coupon.minOrder}</div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono text-muted pt-2 border-t border-line">
                <span>Expires: {coupon.expiryDate || 'No expiry'}</span>
                <span>Used {coupon.usedCount}×</span>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleOpenEdit(coupon)}
                  className="flex-1 py-2 rounded-xl bg-surface-2 border border-line text-ink hover:border-primary hover:text-primary font-mono text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCoupon(coupon.id)}
                  className="p-2 rounded-xl border border-danger/35 text-danger hover:bg-danger/10 cursor-pointer"
                  aria-label={`Delete coupon ${coupon.code}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add / Edit Coupon Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-ink/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="tch-card w-full max-w-md p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-line">
              <h4 className="font-serif text-xl font-bold text-ink">
                {editingCoupon ? 'Edit Promo Code' : 'Create Promo Code'}
              </h4>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-surface-2 text-muted cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs font-mono">
              <div>
                <label className="block text-muted uppercase font-bold mb-1">Coupon Code *</label>
                <input
                  type="text"
                  required
                  value={formData.code || ''}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  placeholder="TRIVENI15"
                  className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink uppercase font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-muted uppercase font-bold mb-1">Type</label>
                  <select
                    value={formData.type || 'percent'}
                    onChange={(e) =>
                      setFormData({ ...formData, type: e.target.value as 'percent' | 'flat' })
                    }
                    className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink"
                  >
                    <option value="percent">Percentage (%)</option>
                    <option value="flat">Flat Amount (₹)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-muted uppercase font-bold mb-1">Value *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={formData.value ?? 10}
                    onChange={(e) => setFormData({ ...formData, value: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-muted uppercase font-bold mb-1">Min Order (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.minOrder ?? 0}
                    onChange={(e) => setFormData({ ...formData, minOrder: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink"
                  />
                </div>
                <div>
                  <label className="block text-muted uppercase font-bold mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={formData.expiryDate || ''}
                    onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink"
                  />
                </div>
              </div>

              <div>
                <label className="block text-muted uppercase font-bold mb-1">
                  Max Discount Cap (₹, Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={formData.maxDiscount ?? ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      maxDiscount: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  placeholder="e.g. 150"
                  className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink"
                />
              </div>

              <label className="flex items-center gap-2 text-ink cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={formData.active ?? true}
                  onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                  className="accent-primary w-4 h-4"
                />
                <span>Coupon is Active</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-line">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-full border border-line text-muted hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold uppercase cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Save Coupon</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
