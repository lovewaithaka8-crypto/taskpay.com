import type { ActionCodeSettings } from 'firebase/auth';

declare const __APP_BASE_URL__: string | undefined;

export const DEFAULT_VERCEL_APP_BASE_URL = 'https://taskpaycom.vercel.app';
export const AUTH_EMAIL_COOLDOWN_SECONDS = 60;
export const AUTH_EMAIL_COOLDOWN_MS = AUTH_EMAIL_COOLDOWN_SECONDS * 1000;

/**
 * Returns true if the URL points to a temporary Google AI Studio preview host
 * or local dev origin that must not be embedded into production auth email links.
 */
export function isTemporaryPreviewOrigin(url?: string): boolean {
  const raw = (url || '').trim().toLowerCase();
  if (!raw) return false;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return (
      host.endsWith('.run.app') ||
      host.startsWith('ais-dev-') ||
      host.startsWith('ais-pre-') ||
      host === 'localhost' ||
      host === '127.0.0.1'
    );
  } catch {
    return false;
  }
}

export function getHostnameFromUrl(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return 'taskpaycom.vercel.app';
  }
}

/**
 * Resolves the production application base URL without requiring a custom domain.
 * Priority:
 * 1. APP_BASE_URL (or VITE_APP_BASE_URL) when valid and not a temporary preview URL
 * 2. Current window.location.origin when valid and not a temporary preview URL
 * 3. Existing Vercel production URL (https://taskpaycom.vercel.app)
 */
export function resolveAppOrigin(envAppBaseUrl?: string, windowOrigin?: string): string {
  const cleanedEnv = (envAppBaseUrl || '').trim().replace(/\/+$/, '');
  if (cleanedEnv && /^https?:\/\//i.test(cleanedEnv) && !isTemporaryPreviewOrigin(cleanedEnv)) {
    return cleanedEnv;
  }
  const cleanedWin = (windowOrigin || '').trim().replace(/\/+$/, '');
  if (cleanedWin && /^https?:\/\//i.test(cleanedWin) && !isTemporaryPreviewOrigin(cleanedWin)) {
    return cleanedWin;
  }
  return DEFAULT_VERCEL_APP_BASE_URL;
}

export function getAuthActionUrl(
  path: string,
  envAppBaseUrl?: string,
  windowOrigin?: string
): string {
  const origin = resolveAppOrigin(envAppBaseUrl, windowOrigin);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${origin}${normalizedPath}`;
}

export function buildVerificationActionSettings(
  envAppBaseUrl?: string,
  windowOrigin?: string
): ActionCodeSettings {
  return {
    url: getAuthActionUrl('/verify-email', envAppBaseUrl, windowOrigin),
    handleCodeInApp: true,
  };
}

export function buildPasswordResetActionSettings(
  envAppBaseUrl?: string,
  windowOrigin?: string
): ActionCodeSettings {
  return {
    url: getAuthActionUrl('/login', envAppBaseUrl, windowOrigin),
    handleCodeInApp: false,
  };
}

export function getCooldownRemainingSeconds(
  lastSentTimestampMs: number | null | undefined,
  cooldownMs: number = AUTH_EMAIL_COOLDOWN_MS,
  nowMs: number = Date.now()
): number {
  if (!lastSentTimestampMs || lastSentTimestampMs <= 0) return 0;
  const elapsed = nowMs - lastSentTimestampMs;
  if (elapsed >= cooldownMs) return 0;
  return Math.ceil((cooldownMs - elapsed) / 1000);
}

export function validateNewPassword(
  password: string,
  confirmPassword: string
): { valid: boolean; error?: string } {
  if (password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return { valid: false, error: 'Password must include at least one letter and one number.' };
  }
  if (password !== confirmPassword) {
    return { valid: false, error: 'Passwords do not match.' };
  }
  return { valid: true };
}

export function mapFirebaseActionError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : '';
  const combined = `${code} ${msg}`;

  if (combined.includes('auth/expired-action-code')) {
    return 'This verification link has expired. Please request a fresh email link and try again.';
  }
  if (combined.includes('auth/invalid-action-code')) {
    return 'This link is invalid or has already been used. Please request a new link.';
  }
  if (combined.includes('auth/user-disabled')) {
    return 'This account has been disabled. Please contact TASKPAY support.';
  }
  if (combined.includes('auth/user-not-found')) {
    return 'We could not find an account matching this link.';
  }
  if (combined.includes('auth/weak-password')) {
    return 'Please choose a stronger password (at least 8 characters with letters and numbers).';
  }
  if (combined.includes('auth/too-many-requests')) {
    return 'Too many requests. Please wait a few minutes before trying again.';
  }
  if (combined.includes('auth/network-request-failed')) {
    return 'Network connection failed. Please check your internet connection and try again.';
  }
  if (combined.includes('auth/unauthorized-continue-uri') || combined.includes('auth/invalid-continue-uri')) {
    const host = getHostnameFromUrl(resolveAppOrigin(readRuntimeEnvSiteUrl()));
    return `Hostname "${host}" is not yet authorized in Firebase Authentication. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  return 'Unable to complete this action right now. Please request a new link and try again.';
}

/**
 * Reads APP_BASE_URL (exposed at build time via Vite define) or VITE_APP_BASE_URL.
 * Never falls back to a temporary preview URL.
 */
export function readRuntimeEnvSiteUrl(): string {
  try {
    if (typeof __APP_BASE_URL__ !== 'undefined' && __APP_BASE_URL__) {
      return String(__APP_BASE_URL__);
    }
  } catch {
    // Non-Vite runtime (e.g., tsx unit tests)
  }
  try {
    const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
    return String(metaEnv?.VITE_APP_BASE_URL || metaEnv?.VITE_PUBLIC_SITE_URL || '');
  } catch {
    return '';
  }
}

export function getStoredCooldownKey(kind: 'verify' | 'reset', identifier: string): string {
  return `tp_auth_cooldown_${kind}_${identifier.trim().toLowerCase().slice(0, 80)}`;
}

export function readCooldownTimestamp(kind: 'verify' | 'reset', identifier: string): number {
  try {
    const raw = window.localStorage.getItem(getStoredCooldownKey(kind, identifier));
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export function writeCooldownTimestamp(kind: 'verify' | 'reset', identifier: string, nowMs: number = Date.now()): void {
  try {
    window.localStorage.setItem(getStoredCooldownKey(kind, identifier), String(nowMs));
  } catch {
    // Non-blocking storage fallback
  }
}
