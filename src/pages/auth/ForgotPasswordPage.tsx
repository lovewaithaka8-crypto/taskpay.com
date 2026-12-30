import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Mail, RefreshCw } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  AUTH_EMAIL_COOLDOWN_MS,
  getCooldownRemainingSeconds,
  readCooldownTimestamp,
  writeCooldownTimestamp,
} from '../../lib/authEmailUtils';
import { BrandLogo } from '../../components/BrandLogo';
import { inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from '../../components/UIPrimitives';

export function ForgotPasswordPage() {
  const { sendResetEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    const key = email.trim().toLowerCase() || 'global';
    const tick = () => {
      setCooldown(getCooldownRemainingSeconds(readCooldownTimestamp('reset', key), AUTH_EMAIL_COOLDOWN_MS));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [email]);

  const sendResetRequest = async (targetEmail: string) => {
    const normalized = targetEmail.trim().toLowerCase();
    if (!normalized) {
      setError('Please enter your registered email address.');
      return;
    }
    const remaining = getCooldownRemainingSeconds(
      readCooldownTimestamp('reset', normalized),
      AUTH_EMAIL_COOLDOWN_MS
    );
    if (remaining > 0) {
      setCooldown(remaining);
      return;
    }
    setError('');
    setBusy(true);
    try {
      await sendResetEmail(normalized);
      writeCooldownTimestamp('reset', normalized);
      setCooldown(60);
      setSent(true);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      // Anti-enumeration: never reveal whether an email address is registered
      if (code.includes('auth/user-not-found')) {
        writeCooldownTimestamp('reset', normalized);
        setCooldown(60);
        setSent(true);
      } else if (code.includes('auth/invalid-email')) {
        setError('Please enter a valid email address.');
      } else if (code.includes('auth/too-many-requests')) {
        setError('Too many reset requests. Please wait a few minutes before trying again.');
      } else if (code.includes('auth/network-request-failed')) {
        setError('Network connection failed. Please check your internet connection and try again.');
      } else {
        setError('Unable to process your request right now. Please try again later.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendResetRequest(email);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-14">
      <div className="w-full max-w-md bg-[#0D1726]/95 border border-white/[0.09] rounded-2xl p-8">
        <BrandLogo size="md" />
        <h1 className="text-2xl font-bold text-[#F8FAFC] mt-5 mb-1">Reset Password</h1>
        <p className="text-sm text-[#94A3B8] mb-6 leading-relaxed">
          Enter your registered email address and Firebase Authentication will send you a secure password-reset link.
        </p>

        {sent ? (
          <div className="space-y-5">
            <div className="rounded-xl bg-[#00D98B]/10 border border-[#00D98B]/25 p-4 text-sm text-[#D1FAE5] flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#00D98B] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-[#F8FAFC]">Check your email</p>
                <p className="text-xs leading-relaxed">
                  If an account exists for <strong>{email.trim()}</strong>, a password reset link has been sent. Please check your inbox and spam folder.
                </p>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={busy || cooldown > 0}
              onClick={() => void sendResetRequest(email)}
              className={`${secondaryBtnClass} w-full`}
            >
              <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
              {cooldown > 0 ? `Resend Reset Link in ${cooldown}s` : 'Resend Reset Link'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-200">
                {error}
              </div>
            )}
            <div>
              <label htmlFor="reset-email" className={labelClass}>
                Registered email address
              </label>
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                required
              />
            </div>
            <button type="submit" disabled={busy || cooldown > 0} className={`${primaryBtnClass} w-full`}>
              <Mail className="w-4 h-4" />
              {busy ? 'Sending...' : cooldown > 0 ? `Wait ${cooldown}s` : 'Send Reset Link'}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-[#94A3B8]">
          Remember your password?{' '}
          <Link to="/login" className="text-[#00D98B] font-semibold hover:underline">
            Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
