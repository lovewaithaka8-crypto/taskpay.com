import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { LoginResult, useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { getDefaultLandingRoute } from '../../lib/permissions';
import { ROLE_LABELS } from '../../lib/constants';
import { BrandLogo } from '../../components/BrandLogo';
import {
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

function mapAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : '';
  const combined = `${code} ${msg}`;

  if (combined.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in your Firebase Console. Enable it under Authentication → Sign-in method, or continue with Google below.';
  }
  if (
    combined.includes('auth/invalid-credential') ||
    combined.includes('auth/wrong-password')
  ) {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }
  if (combined.includes('auth/user-not-found')) {
    return 'No account is registered with that email address. Clients can create an account below.';
  }
  if (combined.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (combined.includes('auth/user-disabled')) {
    return 'This account has been deactivated. Please contact support for assistance.';
  }
  if (combined.includes('auth/too-many-requests')) {
    return 'Too many failed sign-in attempts. Please wait a few minutes or reset your password.';
  }
  if (combined.includes('auth/network-request-failed')) {
    return 'Network connection failed. Please check your internet connection and try again.';
  }
  if (combined.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in was cancelled before completion.';
  }
  if (combined.includes('auth/popup-blocked')) {
    return 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.';
  }
  return 'Unable to sign in right now. Please verify your details and try again.';
}

export function LoginPage() {
  const { loginWithEmail, signInWithGoogle, logout, sendVerification } = useAuth();
  const { pushToast, settings } = usePlatform();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [needsVerifyEmail, setNeedsVerifyEmail] = useState(false);

  const handleVerifiedRedirect = async (result: LoginResult) => {
    // Deny suspended, rejected, or restricted accounts with clear recorded reason
    if (result.userDoc.accountStatus === 'suspended') {
      await logout();
      setError(
        'Your account is currently suspended. Contact support if you believe this is an error.'
      );
      return;
    }
    if (result.userDoc.accountStatus === 'rejected') {
      await logout();
      setError(
        result.userDoc.rejectionReason
          ? `Your account application was not approved: ${result.userDoc.rejectionReason}`
          : 'Your account application was not approved. Contact support for more information.'
      );
      return;
    }
    if (result.userDoc.accountStatus === 'restricted') {
      await logout();
      setError(
        result.userDoc.restrictedReason
          ? `Your account is currently restricted: ${result.userDoc.restrictedReason}`
          : 'Your account access is currently restricted. Contact support for review.'
      );
      return;
    }

    // Deny revoked staff accounts from staff access
    if (result.isRevokedStaff) {
      await logout();
      setError(
        'Your staff access has been revoked by the Super Admin. Contact support for assistance.'
      );
      return;
    }

    // Active staff accounts must verify their email before entering staff workspaces
    if (result.staffDoc?.active && !result.emailVerified) {
      setNeedsVerifyEmail(true);
      setError(
        'Please verify your email address before signing into your staff workspace. Check your inbox or click resend below.'
      );
      return;
    }

    const isNonStaffRole =
      result.effectiveRole === 'student' ||
      result.effectiveRole === 'client' ||
      result.effectiveRole === 'worker' ||
      result.effectiveRole === 'agent';

    if (isNonStaffRole && result.needsOnboarding) {
      const safeFrom =
        from &&
        from.startsWith('/') &&
        !from.startsWith('/login') &&
        !from.startsWith('/register') &&
        !from.startsWith('/admin') &&
        !from.startsWith('/staff')
          ? from
          : undefined;
      pushToast('Complete your account verification and onboarding to access your workplace.', 'info');
      navigate('/onboarding', { state: safeFrom ? { from: safeFrom } : undefined, replace: true });
      return;
    }

    const landing = getDefaultLandingRoute(
      result.effectiveRole,
      result.effectivePermissions
    );

    const roleLabel = ROLE_LABELS[result.effectiveRole] || 'Client';
    pushToast(`Signed in as ${roleLabel}.`, 'success');

    // Only honor "from" when it matches the user's verified role boundary
    if (from && from.startsWith('/') && !from.startsWith('/login') && !from.startsWith('/register')) {
      const isRestrictedRoute = from.startsWith('/admin') || from.startsWith('/staff');
      if (isRestrictedRoute && isNonStaffRole) {
        navigate(landing, { replace: true });
        return;
      }
      navigate(from, { replace: true });
      return;
    }

    navigate(landing, { replace: true });
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNeedsVerifyEmail(false);
    setBusy(true);
    try {
      const result = await loginWithEmail(email.trim(), password, rememberMe);
      await handleVerifiedRedirect(result);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setNeedsVerifyEmail(false);
    setBusy(true);
    try {
      const result = await signInWithGoogle(undefined, settings, rememberMe);
      await handleVerifiedRedirect(result);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    try {
      await sendVerification();
      pushToast('Verification email sent. Check your inbox and sign in again once verified.', 'success');
    } catch {
      pushToast('Could not send verification email right now. Please try again shortly.', 'error');
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-14">
      <div className="w-full max-w-md bg-[#0D1726]/95 backdrop-blur-md border border-white/[0.09] rounded-2xl p-8">
        <div className="mb-7">
          <BrandLogo size="md" />
          <h1 className="text-2xl font-bold text-[#F8FAFC] mt-5">
            Sign In to TASKPAY
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1 leading-relaxed">
            Access your Client, Worker, or Agent workplace — your authorized dashboard loads automatically.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-200 leading-relaxed space-y-2">
            <p>{error}</p>
            {needsVerifyEmail && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void handleResendVerification()}
                  className="text-[#38BDF8] font-medium hover:underline cursor-pointer"
                >
                  Resend verification email
                </button>
                <span aria-hidden="true">·</span>
                <Link to="/verify-email" className="text-[#00D98B] font-medium hover:underline">
                  Open Verification Page
                </Link>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className={`${secondaryBtnClass} w-full mb-5`}
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
            />
          </svg>
          Continue with Google
        </button>

        <div className="relative flex items-center justify-center mb-5">
          <div className="border-t border-white/[0.08] w-full" />
          <span className="bg-[#0D1726] px-3 text-xs text-[#64748B] whitespace-nowrap">
            or sign in with email
          </span>
          <div className="border-t border-white/[0.08] w-full" />
        </div>

        <form onSubmit={handleEmailLogin} className="space-y-4">
          <div>
            <label htmlFor="login-email" className={labelClass}>
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className={inputClass}
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-password" className="text-xs font-medium text-[#94A3B8]">
                Password
              </label>
              <Link to="/forgot-password" className="text-xs text-[#38BDF8] hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${inputClass} pr-11`}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#CBD5E1] transition-colors cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[#94A3B8] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="accent-[#00D98B] rounded"
            />
            <span>Remember me on this device</span>
          </label>

          <button type="submit" disabled={busy} className={`${primaryBtnClass} w-full`}>
            {busy ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-white/[0.07] space-y-3 text-center">
          <p className="text-xs text-[#94A3B8]">
            New client?{' '}
            <Link to="/register" className="text-[#00D98B] font-semibold hover:underline">
              Create client account
            </Link>
          </p>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00D98B] shrink-0" />
            <span>Your workspace is assigned automatically after verification.</span>
          </p>
        </div>
      </div>
    </div>
  );
}

