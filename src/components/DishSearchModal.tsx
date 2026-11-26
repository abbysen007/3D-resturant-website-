import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, X, Box, Plus } from 'lucide-react';
import { Dish, DishOption } from '../types/cafe';
import { getDishes } from '../services/dataService';
import { MOTION_SPRINGS } from '../config/motionTokens';
import { DishImage } from './DishImage';
import { VegBadge } from './Ornaments';
import { useMotionMode } from './MotionPrimitives';

interface DishSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAR: (dish: Dish, selectedOption?: DishOption) => void;
  onAddToCart: (dish: Dish, selectedOption?: DishOption) => void;
}

const PLACEHOLDER_TERMS = [
  'Cheese Naan',
  'Cold Coffee',
  'Virgin Mojito',
  'Stuffed Kulcha',
  'Kitkat Shake',
  'Blue Lagoon',
];

export const DishSearchModal: React.FC<DishSearchModalProps> = ({
  isOpen,
  onClose,
  onOpenAR,
  onAddToCart,
}) => {
  const motionMode = useMotionMode();
  const [query, setQuery] = useState('');
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [typedPlaceholder, setTypedPlaceholder] = useState('Search Cheese Naan...');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDishes(getDishes().filter((d) => d.available !== false));
    window.setTimeout(() => inputRef.current?.focus(), 60);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // Subtle typewriter cycling placeholder when empty
  useEffect(() => {
    if (!isOpen || query.length > 0) return;
    if (motionMode === 'reduced') {
      setTypedPlaceholder('Search Naan, Kulcha, Cold Coffee, Mojito...');
      return;
    }

    let termIdx = 0;
    let charIdx = 0;
    let deleting = false;
    let timer = 0;

    const tick = () => {
      const word = PLACEHOLDER_TERMS[termIdx];
      if (!deleting) {
        charIdx++;
        setTypedPlaceholder(`Search ${word.slice(0, charIdx)}...`);
        if (charIdx >= word.length) {
          deleting = true;
          timer = window.setTimeout(tick, 1100);
          return;
        }
        timer = window.setTimeout(tick, 65);
      } else {
        charIdx--;
        setTypedPlaceholder(`Search ${word.slice(0, charIdx)}...`);
        if (charIdx <= 0) {
          deleting = false;
          termIdx = (termIdx + 1) % PLACEHOLDER_TERMS.length;
          timer = window.setTimeout(tick, 220);
          return;
        }
        timer = window.setTimeout(tick, 36);
      }
    };

    timer = window.setTimeout(tick, 280);
    return () => window.clearTimeout(timer);
  }, [isOpen, query, motionMode]);

  const results = dishes.filter((d) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      d.name.toLowerCase().includes(q) ||
      d.category.toLowerCase().includes(q) ||
      d.description.toLowerCase().includes(q) ||
      (d.options || []).some((o) => o.label.toLowerCase().includes(q))
    );
  });

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[80] flex items-start justify-center pt-14 sm:pt-24 px-4 bg-ink/55 backdrop-blur-md"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Search Menu"
        >
          <motion.div
            initial={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, y: -16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={motionMode === 'reduced' ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.98 }}
            transition={MOTION_SPRINGS.gentle}
            className="w-full max-w-2xl rounded-3xl bg-surface border border-line shadow-2xl overflow-hidden flex flex-col max-h-[78vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Search Bar */}
            <div className="p-4 sm:p-5 border-b border-line flex items-center gap-3 bg-bg">
              <Search className="w-5 h-5 text-primary shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={typedPlaceholder}
                className="flex-1 bg-transparent text-base text-ink placeholder:text-muted/70 focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                className="w-10 h-10 rounded-full bg-surface border border-line text-ink hover:bg-primary hover:text-on-primary hover:border-primary flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Close search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Results */}
            <div className="p-4 overflow-y-auto space-y-2.5">
              <div className="flex items-center justify-between px-1 text-[11px] font-mono uppercase tracking-wider text-muted font-semibold">
                <span>Menu Results</span>
                <span>
                  {results.length} of {dishes.length} dishes
                </span>
              </div>

              {results.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted">
                  No dishes found matching &ldquo;{query}&rdquo;.
                </div>
              ) : (
                results.map((dish) => (
                  <div
                    key={dish.id}
                    className="p-3 rounded-2xl bg-surface-2 border border-line hover:border-primary/40 transition-colors flex items-center gap-3.5"
                  >
                    <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-line bg-bg-alt">
                      <DishImage
                        dishId={dish.id}
                        dishName={dish.name}
                        category={dish.category}
                        src={dish.image}
                        alt={dish.imageMeta?.alt || dish.imageAlt}
                        sizes="64px"
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <VegBadge size="sm" veg={dish.veg} />
                        <h4 className="font-serif text-lg font-bold text-ink truncate">
                          {dish.name}
                        </h4>
                      </div>
                      <p className="text-xs text-muted truncate">{dish.description}</p>
                      <div className="mt-1 flex items-center gap-2 font-num text-xs text-primary font-bold">
                        <span>
                          {dish.options && dish.options.length > 0
                            ? `From ₹${dish.basePrice}`
                            : `₹${dish.basePrice}`}
                        </span>
                        <span className="text-muted font-sans font-normal">· {dish.category}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAR(dish, dish.options?.[0]);
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-full border border-primary/40 text-primary hover:bg-primary-soft text-xs font-bold uppercase flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Box className="w-3.5 h-3.5" />
                        <span>3D</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddToCart(dish, dish.options?.[0])}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
