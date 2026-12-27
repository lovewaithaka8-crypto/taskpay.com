import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { BrandLogo } from '../../components/BrandLogo';
import { PaystackApiError, verifyActivationPayment } from '../../lib/paystackClient';
import { primaryBtnClass, secondaryBtnClass } from '../../components/UIPrimitives';

type VerifyState = 'verifying' | 'success' | 'failed' | 'config_missing' | 'missing_ref';

export function PaymentSuccessPage() {
  const [params] = useSearchParams();
  const { authReady, firebaseUser, refreshAuthProfile } = useAuth();

  const reference = (params.get('reference') || params.get('trxref') || '').trim();
  const [state, setState] = useState<VerifyState>(reference ? 'verifying' : 'missing_ref');
  const [message, setMessage] = useState('');
  const [amountKes, setAmountKes] = useState<number | null>(null);
  const [missingEnvVars, setMissingEnvVars] = useState<string[]>([]);

  useEffect(() => {
    if (!authReady) return;
    if (!reference) {
      setState('missing_ref');
      setMessage('No payment reference was provided in the callback URL.');
      return;
    }
    if (!firebaseUser) return;

    let cancelled = false;
    setState('verifying');
    verifyActivationPayment(reference)
      .then(async (res) => {
        if (cancelled) return;
        if (res.verified && res.workplaceActivated) {
          setAmountKes(res.amountKes);
          setMessage(
            res.alreadyProcessed
              ? 'This payment was already verified and your workplace is active.'
              : 'Your payment has been verified on our server and your workplace is now unlocked.'
          );
          await refreshAuthProfile();
          setState('success');
        } else {
          setState('failed');
          setMessage('Payment could not be confirmed as successful.');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof PaystackApiError && err.configurationRequired) {
          setState('config_missing');
          setMessage(err.message);
          setMissingEnvVars(err.missingEnvVars);
        } else {
          setState('failed');
          setMessage(err instanceof Error ? err.message : 'Unable to verify payment right now.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser, reference, refreshAuthProfile]);

  return (
    <div className="min-h-screen bg-[#050A12] text-[#F8FAFC] flex flex-col">
      <header className="h-16 px-4 sm:px-8 border-b border-white/[0.07] glass-nav flex items-center justify-between">
        <Link to="/">
          <BrandLogo size="sm" />
        </Link>
        <Link to="/contact" className="text-xs text-[#94A3B8] hover:text-[#F8FAFC]">
          Support
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-lg glass-panel rounded-2xl border border-white/[0.09] p-6 sm:p-8 text-center space-y-5">
          {!firebaseUser && authReady ? (
            <>
              <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto" />
              <h1 className="font-display text-2xl font-bold">Sign In to Verify Payment</h1>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                For your security, workplace activation can only be verified while signed in to the account that started the payment.
              </p>
              <Link
                to="/login"
                state={{ from: `/payment-success?reference=${encodeURIComponent(reference)}` }}
                className={primaryBtnClass}
              >
                Sign In to Continue
              </Link>
            </>
          ) : state === 'verifying' ? (
            <>
              <Loader2 className="w-10 h-10 text-[#00D98B] mx-auto animate-spin" />
              <h1 className="font-display text-2xl font-bold">Verifying Payment</h1>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Confirming reference <span className="font-mono text-[#F8FAFC]">{reference}</span> directly with Paystack. Your workplace unlocks only after server verification completes.
              </p>
            </>
          ) : state === 'success' ? (
            <>
              <CheckCircle2 className="w-11 h-11 text-[#00D98B] mx-auto" />
              <h1 className="font-display text-2xl font-bold">Workplace Activated</h1>
              <p className="text-sm text-[#94A3B8] leading-relaxed">{message}</p>
              <div className="rounded-xl bg-[#080F1B] border border-white/[0.08] p-4 text-xs text-left space-y-1.5 font-mono">
                <div className="flex justify-between">
                  <span className="text-[#94A3B8]">Reference</span>
                  <span className="text-[#F8FAFC]">{reference}</span>
                </div>
                {amountKes !== null && (
                  <div className="flex justify-between">
                    <span className="text-[#94A3B8]">Amount Verified</span>
                    <span className="text-[#00D98B]">KSh {amountKes.toFixed(2)}</span>
                  </div>
                )}
              </div>
              <Link to="/dashboard" className={`${primaryBtnClass} w-full`}>
                Open Student Workplace
              </Link>
            </>
          ) : state === 'config_missing' ? (
            <>
              <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
              <h1 className="font-display text-2xl font-bold">Verification Pending Setup</h1>
              <p className="text-sm text-[#94A3B8] leading-relaxed">{message}</p>
              {missingEnvVars.length > 0 && (
                <p className="text-xs font-mono text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
                  Missing server configuration: {missingEnvVars.join(', ')}
                </p>
              )}
              <Link to="/activate-workplace" className={secondaryBtnClass}>
                Return to Activation Page
              </Link>
            </>
          ) : (
            <>
              <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto" />
              <h1 className="font-display text-2xl font-bold">Payment Not Confirmed</h1>
              <p className="text-sm text-[#94A3B8] leading-relaxed">{message}</p>
              {reference && (
                <p className="text-xs font-mono text-[#94A3B8]">Reference: {reference}</p>
              )}
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Link to="/activate-workplace" className={primaryBtnClass}>
                  Try Again
                </Link>
                <Link to="/contact" className={secondaryBtnClass}>
                  Contact Support
                </Link>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
