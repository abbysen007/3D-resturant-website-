/**
 * Admin Authentication & Security Service for Triveni Coffee Houzz
 * Implements SHA-256 hashing via Web Crypto API, brute-force lockout protection,
 * and 24-hour session expiration.
 *
 * Default Credentials (first launch):
 * Admin ID:  triveniadmin
 * Password:  Triveni@2026
 */

const STORAGE_KEYS = {
  CREDENTIALS: 'tch_admin_credentials_v1',
  SESSION: 'tch_admin_session_v1',
  FAILED_ATTEMPTS: 'tch_admin_failed_attempts_v1',
};

const DEFAULT_ADMIN_ID = 'triveniadmin';
// Pre-computed SHA-256 hex digest of 'Triveni@2026'
const DEFAULT_PASSWORD_HASH =
  '487e5b1344a4780d6795cd9bcdbc1ff1769924c098c490c5de5c7e899bf4969c';

const SESSION_DURATION_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30 * 1000; // 30 seconds

export interface AdminCredentials {
  adminId: string;
  passwordHash: string;
}

export interface AdminSession {
  adminId: string;
  loginTime: number;
  expiresAt: number;
}

export interface LockoutState {
  attempts: number;
  lockoutUntil: number | null;
}

/** Hash a string using Web Crypto API SHA-256 */
export async function sha256(message: string): Promise<string> {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Retrieve stored credentials or initialize defaults */
export function getCredentials(): AdminCredentials {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CREDENTIALS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.adminId && parsed.passwordHash) {
        return parsed;
      }
    }
  } catch {
    // Fallback to defaults
  }

  const defaults: AdminCredentials = {
    adminId: DEFAULT_ADMIN_ID,
    passwordHash: DEFAULT_PASSWORD_HASH,
  };
  localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(defaults));
  return defaults;
}

/** Retrieve current brute-force lockout state */
export function getLockoutState(): LockoutState {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.FAILED_ATTEMPTS);
    if (raw) {
      const parsed: LockoutState = JSON.parse(raw);
      if (parsed.lockoutUntil && Date.now() > parsed.lockoutUntil) {
        const reset = { attempts: 0, lockoutUntil: null };
        localStorage.setItem(STORAGE_KEYS.FAILED_ATTEMPTS, JSON.stringify(reset));
        return reset;
      }
      return parsed;
    }
  } catch {
    // Ignore
  }
  return { attempts: 0, lockoutUntil: null };
}

/** Check if currently locked out, returning remaining seconds */
export function getRemainingLockoutSeconds(): number {
  const state = getLockoutState();
  if (!state.lockoutUntil) return 0;
  const diff = state.lockoutUntil - Date.now();
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

/** Attempt admin login */
export async function loginAdmin(
  inputAdminId: string,
  inputPassword: string
): Promise<{ success: boolean; error?: string; lockoutSeconds?: number }> {
  const lockoutRem = getRemainingLockoutSeconds();
  if (lockoutRem > 0) {
    return {
      success: false,
      error: `Too many failed attempts. Locked out for ${lockoutRem}s.`,
      lockoutSeconds: lockoutRem,
    };
  }

  const creds = getCredentials();
  const inputHash = await sha256(inputPassword);

  if (
    inputAdminId.trim().toLowerCase() === creds.adminId.toLowerCase() &&
    inputHash === creds.passwordHash
  ) {
    localStorage.setItem(
      STORAGE_KEYS.FAILED_ATTEMPTS,
      JSON.stringify({ attempts: 0, lockoutUntil: null })
    );

    const session: AdminSession = {
      adminId: creds.adminId,
      loginTime: Date.now(),
      expiresAt: Date.now() + SESSION_DURATION_MS,
    };
    localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(session));

    return { success: true };
  }

  const state = getLockoutState();
  const newAttempts = state.attempts + 1;
  let newLockoutUntil: number | null = null;
  let errorMsg = `Invalid Admin ID or Password. (${
    MAX_FAILED_ATTEMPTS - newAttempts
  } attempts remaining)`;

  if (newAttempts >= MAX_FAILED_ATTEMPTS) {
    newLockoutUntil = Date.now() + LOCKOUT_DURATION_MS;
    errorMsg = `Maximum login attempts exceeded. Account locked for 30 seconds.`;
  }

  localStorage.setItem(
    STORAGE_KEYS.FAILED_ATTEMPTS,
    JSON.stringify({ attempts: newAttempts, lockoutUntil: newLockoutUntil })
  );

  return {
    success: false,
    error: errorMsg,
    lockoutSeconds: newLockoutUntil ? 30 : 0,
  };
}

/** Check if there is an active, valid admin session */
export function isAdminAuthenticated(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SESSION);
    if (!raw) return false;
    const session: AdminSession = JSON.parse(raw);
    if (Date.now() > session.expiresAt) {
      logoutAdmin();
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Get current logged-in session details */
export function getAdminSession(): AdminSession | null {
  if (!isAdminAuthenticated()) return null;
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.SESSION) || 'null');
  } catch {
    return null;
  }
}

/** Terminate session */
export function logoutAdmin(): void {
  localStorage.removeItem(STORAGE_KEYS.SESSION);
}

/** Update admin password (requires verifying current password) */
export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  if (newPassword.length < 8) {
    return { success: false, error: 'New password must be at least 8 characters long.' };
  }

  const creds = getCredentials();
  const currentHash = await sha256(currentPassword);

  if (currentHash !== creds.passwordHash) {
    return { success: false, error: 'Current password is incorrect.' };
  }

  const newHash = await sha256(newPassword);
  const updated: AdminCredentials = {
    ...creds,
    passwordHash: newHash,
  };

  localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(updated));
  return { success: true };
}

/** Update Admin ID (requires verifying current password) */
export async function changeAdminId(
  currentPassword: string,
  newAdminId: string
): Promise<{ success: boolean; error?: string }> {
  const cleanId = newAdminId.trim();
  if (cleanId.length < 4) {
    return { success: false, error: 'Admin ID must be at least 4 characters long.' };
  }

  const creds = getCredentials();
  const currentHash = await sha256(currentPassword);

  if (currentHash !== creds.passwordHash) {
    return { success: false, error: 'Current password is incorrect.' };
  }

  const updated: AdminCredentials = {
    ...creds,
    adminId: cleanId,
  };

  localStorage.setItem(STORAGE_KEYS.CREDENTIALS, JSON.stringify(updated));

  const session = getAdminSession();
  if (session) {
    session.adminId = cleanId;
    localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(session));
  }

  return { success: true };
}

/** Evaluate password strength for Admin Settings UI */
export function evaluatePasswordStrength(password: string): {
  score: number;
  label: string;
} {
  if (!password) return { score: 0, label: 'None' };
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  const labels = ['Weak', 'Fair', 'Good', 'Strong', 'Very Strong'];
  return { score, label: labels[score] };
}
