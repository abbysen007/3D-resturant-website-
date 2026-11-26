import React, { useState } from 'react';
import { Plus, Edit3, Trash2, X, Check } from 'lucide-react';
import { CategoryInfo, Dish } from '../../types/cafe';
import { DishImage } from '../../components/DishImage';

interface CategoriesTabProps {
  categories: CategoryInfo[];
  dishes: Dish[];
  onSaveCategory: (cat: CategoryInfo) => void;
  onDeleteCategory: (id: string) => void;
}

export const CategoriesTab: React.FC<CategoriesTabProps> = ({
  categories,
  dishes,
  onSaveCategory,
  onDeleteCategory,
}) => {
  const [editing, setEditing] = useState<CategoryInfo | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState<Partial<CategoryInfo>>({});

  const handleOpenAdd = () => {
    setEditing(null);
    setFormData({
      name: '',
      subtitle: '',
      description: '',
      image: '',
      icon: 'Coffee',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (cat: CategoryInfo) => {
    setEditing(cat);
    setFormData({ ...cat });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) return;
    const cat: CategoryInfo = {
      id: editing?.id || formData.name.trim(),
      name: formData.name.trim(),
      subtitle: formData.subtitle?.trim() || undefined,
      description: formData.description || '',
      count: dishes.filter((d) => d.category === (editing?.id || formData.name?.trim())).length,
      image: (formData.image || '').trim(),
      icon: formData.icon || 'Coffee',
    };
    onSaveCategory(cat);
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="font-serif text-2xl font-bold text-ink">Menu Categories</h3>
          <p className="text-xs text-muted mt-0.5">
            Organize sections shown in the Explore Categories carousel and menu tabs.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider cursor-pointer shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Add Category</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {categories.map((cat) => {
          const catDishes = dishes.filter((d) => d.category === cat.id);
          const liveCount = catDishes.length;
          const leadDish = catDishes[0];
          return (
            <div key={cat.id} className="tch-card overflow-hidden flex flex-col">
              <div className="h-36 relative overflow-hidden bg-sand">
                {leadDish ? (
                  <DishImage
                    dishId={leadDish.id}
                    dishSlug={leadDish.slug}
                    dishName={leadDish.name}
                    category={leadDish.category}
                    src={cat.image || leadDish.image}
                    alt={cat.name}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-muted">
                    {cat.name}
                  </div>
                )}
                <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-surface/95 text-primary font-mono text-[11px] font-bold border border-line shadow-sm">
                  {liveCount} {liveCount === 1 ? 'dish' : 'dishes'}
                </span>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <h4 className="font-serif text-xl font-bold text-ink">{cat.name}</h4>
                  {cat.subtitle && (
                    <p className="text-[11px] font-mono uppercase tracking-wider text-primary mt-0.5">
                      {cat.subtitle}
                    </p>
                  )}
                  <p className="text-xs text-muted mt-1.5 leading-relaxed">{cat.description}</p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-line">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(cat)}
                    className="flex-1 py-2 rounded-xl bg-surface-2 border border-line text-ink hover:border-primary hover:text-primary font-mono text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCategory(cat.id)}
                    className="p-2 rounded-xl border border-danger/35 text-danger hover:bg-danger/10 cursor-pointer"
                    aria-label={`Delete ${cat.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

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
                {editing ? 'Edit Category' : 'Add Category'}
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
                <label className="block text-muted uppercase font-bold mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name || ''}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink"
                />
              </div>

              <div>
                <label className="block text-muted uppercase font-bold mb-1">
                  Subtitle (Optional)
                </label>
                <input
                  type="text"
                  value={formData.subtitle || ''}
                  onChange={(e) => setFormData({ ...formData, subtitle: e.target.value })}
                  placeholder="e.g. Non-Alcoholic Cocktails"
                  className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink"
                />
              </div>

              <div>
                <label className="block text-muted uppercase font-bold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={formData.description || ''}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink"
                />
              </div>

              <div>
                <label className="block text-muted uppercase font-bold mb-1">
                  Optional Custom Cover Path (leave blank for 3D render)
                </label>
                <input
                  type="text"
                  value={formData.image || ''}
                  onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                  placeholder="/dishes/category-cover.webp"
                  className="w-full p-2.5 rounded-xl bg-surface-2 border border-line text-ink"
                />
              </div>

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
                  <span>Save</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
