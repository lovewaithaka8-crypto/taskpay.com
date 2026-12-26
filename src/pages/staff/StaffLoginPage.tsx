import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { LoginResult, useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { getDefaultLandingRoute } from '../../lib/permissions';
import { ROLE_LABELS } from '../../lib/constants';
import { BrandLogo } from '../../components/BrandLogo';
import { AtmosphereBackground } from '../../components/AtmosphereBackground';
import {
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

function mapStaffAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : '';
  const combined = `${code} ${msg}`;

  if (combined.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in Firebase Console. Enable it under Authentication → Sign-in method, or sign in with Google below.';
  }
  if (
    combined.includes('auth/invalid-credential') ||
    combined.includes('auth/wrong-password')
  ) {
    return 'Incorrect email or password. Please verify your staff credentials.';
  }
  if (combined.includes('auth/user-not-found')) {
    return 'No staff account was found with that email address. Staff accounts require an invitation from the Super Admin.';
  }
  if (combined.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (combined.includes('auth/user-disabled')) {
    return 'This account has been deactivated. Contact the Super Admin.';
  }
  if (combined.includes('auth/too-many-requests')) {
    return 'Too many failed attempts. Please wait a few minutes and try again.';
  }
  if (combined.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in was cancelled before completion.';
  }
  return 'Unable to sign in right now. Verify your credentials and try again.';
}

export function StaffLoginPage() {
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

  const handleVerifiedStaffEntry = async (result: LoginResult) => {
    if (result.userDoc.accountStatus === 'suspended') {
      await logout();
      setError('This staff account is currently suspended. Contact the Super Admin.');
      return;
    }

    if (result.isRevokedStaff) {
      await logout();
      setError('Your staff access has been revoked by the Super Admin.');
      return;
    }

    if (result.staffDoc?.active && !result.emailVerified) {
      setNeedsVerifyEmail(true);
      setError(
        'Please verify your email address before entering your staff workplace. Check your inbox or click resend below.'
      );
      return;
    }

    // Strictly reject non-staff student accounts on the dedicated Staff Portal login
    if (result.effectiveRole === 'student') {
      await logout();
      setError(
        'This portal is restricted to invited TASKPAY.COM staff and administrators. Students should sign in at the Student Portal.'
      );
      return;
    }

    const landing = getDefaultLandingRoute(
      result.effectiveRole,
      result.effectivePermissions
    );

    pushToast(`Welcome back — ${ROLE_LABELS[result.effectiveRole]}.`, 'success');

    if (
      from &&
      (from.startsWith('/staff') || from.startsWith('/admin')) &&
      !from.startsWith('/staff/login') &&
      !from.startsWith('/staff-invitation')
    ) {
      navigate(from, { replace: true });
      return;
    }

    navigate(landing, { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNeedsVerifyEmail(false);
    setBusy(true);
    try {
      const result = await loginWithEmail(email.trim(), password, rememberMe);
      await handleVerifiedStaffEntry(result);
    } catch (err) {
      setError(mapStaffAuthError(err));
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
      await handleVerifiedStaffEntry(result);
    } catch (err) {
      setError(mapStaffAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    try {
      await sendVerification();
      pushToast('Verification email sent. Verify your inbox and sign in again.', 'success');
    } catch {
      pushToast('Could not send verification email right now.', 'error');
    }
  };

  return (
    <div className="min-h-screen relative bg-[#050A12] text-[#F8FAFC] flex items-center justify-center px-4 py-12 overflow-x-clip">
      <AtmosphereBackground />

      <div className="relative z-10 w-full max-w-md glass-panel rounded-2xl p-8">
        <div className="mb-7">
          <div className="flex items-center justify-between gap-3">
            <BrandLogo size="md" />
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#38BDF8]">
              <Lock className="w-3.5 h-3.5" />
              STAFF PORTAL
            </span>
          </div>
          <h1 className="text-2xl font-bold text-[#F8FAFC] mt-6">
            Staff & Administrator Sign In
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1.5 leading-relaxed">
            Authorized access for invited TASKPAY.COM team members. Your assigned workplace loads automatically after verification.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-200 leading-relaxed space-y-2">
            <p>{error}</p>
            {needsVerifyEmail && (
              <button
                type="button"
                onClick={() => void handleResend()}
                className="text-[#38BDF8] font-medium hover:underline cursor-pointer"
              >
                Resend verification email
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleGoogle()}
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
          <span className="px-3 text-xs text-[#64748B] whitespace-nowrap">or use staff email</span>
          <div className="border-t border-white/[0.08] w-full" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="staff-email" className={labelClass}>
              Work Email Address
            </label>
            <input
              id="staff-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@taskpay.com"
              className={inputClass}
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="staff-password" className="text-xs font-medium text-[#94A3B8]">
                Password
              </label>
              <Link to="/forgot-password" className="text-xs text-[#38BDF8] hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="staff-password"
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
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#CBD5E1] cursor-pointer"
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
            <span>Keep me signed in on this device</span>
          </label>

          <button type="submit" disabled={busy} className={`${primaryBtnClass} w-full`}>
            {busy ? 'Verifying credentials...' : 'Sign In to Staff Portal'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-white/[0.08] space-y-2.5 text-center">
          <p className="text-xs text-[#94A3B8]">
            New staff onboarding is strictly by authorized invitation link only.
          </p>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00D98B] shrink-0" />
            <span>Role and permissions are verified from the database.</span>
          </p>
        </div>
      </div>
    </div>
  );
}
