import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { applyActionCode, reload } from 'firebase/auth';
import { CheckCircle2, MailCheck, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import { auth } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { getDefaultLandingRoute } from '../../lib/permissions';
import {
  AUTH_EMAIL_COOLDOWN_MS,
  getCooldownRemainingSeconds,
  mapFirebaseActionError,
  readCooldownTimestamp,
  writeCooldownTimestamp,
} from '../../lib/authEmailUtils';
import { BrandLogo } from '../../components/BrandLogo';
import { primaryBtnClass, secondaryBtnClass } from '../../components/UIPrimitives';

export function VerifyEmailPage() {
  const {
    firebaseUser,
    needsOnboarding,
    effectiveRole,
    effectivePermissions,
    sendVerification,
    refreshAuthProfile,
  } = useAuth();
  const { pushToast } = usePlatform();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const oobCode = params.get('oobCode');
  const mode = params.get('mode');

  const appliedRef = useRef(false);
  const [status, setStatus] = useState<'idle' | 'verifying' | 'verified' | 'error'>(
    firebaseUser?.emailVerified ? 'verified' : oobCode ? 'verifying' : 'idle'
  );
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const emailKey = firebaseUser?.email || 'current';

  useEffect(() => {
    const syncTimer = () => {
      setCooldown(getCooldownRemainingSeconds(readCooldownTimestamp('verify', emailKey), AUTH_EMAIL_COOLDOWN_MS));
    };
    syncTimer();
    const id = window.setInterval(syncTimer, 1000);
    return () => window.clearInterval(id);
  }, [emailKey]);

  // Apply Firebase email verification action code directly when present
  useEffect(() => {
    if (!oobCode || (mode && mode !== 'verifyEmail') || appliedRef.current) return;
    appliedRef.current = true;
    setStatus('verifying');
    (async () => {
      try {
        await applyActionCode(auth, oobCode);
        if (auth.currentUser) {
          await reload(auth.currentUser);
          await refreshAuthProfile();
          if (auth.currentUser.emailVerified) {
            setStatus('verified');
            setMessage('Your email address has been verified through Firebase Authentication.');
            pushToast('Email verified successfully.', 'success');
          } else {
            setStatus('error');
            setMessage('Verification link was processed, but your session still reports unverified. Click Refresh Status below.');
          }
        } else {
          setStatus('verified');
          setMessage('Your email address has been verified. Please sign in to access your TASKPAY workplace.');
        }
      } catch (err) {
        setStatus('error');
        setMessage(mapFirebaseActionError(err));
      }
    })();
  }, [oobCode, mode, pushToast, refreshAuthProfile]);

  useEffect(() => {
    if (firebaseUser?.emailVerified && status !== 'verified') {
      setStatus('verified');
      setMessage('Your email address is verified and confirmed by Firebase Authentication.');
    }
  }, [firebaseUser?.emailVerified, status]);

  const handleResend = async () => {
    if (!firebaseUser) {
      pushToast('Please sign in first to resend a verification email.', 'error');
      return;
    }
    const remaining = getCooldownRemainingSeconds(readCooldownTimestamp('verify', emailKey), AUTH_EMAIL_COOLDOWN_MS);
    if (remaining > 0) {
      setCooldown(remaining);
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await sendVerification();
      writeCooldownTimestamp('verify', emailKey);
      setCooldown(60);
      setMessage(`A fresh verification link has been sent to ${firebaseUser.email}. Check your inbox and spam folder.`);
      pushToast('Verification email sent.', 'success');
    } catch (err) {
      const text = mapFirebaseActionError(err);
      setMessage(text);
      pushToast(text, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    if (!auth.currentUser) return;
    setBusy(true);
    try {
      await reload(auth.currentUser);
      await refreshAuthProfile();
      if (auth.currentUser.emailVerified) {
        setStatus('verified');
        setMessage('Verification confirmed! You may now continue to your TASKPAY workplace.');
        pushToast('Email verification confirmed.', 'success');
      } else {
        setStatus('idle');
        setMessage('Your email is still unverified. Click the link inside your verification email first.');
        pushToast('Still awaiting email verification.', 'info');
      }
    } catch (err) {
      setMessage(mapFirebaseActionError(err));
    } finally {
      setBusy(false);
    }
  };

  const isClientPendingOnboarding = effectiveRole === 'client' && needsOnboarding;
  const landingRoute = isClientPendingOnboarding
    ? '/onboarding'
    : getDefaultLandingRoute(effectiveRole, effectivePermissions);

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-14">
      <div className="w-full max-w-lg bg-[#0D1726]/95 border border-white/[0.09] rounded-2xl p-8 space-y-6">
        <div>
          <BrandLogo size="md" />
          <h1 className="text-2xl font-bold text-[#F8FAFC] mt-5">Email Verification</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            TASKPAY verifies every account directly through Firebase Authentication.
          </p>
        </div>

        {firebaseUser?.email && (
          <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] px-4 py-3 text-sm">
            <p className="text-[11px] text-[#94A3B8]">Registered email address</p>
            <p className="font-semibold text-[#F8FAFC] mt-0.5 break-all">{firebaseUser.email}</p>
          </div>
        )}

        {status === 'verifying' && (
          <div className="rounded-xl bg-[#38BDF8]/10 border border-[#38BDF8]/25 p-4 text-sm text-[#BAE6FD] flex items-center gap-3">
            <RefreshCw className="w-5 h-5 animate-spin shrink-0" />
            <span>Validating your secure verification link with Firebase...</span>
          </div>
        )}

        {status === 'verified' && (
          <div className="rounded-xl bg-[#00D98B]/10 border border-[#00D98B]/30 p-4 text-sm text-[#D1FAE5] flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#00D98B] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[#F8FAFC]">Email Verified</p>
              <p className="text-xs text-[#D1FAE5]/90 mt-1">
                {message || 'Your email address has been confirmed. Any remaining account approval or activation steps still apply before full access.'}
              </p>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 text-sm text-rose-200 flex items-start gap-3">
            <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Verification Link Error</p>
              <p className="text-xs mt-1">{message}</p>
            </div>
          </div>
        )}

        {status === 'idle' && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-4 text-sm text-amber-200 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Verification Pending</p>
              <p className="text-xs mt-1 leading-relaxed">
                {message ||
                  'Open the verification email sent to your inbox and click "VERIFY MY EMAIL". If it has not arrived, check spam or request a new link below.'}
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3">
          {status === 'verified' ? (
            firebaseUser ? (
              <button
                type="button"
                onClick={() => navigate(landingRoute, { replace: true })}
                className={`${primaryBtnClass} w-full`}
              >
                {isClientPendingOnboarding ? 'Continue Client Onboarding' : 'Continue to My Workplace'}
              </button>
            ) : (
              <Link to="/login" className={`${primaryBtnClass} w-full`}>
                Proceed to Sign In
              </Link>
            )
          ) : (
            <>
              {firebaseUser && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRefresh()}
                    className={`${primaryBtnClass} w-full`}
                  >
                    <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                    Refresh Verification Status
                  </button>
                  <button
                    type="button"
                    disabled={busy || cooldown > 0}
                    onClick={() => void handleResend()}
                    className={`${secondaryBtnClass} w-full`}
                  >
                    <MailCheck className="w-4 h-4" />
                    {cooldown > 0 ? `Resend Available in ${cooldown}s` : 'Resend Verification Email'}
                  </button>
                </>
              )}
              <Link to="/login" className={`${secondaryBtnClass} w-full`}>
                Return to Sign In
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
