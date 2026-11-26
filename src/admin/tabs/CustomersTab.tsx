import React, { useState } from 'react';
import { Search, Phone, ShoppingBag, Calendar } from 'lucide-react';
import { CustomerSummary } from '../../types/cafe';

interface CustomersTabProps {
  customers: CustomerSummary[];
}

export const CustomersTab: React.FC<CustomersTabProps> = ({ customers }) => {
  const [query, setQuery] = useState('');

  const filtered = customers.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.phone.includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-serif text-2xl font-bold text-ink">Customer Directory</h3>
          <p className="text-xs text-muted mt-0.5">
            Automatically built from completed and active orders.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search name or phone..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface border border-line text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="tch-card p-10 text-center text-muted text-sm">
          No customer profiles found.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((c) => (
            <div key={c.phone} className="tch-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary/12 border border-primary/25 text-primary font-serif font-bold flex items-center justify-center shrink-0">
                    {c.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h4 className="font-serif text-lg font-bold text-ink leading-tight">
                      {c.name}
                    </h4>
                    <div className="flex items-center gap-1 text-xs font-mono text-muted mt-0.5">
                      <Phone className="w-3 h-3 text-primary" />
                      <span>{c.phone}</span>
                    </div>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-primary">
                  ₹{c.totalSpent.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs font-mono text-muted pt-3 border-t border-line">
                <span className="inline-flex items-center gap-1">
                  <ShoppingBag className="w-3.5 h-3.5 text-mint" />
                  {c.orderCount} {c.orderCount === 1 ? 'order' : 'orders'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-sky" />
                  {new Date(c.lastOrderTimestamp).toLocaleDateString('en-IN')}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
