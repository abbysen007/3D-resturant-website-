import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  Volume2,
  VolumeX,
  ExternalLink,
  Power,
  MoreVertical,
} from 'lucide-react';
import { CafeSettings } from '../../types/cafe';
import { AdminTabId } from './AdminSidebar';
import { isChimeMuted, setChimeMuted } from './SoundChime';

interface AdminHeaderProps {
  activeTab: AdminTabId;
  settings: CafeSettings;
  onToggleCafeOpen: () => void;
  onOpenMobileMenu: () => void;
  onExitAdmin: () => void;
}

const TAB_TITLES: Record<AdminTabId, string> = {
  dashboard: 'Overview',
  orders: 'Orders',
  menu: 'Menu & 3D',
  categories: 'Categories',
  reservations: 'Reservations',
  coupons: 'Offers & Coupons',
  customers: 'Guests',
  analytics: 'Analytics',
  reviews: 'Reviews',
  subscribers: 'Newsletter',
  settings: 'Settings',
};

export const AdminHeader: React.FC<AdminHeaderProps> = ({
  activeTab,
  settings,
  onToggleCafeOpen,
  onOpenMobileMenu,
  onExitAdmin,
}) => {
  const [muted, setMuted] = useState(() => isChimeMuted());
  const [actionsOpen, setActionsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setActionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setChimeMuted(next);
  };

  return (
    <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-xl border-b border-line px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden w-11 h-11 rounded-xl bg-surface-2 border border-line text-ink flex items-center justify-center cursor-pointer shrink-0"
          aria-label="Open navigation sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="font-serif text-xl sm:text-2xl font-bold text-ink leading-tight">
            {TAB_TITLES[activeTab]}
          </h1>
          <p className="text-xs font-mono text-muted uppercase tracking-wider hidden sm:block truncate">
            {settings.cafeName} · Admin
          </p>
        </div>
      </div>

      {/* Desktop Controls */}
      <div className="hidden sm:flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onToggleCafeOpen}
          className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
            settings.isOpen
              ? 'bg-mint/12 text-mint border-mint/35'
              : 'bg-accent-soft text-ink border-accent'
          }`}
          title="Toggle live customer ordering"
        >
          <Power className="w-3.5 h-3.5" />
          <span>{settings.isOpen ? 'Cafe Open' : 'Cafe Paused'}</span>
        </button>

        <button
          type="button"
          onClick={handleToggleMute}
          className="w-10 h-10 rounded-full bg-surface-2 border border-line text-primary hover:border-primary flex items-center justify-center transition-colors cursor-pointer"
          title={muted ? 'Unmute order chime' : 'Mute order chime'}
          aria-label={muted ? 'Unmute order chime' : 'Mute order chime'}
        >
          {muted ? <VolumeX className="w-4 h-4 text-muted" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onExitAdmin}
          className="min-h-[40px] px-4 py-1.5 rounded-full border-2 border-primary text-primary hover:bg-primary hover:text-on-primary text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>View Site</span>
        </button>
      </div>

      {/* Mobile Collapsed Actions Menu */}
      <div ref={menuRef} className="relative sm:hidden shrink-0">
        <button
          type="button"
          onClick={() => setActionsOpen((prev) => !prev)}
          className="w-11 h-11 rounded-xl bg-surface-2 border border-line text-primary flex items-center justify-center cursor-pointer"
          aria-label="Admin quick actions"
          aria-expanded={actionsOpen}
        >
          <MoreVertical className="w-5 h-5" />
        </button>

        {actionsOpen && (
          <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-surface border border-line shadow-2xl p-2 space-y-1 z-50">
            <button
              type="button"
              onClick={() => {
                onToggleCafeOpen();
                setActionsOpen(false);
              }}
              className={`w-full min-h-[44px] px-3 rounded-xl text-xs font-bold uppercase flex items-center gap-2.5 cursor-pointer ${
                settings.isOpen ? 'text-mint hover:bg-mint/10' : 'text-primary hover:bg-primary-soft'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>{settings.isOpen ? 'Cafe Open (Pause)' : 'Cafe Paused (Open)'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                handleToggleMute();
                setActionsOpen(false);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl text-xs font-semibold text-ink hover:bg-surface-2 flex items-center gap-2.5 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-muted" /> : <Volume2 className="w-4 h-4 text-primary" />}
              <span>{muted ? 'Unmute Order Chime' : 'Mute Order Chime'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActionsOpen(false);
                onExitAdmin();
              }}
              className="w-full min-h-[44px] px-3 rounded-xl text-xs font-bold text-primary hover:bg-primary-soft flex items-center gap-2.5 cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
              <span>View Public Site</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
