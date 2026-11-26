import React from 'react';
import {
  Calendar,
  Clock,
  Users,
  Phone,
  CheckCircle2,
  XCircle,
  Trash2,
  MessageCircle,
  Armchair,
} from 'lucide-react';
import { AdminReservation, CafeSettings } from '../../types/cafe';

interface ReservationsTabProps {
  reservations: AdminReservation[];
  onUpdateStatus: (id: string, status: AdminReservation['status']) => void;
  onDeleteReservation: (id: string) => void;
  settings: CafeSettings;
}

export const ReservationsTab: React.FC<ReservationsTabProps> = ({
  reservations,
  onUpdateStatus,
  onDeleteReservation,
  settings,
}) => {
  const getBadge = (status: AdminReservation['status']) => {
    switch (status) {
      case 'confirmed':
        return 'bg-mint/15 text-mint border-mint/40';
      case 'seated':
        return 'bg-sky/15 text-sky border-sky/40';
      case 'declined':
        return 'bg-danger/12 text-danger border-danger/35';
      default:
        return 'bg-accent/25 text-ink border-accent/60';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-serif text-2xl font-bold text-ink">Table Reservations</h3>
        <p className="text-xs text-muted mt-0.5">
          Confirm, seat, or message guests directly via WhatsApp.
        </p>
      </div>

      {reservations.length === 0 ? (
        <div className="tch-card p-10 text-center text-muted text-sm">
          No table reservations yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {reservations.map((res) => {
            const digits = res.phone.replace(/\D/g, '');
            const waText = encodeURIComponent(
              `Hello ${res.name}, your table at ${settings.cafeName} for ${res.guests} guests on ${res.date} at ${res.time} (${res.seating}) is confirmed! Address: ${settings.address}`
            );
            const waUrl = digits ? `https://wa.me/${digits}?text=${waText}` : '#';

            return (
              <div key={res.id} className="tch-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-line">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-serif text-xl font-bold text-ink">{res.name}</h4>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border ${getBadge(
                          res.status
                        )}`}
                      >
                        {res.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-mono text-muted mt-1">
                      <Phone className="w-3.5 h-3.5 text-primary" />
                      <span>{res.phone}</span>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-muted">{res.id}</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                  <div className="p-2.5 rounded-xl bg-surface-2 border border-line">
                    <div className="text-[10px] text-muted uppercase flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-primary" /> Date
                    </div>
                    <div className="font-bold text-ink mt-0.5">{res.date}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface-2 border border-line">
                    <div className="text-[10px] text-muted uppercase flex items-center gap-1">
                      <Clock className="w-3 h-3 text-primary" /> Time
                    </div>
                    <div className="font-bold text-ink mt-0.5">{res.time}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface-2 border border-line">
                    <div className="text-[10px] text-muted uppercase flex items-center gap-1">
                      <Users className="w-3 h-3 text-primary" /> Guests
                    </div>
                    <div className="font-bold text-ink mt-0.5">{res.guests}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-surface-2 border border-line">
                    <div className="text-[10px] text-muted uppercase flex items-center gap-1">
                      <Armchair className="w-3 h-3 text-primary" /> Seating
                    </div>
                    <div className="font-bold text-ink mt-0.5 truncate">{res.seating}</div>
                  </div>
                </div>

                {res.specialRequests && (
                  <div className="text-xs text-muted">
                    Special requests:{' '}
                    <span className="text-ink font-medium">{res.specialRequests}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {res.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(res.id, 'confirmed')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-mint text-white font-bold text-xs cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Confirm</span>
                      </button>
                    )}
                    {res.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(res.id, 'seated')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-sky text-white font-bold text-xs cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Seated</span>
                      </button>
                    )}
                    {res.status !== 'declined' && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(res.id, 'declined')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-danger/35 text-danger hover:bg-danger/10 text-xs font-mono cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Decline</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {digits && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-mint/12 border border-mint/40 text-mint hover:bg-mint hover:text-white text-xs font-mono font-bold transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteReservation(res.id)}
                      className="p-2 rounded-xl border border-danger/30 text-danger hover:bg-danger/10 cursor-pointer"
                      aria-label="Delete reservation"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
