import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Minus, Box, Star, Search } from 'lucide-react';
import {
  Dish,
  DishOption,
  CartItem,
  Category,
  CategoryInfo,
  getCartItemKey,
} from '../types/cafe';
import { getDishes, getCategories, subscribeToDataChanges } from '../services/dataService';
import { DishImage } from './DishImage';
import { VegBadge } from './Ornaments';
import { WordRevealHeading, triggerFlyToCart } from './MotionPrimitives';

interface MenuSectionProps {
  selectedCategory: Category | 'All';
  onSelectCategory: (cat: Category | 'All') => void;
  cart: CartItem[];
  onOpenAR: (dish: Dish, selectedOption?: DishOption) => void;
  onAddToCart: (dish: Dish, selectedOption?: DishOption) => void;
  onUpdateQuantity: (itemKey: string, qty: number) => void;
}

export const MenuSection: React.FC<MenuSectionProps> = ({
  selectedCategory,
  onSelectCategory,
  cart,
  onOpenAR,
  onAddToCart,
  onUpdateQuantity,
}) => {
  const [dishes, setDishes] = useState<Dish[]>(() => getDishes());
  const [categories, setCategories] = useState<CategoryInfo[]>(() => getCategories());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOptions, setSelectedOptions] = useState<Record<string, DishOption>>({});

  useEffect(() => {
    return subscribeToDataChanges(() => {
      setDishes(getDishes());
      setCategories(getCategories());
    });
  }, []);

  const filteredDishes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dishes.filter((dish) => {
      const catMatch =
        selectedCategory === 'All' ||
        dish.category.toLowerCase() === selectedCategory.toLowerCase();
      const searchMatch =
        !q ||
        dish.name.toLowerCase().includes(q) ||
        dish.description.toLowerCase().includes(q) ||
        dish.category.toLowerCase().includes(q) ||
        (dish.options || []).some((o) => o.label.toLowerCase().includes(q));
      return catMatch && searchMatch;
    });
  }, [dishes, selectedCategory, searchQuery]);

  const filterTabs: Array<{ id: Category | 'All'; label: string }> = [
    { id: 'All', label: `All (${dishes.length})` },
    ...categories.map((c) => ({
      id: c.name as Category,
      label: c.name,
    })),
  ];

  return (
    <section
      id="menu"
      data-section-bg="canvas"
      className="bg-canvas py-12 md:py-[72px] px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="max-w-2xl mx-auto text-center mb-8">
          <span className="tch-eyebrow text-primary">Our Menu</span>
          <WordRevealHeading
            prefix="Made fresh"
            accent="to order"
            className="mt-2.5"
          />
          <p className="mt-3 text-[16px] sm:text-[17px] text-muted leading-relaxed">
            Choose your preferred variant, inspect any dish in interactive 3D &amp; AR, and add
            straight to your order.
          </p>
        </div>

        {/* Category Filter Chips + Search Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8">
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
            role="tablist"
            aria-label="Filter menu by category"
          >
            {filterTabs.map((tab) => {
              const active = selectedCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectCategory(tab.id)}
                  className={`shrink-0 min-h-[42px] px-4 py-2 rounded-full text-[14px] font-semibold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-ink text-on-dark border-ink'
                      : 'bg-transparent text-ink border-ink/30 hover:border-ink'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dishes or flavours..."
              aria-label="Search menu dishes"
              className="tch-input !min-h-[44px] !pl-10 !pr-4 !rounded-full text-[15px]"
            />
          </div>
        </div>

        {/* Equal-Height 3-Column Menu Grid */}
        {filteredDishes.length === 0 ? (
          <div className="tch-card p-10 text-center">
            <p className="font-serif text-2xl font-semibold text-ink">No matching dishes found</p>
            <p className="mt-2 text-[15px] text-muted">
              Try another search term or switch back to All dishes.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                onSelectCategory('All');
              }}
              className="tch-btn-secondary mt-5"
            >
              Reset filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredDishes.map((dish) => {
              const chosenOption =
                selectedOptions[dish.id] ||
                (dish.options && dish.options.length > 0 ? dish.options[0] : undefined);
              const unitPrice = chosenOption?.price ?? dish.basePrice ?? dish.price;
              const cartKey = getCartItemKey(dish.id, chosenOption?.label);
              const cartEntry = cart.find((c) => c.key === cartKey);
              const isSoldOut = dish.available === false;

              return (
                <article
                  key={dish.id}
                  data-menu-card={dish.id}
                  className={`tch-card tch-card-hover overflow-hidden flex flex-col h-full ${
                    isSoldOut ? 'opacity-65' : ''
                  }`}
                >
                  {/* 4:3 Image Frame */}
                  <div className="relative w-full aspect-[4/3] overflow-hidden border-b border-line bg-sand">
                    <DishImage
                      dishId={dish.id}
                      dishName={dish.name}
                      dish={dish}
                      alt={dish.imageAlt}
                      focalPoint={dish.focalPoint}
                      className="w-full h-full object-cover"
                    />

                    {/* Top Badges: Cream pill with espresso text; Bestseller = --honey fill */}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      {dish.tag && (
                        <span
                          className={`px-2.5 py-1 rounded-full text-[12px] font-semibold ${
                            dish.tag.toLowerCase() === 'bestseller'
                              ? 'bg-honey text-ink'
                              : 'bg-canvas border border-line text-ink'
                          }`}
                        >
                          {dish.tag}
                        </span>
                      )}
                      {isSoldOut && (
                        <span className="px-2.5 py-1 rounded-full bg-danger text-on-primary text-[12px] font-semibold">
                          Sold out
                        </span>
                      )}
                    </div>

                    {/* Rating Pill */}
                    <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-surface/95 border border-line inline-flex items-center gap-1 text-[13px] font-semibold tabular-nums text-ink">
                      <Star className="w-3.5 h-3.5 fill-honey text-honey" />
                      <span>{dish.rating.toFixed(1)}</span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-serif text-[22px] font-semibold text-ink leading-snug">
                          {dish.name}
                        </h3>
                        <VegBadge veg={dish.veg} />
                      </div>

                      <p className="text-[15px] text-muted leading-relaxed line-clamp-2">
                        {dish.description}
                      </p>

                      {/* Variant Selector Chips */}
                      {dish.options && dish.options.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {dish.options.map((opt) => {
                            const active = chosenOption?.label === opt.label;
                            return (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() =>
                                  setSelectedOptions((prev) => ({ ...prev, [dish.id]: opt }))
                                }
                                className={`min-h-[34px] px-3 py-1 rounded-full text-[13px] font-semibold tabular-nums border transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-ink text-on-dark border-ink'
                                    : 'bg-transparent text-ink border-ink/25 hover:border-ink'
                                }`}
                              >
                                {opt.label} · ₹{opt.price}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Price + Actions Footer */}
                    <div className="pt-3 border-t border-line flex items-center justify-between gap-2">
                      <div>
                        <span className="font-num font-bold text-xl text-ink">
                          ₹{unitPrice}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenAR(dish, chosenOption)}
                          className="h-11 px-3.5 rounded-full border-[1.5px] border-ink text-ink hover:bg-ink hover:text-on-dark text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          aria-label={`View ${dish.name} in 3D and AR`}
                        >
                          <Box className="w-4 h-4" />
                          <span>3D</span>
                        </button>

                        {cartEntry ? (
                          <div className="h-11 px-1.5 rounded-full bg-ink text-on-dark inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQuantity(cartKey, cartEntry.quantity - 1)
                              }
                              aria-label={`Decrease quantity of ${dish.name}`}
                              className="w-8 h-8 rounded-full hover:bg-dark-2 flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="font-num font-bold text-sm min-w-[18px] text-center">
                              {cartEntry.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQuantity(cartKey, cartEntry.quantity + 1)
                              }
                              aria-label={`Increase quantity of ${dish.name}`}
                              className="w-8 h-8 rounded-full hover:bg-dark-2 flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isSoldOut}
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              triggerFlyToCart({
                                x: rect.left + rect.width / 2,
                                y: rect.top + rect.height / 2,
                                label: dish.name,
                              });
                              onAddToCart(dish, chosenOption);
                            }}
                            className="tch-btn-primary tch-btn-primary-sm disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
