import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { BrandLogo } from '../../components/BrandLogo';
import { inputClass, labelClass, primaryBtnClass } from '../../components/UIPrimitives';

export function ForgotPasswordPage() {
  const { sendResetEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await sendResetEmail(email.trim());
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-14">
      <div className="w-full max-w-md bg-[#0D1726] border border-white/[0.09] rounded-2xl p-8">
        <BrandLogo size="md" />
        <h1 className="text-2xl font-bold text-[#F8FAFC] mt-5 mb-1">Reset Password</h1>
        <p className="text-sm text-[#94A3B8] mb-6">
          Enter your registered email address to receive a secure password reset link.
        </p>

        {sent ? (
          <div className="rounded-xl bg-[#00D98B]/10 border border-[#00D98B]/25 p-4 text-sm text-[#D1FAE5] mb-5">
            If an account exists for <strong>{email}</strong>, a password reset link has been sent.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-200">
                {error}
              </div>
            )}
            <div>
              <label className={labelClass}>Email address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                required
              />
            </div>
            <button type="submit" disabled={busy} className={`${primaryBtnClass} w-full`}>
              {busy ? 'Sending...' : 'Send Reset Link'}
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
