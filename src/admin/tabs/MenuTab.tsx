import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Box,
  Upload,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  Power,
  Sparkles,
  Download,
  CheckCircle2,
  XCircle,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { Dish, DishOption, CategoryInfo, Category } from '../../types/cafe';
import { compressImageFile, getSettings } from '../../services/dataService';
import {
  hydrateDishMediaCache,
  subscribeDishMedia,
  getActiveImageSourceBadge,
  getStoredDishMediaSync,
  uploadAndVerifyOwnerDishPhoto,
  generateAndVerifyAiDishPhoto,
  clearDishMediaRecord,
  isForbiddenStockUrl,
} from '../../services/dishMediaService';
import { getOrGenerateDishPoster } from '../../services/posterService';
import { buildZipBlob, dataUrlToWebpBytes } from '../../utils/zipExport';
import { DishImage } from '../../components/DishImage';
import { ARModal } from '../../components/ARModal';

interface MenuTabProps {
  dishes: Dish[];
  categories: CategoryInfo[];
  onSaveDish: (dish: Dish) => void;
  onDeleteDish: (dishId: string) => void;
  onToggleAvailability: (dishId: string) => void;
  autoOpenAdd?: boolean;
  onConsumeAutoOpenAdd?: () => void;
}

/** Detect any option whose price is lower than the preceding option (e.g. Stuffed Kulcha 80 → 79 → 99) */
function findPriceOrderWarning(opts?: DishOption[]): string | null {
  if (!opts || opts.length < 2) return null;
  for (let i = 1; i < opts.length; i++) {
    if (opts[i].price < opts[i - 1].price) {
      return `Price check: ${opts[i].label || `Option ${i + 1}`} (₹${
        opts[i].price
      }) is lower than ${opts[i - 1].label || `Option ${i}`} (₹${opts[i - 1].price})`;
    }
  }
  return null;
}

