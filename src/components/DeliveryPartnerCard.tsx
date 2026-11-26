import React from 'react';
import { Phone, MessageCircle, Star, Bike } from 'lucide-react';
import { DeliveryPartner } from '../types/cafe';
import { getSettings } from '../services/dataService';

interface DeliveryPartnerCardProps {
  partner: DeliveryPartner;
  orderId: string;
}

export const DeliveryPartnerCard: React.FC<DeliveryPartnerCardProps> = ({
  partner,
  orderId,
}) => {
  const settings = getSettings();
  const cleanPhone = partner.phone.replace(/[^0-9]/g, '');

  return (
    <div className="tch-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-primary-soft border border-primary/25 text-primary font-mono font-bold text-base flex items-center justify-center shrink-0">
          {partner.avatar}
        </div>
        <div>
          <span className="block font-mono text-[10px] uppercase tracking-[0.18em] text-primary font-bold">
            Delivery Partner
          </span>
          <h4 className="font-serif text-xl font-bold text-ink leading-snug">{partner.name}</h4>
          <div className="flex items-center gap-2 text-xs text-muted font-mono mt-0.5">
            <Bike className="w-3.5 h-3.5 text-sky" />
            <span>{partner.vehicle}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-0.5 text-ink font-bold">
              <Star className="w-3 h-3 text-accent fill-accent" />
              {partner.rating}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <a
          href={`tel:${partner.phone}`}
          className="min-h-[42px] px-4 py-2 rounded-full border-2 border-primary text-primary hover:bg-primary hover:text-on-primary text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors"
        >
          <Phone className="w-3.5 h-3.5" />
          <span>Call</span>
        </a>
        <a
          href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
            `Hello ${partner.name}, checking on my ${settings.cafeName} Order ${orderId}.`
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[42px] px-4 py-2 rounded-full bg-mint hover:opacity-95 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-opacity"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          <span>WhatsApp</span>
        </a>
      </div>
    </div>
  );
};
