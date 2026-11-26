import React, { useState, useEffect } from 'react';
import { Lock, User, Eye, EyeOff, ShieldCheck, AlertTriangle, ArrowLeft } from 'lucide-react';
import { loginAdmin, getRemainingLockoutSeconds } from '../services/authService';
import { BrandLockup } from '../components/Ornaments';

interface AdminLoginViewProps {
  onLoginSuccess: () => void;
  onExit: () => void;
}

export const AdminLoginView: React.FC<AdminLoginViewProps> = ({
  onLoginSuccess,
  onExit,
}) => {
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState(() => getRemainingLockoutSeconds());

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const t = window.setInterval(() => {
      setLockoutSeconds(getRemainingLockoutSeconds());
    }, 1000);
    return () => window.clearInterval(t);
  }, [lockoutSeconds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginAdmin(adminId, password);
      if (res.success) {
        onLoginSuccess();
      } else {
        setError(res.error || 'Authentication failed.');
        if (res.lockoutSeconds) setLockoutSeconds(res.lockoutSeconds);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div className="relative w-full max-w-md tch-card px-7 py-8 sm:px-10 sm:py-10 space-y-6">
        <div className="text-center space-y-3 pt-1">
          <div className="flex justify-center">
            <BrandLockup />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-soft border border-primary/25 text-xs font-mono uppercase tracking-widest text-primary font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Owner Command Portal</span>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-2xl bg-danger/10 border border-danger/35 text-xs text-danger font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Admin ID</label>
            <div className="relative">
              <User className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                autoComplete="username"
                value={adminId}
                onChange={(e) => setAdminId(e.target.value)}
                placeholder="Enter Admin ID"
                className="w-full min-h-[48px] pl-10 pr-4 py-3 rounded-xl bg-surface-2 border border-line text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter Password"
                className="w-full min-h-[48px] pl-10 pr-11 py-3 rounded-xl bg-surface-2 border border-line text-base text-ink placeholder:text-muted/65 focus:outline-none focus:border-primary"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-muted hover:text-primary cursor-pointer"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || lockoutSeconds > 0}
            className="w-full min-h-[52px] py-3.5 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-45 text-on-primary font-bold text-xs uppercase tracking-wider shadow-lg transition-all cursor-pointer"
          >
            {lockoutSeconds > 0
              ? `Locked (${lockoutSeconds}s)`
              : loading
              ? 'Verifying...'
              : 'Sign In to Portal'}
          </button>
        </form>

        <div className="pt-3 pb-1 border-t border-line flex items-center justify-center text-xs text-muted">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full hover:text-primary transition-colors cursor-pointer font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Cafe</span>
          </button>
        </div>
      </div>
    </div>
  );
};