export const MenuTab: React.FC<MenuTabProps> = ({
  dishes,
  categories,
  onSaveDish,
  onDeleteDish,
  onToggleAvailability,
  autoOpenAdd,
  onConsumeAutoOpenAdd,
}) => {
  const settings = getSettings();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDish, setEditingDish] = useState<Dish | null>(null);
  const [deletingDish, setDeletingDish] = useState<Dish | null>(null);
  const [preview3DDish, setPreview3DDish] = useState<{ dish: Dish; overrideUrl?: string } | null>(
    null
  );

  // Media / Vision QA live states
  const [, setMediaVersion] = useState(0);
  const [busyDishId, setBusyDishId] = useState<string | null>(null);
  const [busyLabel, setBusyLabel] = useState<string>('');
  const [mediaNotice, setMediaNotice] = useState<{
    type: 'success' | 'warn' | 'error';
    text: string;
  } | null>(null);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const cardFileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetDishRef = useRef<Dish | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>('Indian Staples');
  const [basePrice, setBasePrice] = useState<number>(99);
  const [description, setDescription] = useState('');
  const [servingSuggestion, setServingSuggestion] = useState('');
  const [tag, setTag] = useState('');
  const [image, setImage] = useState('');
  const [focalPoint, setFocalPoint] = useState('center');
  const [needsPhoto, setNeedsPhoto] = useState(true);
  const [modelSrc, setModelSrc] = useState('');
  const [showInHero, setShowInHero] = useState(true);
  const [available, setAvailable] = useState(true);
  const [options, setOptions] = useState<DishOption[]>([]);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  useEffect(() => {
    hydrateDishMediaCache().then(() => setMediaVersion((v) => v + 1));
    return subscribeDishMedia(() => setMediaVersion((v) => v + 1));
  }, []);

  const openAddModal = () => {
    setEditingDish(null);
    setName('');
    setCategory((categories[0]?.name as Category) || 'Indian Staples');
    setBasePrice(99);
    setDescription('');
    setServingSuggestion(`Prepared fresh to order at ${settings.cafeName}.`);
    setTag('');
    setImage('');
    setFocalPoint('center');
    setNeedsPhoto(true);
    setModelSrc('');
    setShowInHero(true);
    setAvailable(true);
    setOptions([]);
    setUploadStatus(null);
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (autoOpenAdd) {
      openAddModal();
      onConsumeAutoOpenAdd?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenAdd]);

  const openEditModal = (dish: Dish) => {
    setEditingDish(dish);
    setName(dish.name);
    setCategory(dish.category);
    setBasePrice(dish.basePrice ?? dish.price);
    setDescription(dish.description);
    setServingSuggestion(dish.servingSuggestion || '');
    setTag(dish.tag || '');
    setImage(isForbiddenStockUrl(dish.image) ? '' : dish.image || '');
    setFocalPoint(dish.focalPoint || 'center');
    setNeedsPhoto(Boolean(dish.needsPhoto || !dish.image));
    setModelSrc(dish.modelSrc || '');
    setShowInHero(dish.showInHero !== false);
    setAvailable(dish.available !== false);
    setOptions(dish.options ? dish.options.map((o) => ({ ...o })) : []);
    setUploadStatus(null);
    setIsModalOpen(true);
  };

  /** Direct upload on a dish card -> compress -> Vision QA -> IndexedDB */
  const handleTriggerCardUpload = (dish: Dish) => {
    uploadTargetDishRef.current = dish;
    cardFileInputRef.current?.click();
  };

  const handleCardFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetDish = uploadTargetDishRef.current;
    e.target.value = '';
    if (!file || !targetDish) return;

    if (file.size > 6 * 1024 * 1024) {
      setMediaNotice({
        type: 'error',
        text: 'Please choose an image under 6 MB (automatically compressed to WebP).',
      });
      return;
    }

    setBusyDishId(targetDish.id);
    setBusyLabel('Running Vision QA...');
    setMediaNotice(null);

    try {
      const compressed = await compressImageFile(file, 960, 0.85);
      const record = await uploadAndVerifyOwnerDishPhoto(targetDish, compressed);
      if (record.qaStatus === 'verified') {
        onSaveDish({ ...targetDish, needsPhoto: false });
        setMediaNotice({
          type: 'success',
          text: `${targetDish.name}: Owner photo verified by Vision QA (“${record.qaSeen}”).`,
        });
      } else if (record.qaStatus === 'rejected') {
        setMediaNotice({
          type: 'warn',
          text: `${targetDish.name}: Photo did not pass Vision QA (saw: “${record.qaSeen}”). Storefront stays on 3D render.`,
        });
      } else {
        setMediaNotice({
          type: 'warn',
          text: `${targetDish.name}: Vision QA API unavailable (“${record.qaSeen}”). Storefront stays on 3D render until verified.`,
        });
      }
    } catch {
      setMediaNotice({
        type: 'error',
        text: `Could not process uploaded photo for ${targetDish.name}.`,
      });
    } finally {
      setBusyDishId(null);
      setBusyLabel('');
    }
  };

  /** Generate AI photo via server Gemini route + mandatory Vision QA */
  const handleGenerateAiPhoto = async (dish: Dish) => {
    setBusyDishId(dish.id);
    setBusyLabel('Generating & checking...');
    setMediaNotice(null);
    try {
      const res = await generateAndVerifyAiDishPhoto(dish, dish.options?.[0]?.label);
      if (!res.ok || !res.record) {
        setMediaNotice({
          type: 'error',
          text: `${dish.name}: ${res.error || 'AI photo generation failed. 3D render remains active.'}`,
        });
        return;
      }

      if (res.record.qaStatus === 'verified') {
        onSaveDish({ ...dish, needsPhoto: false });
        setMediaNotice({
          type: 'success',
          text: `${dish.name}: AI photo generated & verified (“${res.record.qaSeen}”).`,
        });
      } else if (res.record.qaStatus === 'rejected') {
        setMediaNotice({
          type: 'warn',
          text: `${dish.name}: AI photo failed Vision QA (saw: “${res.record.qaSeen}”). Keeping 3D render on storefront.`,
        });
      } else {
        setMediaNotice({
          type: 'warn',
          text: `${dish.name}: AI photo saved as unverified (“${res.record.qaSeen}”). Keeping 3D render on storefront.`,
        });
      }
    } finally {
      setBusyDishId(null);
      setBusyLabel('');
    }
  };

  /** Clear IndexedDB photo override and fall back to 3D render */
  const handleClearDishPhoto = async (dish: Dish) => {
    await clearDishMediaRecord(dish.id);
    onSaveDish({ ...dish, image: '', needsPhoto: true });
    setMediaNotice({
      type: 'success',
      text: `${dish.name}: Reverted to live 3D render.`,
    });
  };

  /** Export all dish images (verified/stored overrides or 3D renders) as <slug>.webp in a .zip */
  const handleExportImagesZip = async () => {
    if (isExportingZip) return;
    setIsExportingZip(true);
    setMediaNotice(null);
    try {
      const entries: { filename: string; data: Uint8Array }[] = [];
      for (const dish of dishes) {
        const stored = getStoredDishMediaSync(dish.id);
        let sourceDataUrl: string | null = stored?.dataUrl || null;
        if (!sourceDataUrl) {
          sourceDataUrl = await getOrGenerateDishPoster(dish);
        }
        if (sourceDataUrl) {
          try {
            const bytes = await dataUrlToWebpBytes(sourceDataUrl, 960);
            entries.push({ filename: `${dish.slug}.webp`, data: bytes });
          } catch {
            // Skip unreadable image
          }
        }
      }

      if (entries.length === 0) {
        setMediaNotice({
          type: 'warn',
          text: 'No dish images were ready to export yet. Open the menu or generate photos first.',
        });
        return;
      }

      const zipBlob = buildZipBlob(entries);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'triveni-dish-images.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);

      setMediaNotice({
        type: 'success',
        text: `Exported ${entries.length} WebP dish image${
          entries.length === 1 ? '' : 's'
        } into triveni-dish-images.zip (place inside public/dishes/ for instant static loading).`,
      });
    } catch {
      setMediaNotice({
        type: 'error',
        text: 'Could not build the dish images ZIP archive.',
      });
    } finally {
      setIsExportingZip(false);
    }
  };

  /** Upload photo inside Edit Modal */
  const handleModalImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setUploadStatus('Please choose an image under 6 MB.');
      return;
    }
    setUploadStatus('Compressing and running Vision QA...');
    try {
      const compressed = await compressImageFile(file, 960, 0.85);
      const draft = buildDraftDish();
      const record = await uploadAndVerifyOwnerDishPhoto(draft, compressed);
      if (record.qaStatus === 'verified') {
        setNeedsPhoto(false);
        setUploadStatus(`Verified by Vision QA: “${record.qaSeen}”`);
      } else {
        setNeedsPhoto(true);
        setUploadStatus(`Vision QA (${record.qaStatus}): ${record.qaSeen}`);
      }
    } catch {
      setUploadStatus('Could not read or verify image file.');
    }
  };

  const handleAddOption = () => {
    setOptions((prev) => [...prev, { label: '', price: basePrice || 50 }]);
  };

  const handleUpdateOption = (idx: number, field: keyof DishOption, val: string | number) => {
    setOptions((prev) =>
      prev.map((opt, i) => (i === idx ? { ...opt, [field]: val } : opt))
    );
  };

  const handleMoveOption = (idx: number, direction: -1 | 1) => {
    setOptions((prev) => {
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleRemoveOption = (idx: number) => {
    setOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const buildDraftDish = (): Dish => {
    const cleanOptions = options
      .filter((o) => o.label.trim() !== '')
      .map((o) => ({ label: o.label.trim(), price: Math.max(0, Number(o.price) || 0) }));
    const computedBase =
      cleanOptions.length > 0
        ? Math.min(...cleanOptions.map((o) => o.price))
        : Math.max(0, Number(basePrice) || 0);

    const slug =
      editingDish?.slug ||
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') ||
      `dish-${Date.now().toString(36)}`;

    const safeAlt = `${name.trim() || 'Dish'} served fresh at ${settings.cafeName}`;
    const safeImage = isForbiddenStockUrl(image) ? '' : image.trim();

    return {
      id: editingDish?.id || slug,
      slug,
      name: name.trim() || 'Untitled Dish',
      category,
      basePrice: computedBase,
      price: computedBase,
      options: cleanOptions.length > 0 ? cleanOptions : undefined,
      description: description.trim() || `Freshly prepared at ${settings.cafeName}.`,
      servingSuggestion:
        servingSuggestion.trim() || `Served fresh to order at ${settings.cafeName}.`,
      rating: editingDish?.rating || 4.8,
      reviewsCount: editingDish?.reviewsCount || 12,
      tag: tag.trim() || undefined,
      veg: editingDish?.veg ?? 'veg',
      image: safeImage,
      imageAlt: safeAlt,
      imageMeta: {
        source: safeImage ? 'Static dish photo' : '3D procedural render',
        alt: editingDish?.imageMeta?.alt || safeAlt,
      },
      focalPoint: focalPoint.trim() || 'center',
      needsPhoto: !safeImage && needsPhoto,
      modelSrc: modelSrc.trim(),
      modelPrompt: editingDish?.modelPrompt || slug,
      featured: editingDish?.featured ?? true,
      showInHero,
      available,
      heroTitle: editingDish?.heroTitle || { line1: name.trim() || 'House', line2: 'Special' },
      ghostWord:
        editingDish?.ghostWord || (name.trim().split(' ')[0] || 'TRIVENI').toUpperCase(),
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSaveDish(buildDraftDish());
    setIsModalOpen(false);
  };

  const filtered = dishes.filter((d) => {
    const matchesCat =
      categoryFilter === 'All' || d.category.toLowerCase() === categoryFilter.toLowerCase();
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      d.name.toLowerCase().includes(q) ||
      d.description.toLowerCase().includes(q) ||
      (d.options || []).some((o) => o.label.toLowerCase().includes(q));
    return matchesCat && matchesSearch;
  });

  const modalPriceWarning = findPriceOrderWarning(options);

  return (
    <div className="space-y-5 text-left">
      {/* Hidden shared file input for quick per-card Upload photo */}
      <input
        ref={cardFileInputRef}
        type="file"
        accept="image/*"
        onChange={handleCardFileChange}
        className="hidden"
      />

      {/* Top Toolbar */}
      <div className="tch-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="font-serif text-xl font-bold text-ink">
            Menu Catalogue ({dishes.length} Dishes)
          </h3>
          <p className="text-xs text-muted">
            Zero stock photos — upload owner photos, generate Vision-QA checked AI photos, or
            use live 3D renders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-48">
            <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search dishes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[40px] pl-8 pr-3 py-2 rounded-full bg-surface-2 border border-line text-xs text-ink focus:outline-none focus:border-primary"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[40px] px-3.5 py-2 rounded-full bg-surface-2 border border-line text-xs font-semibold text-ink focus:outline-none focus:border-primary"
          >
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportImagesZip}
            disabled={isExportingZip}
            className="min-h-[40px] px-4 py-2 rounded-full border border-line bg-surface hover:border-primary text-ink hover:text-primary font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
            title="Export all dish WebP images as a single .zip"
          >
            {isExportingZip ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Export images</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[40px] px-4 py-2 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Dish</span>
          </button>
        </div>
      </div>

      {/* Media / Vision QA Status Toast Banner */}
      {mediaNotice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-3 ${
            mediaNotice.type === 'success'
              ? 'bg-olive/10 border-olive/35 text-olive'
              : mediaNotice.type === 'warn'
              ? 'bg-honey/18 border-honey/60 text-ink'
              : 'bg-danger/10 border-danger/35 text-danger'
          }`}
        >
          <span>{mediaNotice.text}</span>
          <button
            type="button"
            onClick={() => setMediaNotice(null)}
            className="text-xs font-bold underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Dishes Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((dish) => {
          const priceWarning = findPriceOrderWarning(dish.options);
          const badge = getActiveImageSourceBadge(dish);
          const stored = getStoredDishMediaSync(dish.id);
          const isBusy = busyDishId === dish.id;

          return (
            <div
              key={dish.id}
              className={`tch-card overflow-hidden flex flex-col justify-between transition-all ${
                dish.available === false ? 'opacity-65' : ''
              }`}
            >
              <div>
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-sand">
                  <DishImage
                    dishId={dish.id}
                    dishSlug={dish.slug}
                    dishName={dish.name}
                    category={dish.category}
                    src={dish.image}
                    alt={dish.imageMeta?.alt || dish.imageAlt || dish.name}
                  />

                  {/* Top-left: Category + Active Image Source Badge */}
                  <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-surface/95 border border-line font-mono text-[10px] text-ink font-bold">
                      {dish.category}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase border shadow-sm ${
                        badge.type === 'owner' || badge.type === 'static'
                          ? 'bg-olive text-on-dark border-olive'
                          : badge.type === 'ai'
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface/95 text-muted border-line'
                      }`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {/* Bottom-right: Price pill */}
                  <span className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-surface/95 border border-line font-num text-xs font-bold text-primary shadow-sm">
                    {dish.options && dish.options.length > 0
                      ? `From ₹${dish.basePrice}`
                      : `₹${dish.basePrice}`}
                  </span>

                  {/* Busy overlay */}
                  {isBusy && (
                    <div className="absolute inset-0 bg-dark/70 flex flex-col items-center justify-center gap-2 text-on-dark text-xs font-mono">
                      <Loader2 className="w-5 h-5 animate-spin text-hero-accent" />
                      <span>{busyLabel}</span>
                    </div>
                  )}
                </div>

                <div className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-serif text-xl font-bold text-ink leading-snug">
                      {dish.name}
                    </h4>
                    {dish.tag && (
                      <span className="px-2 py-0.5 rounded-full bg-sand border border-line text-ink font-mono text-[10px] font-bold shrink-0">
                        {dish.tag}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-muted line-clamp-2">{dish.description}</p>

                  {dish.options && dish.options.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {dish.options.map((opt) => (
                        <span
                          key={opt.label}
                          className="px-2 py-0.5 rounded-full bg-surface-2 border border-line font-num text-[11px] text-ink font-medium"
                        >
                          {opt.label}: ₹{opt.price}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Vision QA Result Chip */}
                  {stored && (
                    <div
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] flex items-start gap-1.5 ${
                        stored.qaStatus === 'verified'
                          ? 'bg-olive/10 border-olive/30 text-olive'
                          : stored.qaStatus === 'rejected'
                          ? 'bg-danger/10 border-danger/35 text-danger'
                          : 'bg-honey/18 border-honey/60 text-ink'
                      }`}
                    >
                      {stored.qaStatus === 'verified' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      ) : stored.qaStatus === 'rejected' ? (
                        <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary" />
                      )}
                      <span className="leading-snug">
                        <strong>
                          {stored.qaStatus === 'verified'
                            ? 'Vision QA Verified:'
                            : stored.qaStatus === 'rejected'
                            ? 'QA Rejected (showing 3D):'
                            : 'QA Unverified (showing 3D):'}
                        </strong>{' '}
                        {stored.qaSeen}
                      </span>
                    </div>
                  )}

                  {/* Price-Order Warning Chip */}
                  {priceWarning && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-honey/18 border border-honey/60 text-ink text-[11px] font-semibold flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                      <span>{priceWarning}</span>
                    </div>
                  )}

                  {/* Per-Dish Photo Controls: Upload photo / Generate AI photo / Revert */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleTriggerCardUpload(dish)}
                      className="px-2.5 py-1.5 rounded-lg bg-surface-2 border border-line text-ink hover:border-primary hover:text-primary text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Upload photo</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleGenerateAiPhoto(dish)}
                      className="px-2.5 py-1.5 rounded-lg bg-surface-2 border border-line text-primary hover:bg-primary hover:text-on-primary text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Generate AI photo</span>
                    </button>

                    {stored && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleClearDishPhoto(dish)}
                        className="p-1.5 rounded-lg border border-line text-muted hover:text-danger hover:border-danger/40 cursor-pointer transition-colors"
                        title="Remove photo override and use 3D render"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="px-4 py-3 border-t border-line flex items-center justify-between gap-2 bg-surface-2">
                <button
                  type="button"
                  onClick={() => onToggleAvailability(dish.id)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase flex items-center gap-1 border cursor-pointer ${
                    dish.available !== false
                      ? 'bg-olive/12 text-olive border-olive/35'
                      : 'bg-danger/10 text-danger border-danger/35'
                  }`}
                >
                  <Power className="w-3 h-3" />
                  <span>{dish.available !== false ? 'Available' : 'Sold Out'}</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreview3DDish({ dish })}
                    className="px-2.5 py-1 rounded-full border border-primary/40 text-primary hover:bg-primary hover:text-on-primary text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer transition-colors"
                    title="Test in 3D"
                  >
                    <Box className="w-3 h-3" />
                    <span>3D</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(dish)}
                    className="p-1.5 rounded-full bg-surface border border-line text-primary hover:bg-primary hover:text-on-primary cursor-pointer transition-colors"
                    title="Edit Dish"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeletingDish(dish)}
                    className="p-1.5 rounded-full border border-danger/35 text-danger hover:bg-danger/10 cursor-pointer transition-colors"
                    title="Delete Dish"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Dish Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="tch-card p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h3 className="font-serif text-2xl font-bold text-ink">
                {editingDish ? `Edit ${editingDish.name}` : 'Add New Menu Dish'}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setPreview3DDish({
                    dish: buildDraftDish(),
                    overrideUrl: modelSrc.trim() || undefined,
                  })
                }
                className="px-3.5 py-1.5 rounded-full border-2 border-primary text-primary hover:bg-primary hover:text-on-primary text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Box className="w-3.5 h-3.5" />
                <span>Test in 3D</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-ink mb-1">Dish Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Paneer Stuffed Kulcha"
                    className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-sm text-ink focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-ink mb-1">Category *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as Category)}
                    className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-sm text-ink focus:outline-none focus:border-primary"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-ink mb-1">
                    Base Price (₹) {options.length > 0 ? '(auto-min of options)' : '*'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    required={options.length === 0}
                    value={basePrice}
                    onChange={(e) => setBasePrice(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-sm text-ink focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-ink mb-1">Badge Tag (Optional)</label>
                  <input
                    type="text"
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                    placeholder="e.g. Bestseller, Signature"
                    className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-sm text-ink focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-ink mb-1">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short appetizing description..."
                  className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-sm text-ink focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block font-semibold text-ink mb-1">Serving Suggestion</label>
                <input
                  type="text"
                  value={servingSuggestion}
                  onChange={(e) => setServingSuggestion(e.target.value)}
                  placeholder="Best paired with..."
                  className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-sm text-ink focus:outline-none focus:border-primary"
                />
              </div>

              {/* Variants / Options Editor */}
              <div className="p-4 rounded-2xl bg-surface-2 border border-line space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-ink uppercase">Dish Variants / Options</span>
                    <p className="text-[11px] text-muted">
                      Add, edit, reorder, or remove selectable options with individual ₹ prices.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="px-3 py-1.5 rounded-full bg-primary text-on-primary font-bold text-[11px] uppercase flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Option</span>
                  </button>
                </div>

                {modalPriceWarning && (
                  <div className="p-2.5 rounded-xl bg-honey/18 border border-honey/60 text-ink text-xs font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-primary shrink-0" />
                    <span>
                      {modalPriceWarning} — printed menu price preserved; verify if intentional.
                    </span>
                  </div>
                )}

                {options.length === 0 ? (
                  <p className="text-[11px] text-muted italic">
                    Single-price dish (no variants). Click &ldquo;Add Option&rdquo; to add choices
                    like Plain / Butter / Cheese.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {options.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Option label (e.g. Cheese)"
                          value={opt.label}
                          onChange={(e) => handleUpdateOption(idx, 'label', e.target.value)}
                          className="flex-1 p-2 rounded-xl bg-surface border border-line text-sm text-ink"
                        />
                        <input
                          type="number"
                          min={0}
                          placeholder="₹"
                          value={opt.price}
                          onChange={(e) =>
                            handleUpdateOption(idx, 'price', Number(e.target.value))
                          }
                          className="w-24 p-2 rounded-xl bg-surface border border-line text-primary font-num font-bold text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => handleMoveOption(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg bg-surface border border-line text-ink disabled:opacity-30 cursor-pointer"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveOption(idx, 1)}
                          disabled={idx === options.length - 1}
                          className="p-1.5 rounded-lg bg-surface border border-line text-ink disabled:opacity-30 cursor-pointer"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveOption(idx)}
                          className="p-1.5 rounded-lg border border-danger/35 text-danger cursor-pointer"
                          title="Delete option"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Photo Upload & Vision QA */}
              <div className="p-4 rounded-2xl bg-surface-2 border border-line space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-ink uppercase">
                    Dish Photograph (Vision QA Verified)
                  </span>
                  <label className="px-3 py-1.5 rounded-full border border-primary text-primary hover:bg-primary hover:text-on-primary font-bold text-[11px] uppercase flex items-center gap-1.5 cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleModalImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={image}
                  onChange={(e) => {
                    const val = e.target.value;
                    setImage(val);
                    setNeedsPhoto(!val.trim());
                  }}
                  placeholder="/dishes/naan.webp (leave blank to use verified IndexedDB photo or 3D render)"
                  className="w-full p-2.5 rounded-xl bg-surface border border-line text-sm text-ink"
                />
                <p className="text-[11px] text-muted">
                  Stock photo URLs are blocked automatically. Upload an owner photo above or leave
                  blank to display a studio WebP render from the dish&apos;s own 3D model.
                </p>
                {uploadStatus && (
                  <p className="text-[11px] text-olive font-semibold">{uploadStatus}</p>
                )}
              </div>

              {/* Custom 3D .glb URL */}
              <div className="p-4 rounded-2xl bg-surface-2 border border-line space-y-2">
                <label className="block font-bold text-ink uppercase">
                  Custom 3D Model (.glb path — Optional)
                </label>
                <input
                  type="text"
                  value={modelSrc}
                  onChange={(e) => setModelSrc(e.target.value)}
                  placeholder="/models/naan.glb or leave blank for built-in 3D model"
                  className="w-full p-2.5 rounded-xl bg-surface border border-line text-sm text-ink"
                />
              </div>

              {/* Toggles */}
              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-ink font-semibold">
                  <input
                    type="checkbox"
                    checked={showInHero}
                    onChange={(e) => setShowInHero(e.target.checked)}
                    className="accent-primary"
                  />
                  <span>Show in Hero Carousel</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-ink font-semibold">
                  <input
                    type="checkbox"
                    checked={available}
                    onChange={(e) => setAvailable(e.target.checked)}
                    className="accent-primary"
                  />
                  <span>Available for Ordering</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-line">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 rounded-full border border-line text-muted hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-6 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold uppercase tracking-wider cursor-pointer shadow-md transition-colors"
                >
                  {editingDish ? 'Save Changes' : 'Create Dish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deletingDish && (
        <div
          className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDeletingDish(null)}
        >
          <div
            className="tch-card p-6 max-w-sm w-full space-y-4 border-danger/40"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-danger">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-serif text-xl font-bold">Delete Dish?</h3>
            </div>
            <p className="text-xs text-muted">
              Remove <strong className="text-ink">{deletingDish.name}</strong> from the{' '}
              {settings.cafeName} menu?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingDish(null)}
                className="px-4 py-2 rounded-full border border-line text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteDish(deletingDish.id);
                  setDeletingDish(null);
                }}
                className="px-4 py-2 rounded-full bg-danger text-white font-bold text-xs uppercase cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live 3D Test Preview Modal */}
      {preview3DDish && (
        <ARModal
          dish={preview3DDish.dish}
          overrideModelUrl={preview3DDish.overrideUrl}
          onClose={() => setPreview3DDish(null)}
          onAddToCart={() => {}}
          onSelectDish={(d) => setPreview3DDish({ dish: d })}
        />
      )}
    </div>
  );
};
