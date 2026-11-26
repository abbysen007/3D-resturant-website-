import React from 'react';
import { Mail, Download } from 'lucide-react';
import { NewsletterSubscriber } from '../../types/cafe';

interface SubscribersTabProps {
  subscribers: NewsletterSubscriber[];
}

export const SubscribersTab: React.FC<SubscribersTabProps> = ({ subscribers }) => {
  const handleExportCSV = () => {
    const csv = [
      'Email,Subscribed At',
      ...subscribers.map((s) => `"${s.email}","${new Date(s.createdAt).toISOString()}"`),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `triveni-subscribers-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-serif text-2xl font-bold text-ink">Newsletter Subscribers</h3>
          <p className="text-xs text-muted mt-0.5">
            {subscribers.length} {subscribers.length === 1 ? 'subscriber' : 'subscribers'} opted in
            via the cafe footer.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCSV}
          disabled={subscribers.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-bold text-xs uppercase tracking-wider cursor-pointer disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {subscribers.length === 0 ? (
        <div className="tch-card p-10 text-center text-muted text-sm">
          No newsletter subscribers yet.
        </div>
      ) : (
        <div className="tch-card overflow-hidden">
          <div className="divide-y divide-line">
            {subscribers.map((sub) => (
              <div
                key={sub.id}
                className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-surface-2/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-primary/12 text-primary flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-medium text-ink truncate">{sub.email}</span>
                </div>
                <span className="text-xs font-mono text-muted shrink-0">
                  {new Date(sub.createdAt).toLocaleDateString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
