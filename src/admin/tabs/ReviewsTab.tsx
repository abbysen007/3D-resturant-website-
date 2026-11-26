import React from 'react';
import { Star, Eye, EyeOff } from 'lucide-react';
import { CustomerReview } from '../../types/cafe';

interface ReviewsTabProps {
  reviews: CustomerReview[];
  onToggleVisibility: (id: string) => void;
}

export const ReviewsTab: React.FC<ReviewsTabProps> = ({ reviews, onToggleVisibility }) => {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-serif text-2xl font-bold text-ink">Guest Reviews Moderation</h3>
        <p className="text-xs text-muted mt-0.5">
          Control which guest testimonials appear on the public homepage.
        </p>
      </div>

      {reviews.length === 0 ? (
        <div className="tch-card p-10 text-center text-muted text-sm">No guest reviews yet.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reviews.map((rev) => {
            const isVisible = !rev.hidden;
            return (
              <div
                key={rev.id}
                className={`tch-card p-5 space-y-3 transition-opacity ${
                  isVisible ? '' : 'opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="font-serif text-lg font-bold text-ink">{rev.customerName}</h4>
                    <div className="flex items-center gap-1 mt-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < rev.stars ? 'fill-accent text-accent' : 'text-line'
                          }`}
                        />
                      ))}
                      <span className="text-[11px] font-mono text-muted ml-1.5">
                        {new Date(rev.createdAt).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleVisibility(rev.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono font-bold border cursor-pointer ${
                      isVisible
                        ? 'bg-mint/15 text-mint border-mint/40'
                        : 'bg-surface-2 text-muted border-line'
                    }`}
                  >
                    {isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{isVisible ? 'Visible' : 'Hidden'}</span>
                  </button>
                </div>

                <p className="text-sm text-ink leading-relaxed">&ldquo;{rev.comment}&rdquo;</p>

                {(rev.dishTried || rev.orderId) && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line text-[11px] font-mono text-muted">
                    {rev.dishTried && (
                      <span className="px-2.5 py-0.5 rounded-full bg-surface-2 border border-line text-primary font-semibold">
                        {rev.dishTried}
                      </span>
                    )}
                    {rev.orderId && <span>Order {rev.orderId}</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
