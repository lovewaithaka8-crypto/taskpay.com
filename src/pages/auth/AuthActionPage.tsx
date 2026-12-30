import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  applyActionCode,
  confirmPasswordReset,
  reload,
  verifyPasswordResetCode,
} from 'firebase/auth';
import { CheckCircle2, Eye, EyeOff, KeyRound, RefreshCw, XCircle } from 'lucide-react';
import { auth } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { mapFirebaseActionError, validateNewPassword } from '../../lib/authEmailUtils';
import { BrandLogo } from '../../components/BrandLogo';
import { inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from '../../components/UIPrimitives';

export function AuthActionPage() {
  const { firebaseUser, effectiveRole, refreshAuthProfile } = useAuth();
  const [params] = useSearchParams();
  const mode = params.get('mode') || '';
  const oobCode = params.get('oobCode') || '';

  const startedRef = useRef(false);
  const [phase, setPhase] = useState<'loading' | 'reset_form' | 'success' | 'error'>('loading');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    if (!oobCode || !mode) {
      setPhase('error');
      setMessage('This action link is missing required verification details. Please request a fresh email link.');
      return;
    }

    (async () => {
      try {
        if (mode === 'verifyEmail') {
          await applyActionCode(auth, oobCode);
          if (auth.currentUser) {
            await reload(auth.currentUser);
            await refreshAuthProfile();
          }
          setPhase('success');
          setMessage('Your email address has been successfully verified through Firebase Authentication.');
        } else if (mode === 'resetPassword') {
          const verifiedEmail = await verifyPasswordResetCode(auth, oobCode);
          setEmail(verifiedEmail);
          setPhase('reset_form');
        } else {
          setPhase('error');
          setMessage('Unsupported authentication action link. Please request a new link from the login page.');
        }
      } catch (err) {
        setPhase('error');
        setMessage(mapFirebaseActionError(err));
      }
    })();
  }, [mode, oobCode, refreshAuthProfile]);

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const check = validateNewPassword(newPassword, confirmPassword);
    if (!check.valid) {
      setFormError(check.error || 'Please enter a valid password.');
      return;
    }
    setSubmitting(true);
    try {
      await confirmPasswordReset(auth, oobCode, newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setPhase('success');
      setMessage('Your password has been updated securely. You can now sign in with your new password.');
    } catch (err) {
      setFormError(mapFirebaseActionError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-14">
      <div className="w-full max-w-md bg-[#0D1726]/95 border border-white/[0.09] rounded-2xl p-8 space-y-6">
        <div>
          <BrandLogo size="md" />
          <h1 className="text-2xl font-bold text-[#F8FAFC] mt-5">
            {mode === 'resetPassword' ? 'Create New Password' : 'Account Verification'}
          </h1>
        </div>

        {phase === 'loading' && (
          <div className="rounded-xl bg-[#38BDF8]/10 border border-[#38BDF8]/25 p-4 text-sm text-[#BAE6FD] flex items-center gap-3">
            <RefreshCw className="w-5 h-5 animate-spin shrink-0" />
            <span>Validating secure Firebase link...</span>
          </div>
        )}

        {phase === 'reset_form' && (
          <form onSubmit={handleConfirmReset} className="space-y-4">
            <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] px-4 py-3 text-xs">
              <span className="text-[#94A3B8] block">Resetting password for</span>
              <span className="font-semibold text-[#F8FAFC] text-sm">{email}</span>
            </div>

            {formError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-200">
                {formError}
              </div>
            )}

            <div>
              <label className={labelClass}>New Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className={`${inputClass} pr-11`}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#CBD5E1] cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className={labelClass}>Confirm New Password</label>
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                className={inputClass}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength={8}
                required
              />
            </div>

            <button type="submit" disabled={submitting} className={`${primaryBtnClass} w-full`}>
              <KeyRound className="w-4 h-4" />
              {submitting ? 'Updating Password...' : 'Save New Password'}
            </button>
          </form>
        )}

        {phase === 'success' && (
          <div className="space-y-5">
            <div className="rounded-xl bg-[#00D98B]/10 border border-[#00D98B]/30 p-4 text-sm text-[#D1FAE5] flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#00D98B] shrink-0 mt-0.5" />
              <p>{message}</p>
            </div>
            <Link
              to={mode === 'verifyEmail' && firebaseUser && effectiveRole === 'client' ? '/onboarding' : '/login'}
              className={`${primaryBtnClass} w-full`}
            >
              {mode === 'verifyEmail' && firebaseUser && effectiveRole === 'client'
                ? 'Continue Client Onboarding'
                : 'Return to TASKPAY Sign In'}
            </Link>
          </div>
        )}

        {phase === 'error' && (
          <div className="space-y-5">
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 text-sm text-rose-200 flex items-start gap-3">
              <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <p>{message}</p>
            </div>
            <div className="flex flex-col gap-2.5">
              {mode === 'resetPassword' ? (
                <Link to="/forgot-password" className={`${primaryBtnClass} w-full`}>
                  Request New Reset Link
                </Link>
              ) : (
                <Link to="/verify-email" className={`${primaryBtnClass} w-full`}>
                  Open Verification Page
                </Link>
              )}
              <Link to="/login" className={`${secondaryBtnClass} w-full`}>
                Back to Sign In
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
