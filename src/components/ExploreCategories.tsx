import React, { useState, useEffect } from 'react';
import { ArrowRight, Box } from 'lucide-react';
import { Category, CategoryInfo, Dish } from '../types/cafe';
import { getCategories, getDishes, subscribeToDataChanges } from '../services/dataService';
import { DishCollage } from './DishImage';
import { WordRevealHeading, SafeReveal } from './MotionPrimitives';

interface ExploreCategoriesProps {
  onSelectCategory: (cat: Category | 'All') => void;
  onExploreAllAR: () => void;
}

export const ExploreCategories: React.FC<ExploreCategoriesProps> = ({
  onSelectCategory,
  onExploreAllAR,
}) => {
  const [categories, setCategories] = useState<CategoryInfo[]>(() => getCategories());
  const [dishes, setDishes] = useState<Dish[]>(() => getDishes());

  useEffect(() => {
    return subscribeToDataChanges(() => {
      setCategories(getCategories());
      setDishes(getDishes());
    });
  }, []);

  const allDishesPreview = [
    dishes.find((d) => d.id === 'naan') || dishes[0],
    dishes.find((d) => d.id === 'cold-coffee-with-ice-cream') || dishes[1],
    dishes.find((d) => d.id === 'coffee-houzz-fresh-fruit-sundae') || dishes[2],
  ].filter(Boolean) as Dish[];

  return (
    <section
      id="categories"
      data-section-bg="sand"
      className="bg-sand py-12 md:py-[72px] px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="max-w-2xl">
            <span className="tch-eyebrow text-primary">Explore by Craving</span>
            <WordRevealHeading
              prefix="Five kitchens,"
              accent="one menu"
              align="left"
              className="mt-2.5"
            />
          </div>

          <button
            type="button"
            onClick={onExploreAllAR}
            className="tch-btn-secondary self-start md:self-auto"
          >
            <Box className="w-4 h-4" />
            <span>Open 3D &amp; AR Studio</span>
          </button>
        </div>

        {/* 6-Card Equal Grid: "All Dishes" (with 3-dish 3D-render collage) + 5 Categories */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* "All Dishes" Card (Phase 1.5 — never empty, shows 3-dish 3D-render collage) */}
          <SafeReveal className="h-full">
            <button
              type="button"
              onClick={() => onSelectCategory('All')}
              className="group tch-card tch-card-hover w-full h-full overflow-hidden text-left flex flex-col cursor-pointer"
            >
              <div className="w-full aspect-[4/3] overflow-hidden border-b border-line">
                <DishCollage dishes={allDishesPreview} variant="card" />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-[22px] font-semibold text-ink">All Dishes</h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-sand border border-line text-[13px] font-semibold tabular-nums text-ink">
                      {dishes.length} items
                    </span>
                  </div>
                  <p className="mt-1.5 text-[15px] text-muted line-clamp-2">
                    Browse our complete menu of tandoor breads, sides, sundaes, shakes, and
                    mocktails.
                  </p>
                </div>
                <span className="tch-btn-ghost text-[14px]">
                  <span>View full menu</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </button>
          </SafeReveal>

          {/* 5 Category Cards — each backed by its own 3-dish 3D-render collage */}
          {categories.map((cat, idx) => {
            const catDishes = dishes.filter(
              (d) => d.category.toLowerCase() === cat.name.toLowerCase()
            );
            return (
              <SafeReveal key={cat.id} delay={(idx + 1) * 0.03} className="h-full">
                <button
                  type="button"
                  onClick={() => onSelectCategory(cat.name as Category)}
                  className="group tch-card tch-card-hover w-full h-full overflow-hidden text-left flex flex-col cursor-pointer"
                >
                  <div className="w-full aspect-[4/3] overflow-hidden border-b border-line">
                    <DishCollage
                      dishes={catDishes.length > 0 ? catDishes : allDishesPreview}
                      variant="card"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-serif text-[22px] font-semibold text-ink">
                          {cat.name}
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full bg-sand border border-line text-[13px] font-semibold tabular-nums text-ink">
                          {catDishes.length} items
                        </span>
                      </div>
                      <p className="mt-1.5 text-[15px] text-muted line-clamp-2">
                        {cat.description}
                      </p>
                    </div>
                    <span className="tch-btn-ghost text-[14px]">
                      <span>Explore {cat.name}</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </button>
              </SafeReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
};
