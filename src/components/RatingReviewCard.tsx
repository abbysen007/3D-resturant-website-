import React, { useState } from 'react';
import { Star, CheckCircle2 } from 'lucide-react';
import { OrderRecord } from '../types/cafe';
import { saveOrderRating } from '../services/orderService';
import { getSettings } from '../services/dataService';

interface RatingReviewCardProps {
  order: OrderRecord;
  onRated: (updated: OrderRecord) => void;
}

export const RatingReviewCard: React.FC<RatingReviewCardProps> = ({ order, onRated }) => {
  const settings = getSettings();
  const [stars, setStars] = useState(5);
  const [hoverStars, setHoverStars] = useState<number | null>(null);
  const [comment, setComment] = useState('');

  if (order.rating) {
    return (
      <div className="tch-card p-6 text-center space-y-2.5 border-mint/40">
        <div className="w-11 h-11 mx-auto rounded-full bg-mint/12 border border-mint/35 flex items-center justify-center text-mint">
          <CheckCircle2 className="w-5 h-5" />
        </div>
        <h3 className="font-serif text-2xl font-bold text-ink">Thank You for Your Review!</h3>
        <div className="flex items-center justify-center gap-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={`w-4 h-4 ${
                i < order.rating!.stars ? 'text-accent fill-accent' : 'text-line'
              }`}
            />
          ))}
        </div>
        {order.rating.comment && (
          <p className="text-xs text-muted italic">&ldquo;{order.rating.comment}&rdquo;</p>
        )}
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = saveOrderRating(order.id, {
      stars,
      comment: comment.trim(),
      submittedAt: Date.now(),
    });
    if (updated) onRated(updated);
  };

  return (
    <form onSubmit={handleSubmit} className="tch-card p-6 space-y-4">
      <div>
        <h3 className="font-serif text-2xl font-bold text-ink">
          Rate Your {settings.cafeName} Experience
        </h3>
        <p className="text-xs text-muted mt-0.5">
          How were your dishes and drinks from Order {order.id}?
        </p>
      </div>

      <div className="flex items-center gap-2">
        {[1, 2, 3, 4, 5].map((val) => {
          const active = val <= (hoverStars ?? stars);
          return (
            <button
              key={val}
              type="button"
              onMouseEnter={() => setHoverStars(val)}
              onMouseLeave={() => setHoverStars(null)}
              onClick={() => setStars(val)}
              className="p-1 cursor-pointer transition-transform hover:scale-110"
              aria-label={`Rate ${val} stars`}
            >
              <Star
                className={`w-7 h-7 ${
                  active ? 'text-accent fill-accent' : 'text-muted/30'
                }`}
              />
            </button>
          );
        })}
      </div>

      <textarea
        rows={2}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Share a quick note about your favourite dish..."
        className="w-full px-4 py-3 rounded-xl bg-surface-2 border border-line text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-primary"
      />

      <button
        type="submit"
        className="min-h-[46px] px-6 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider cursor-pointer shadow-md transition-colors"
      >
        Submit Review
      </button>
    </form>
  );
};
