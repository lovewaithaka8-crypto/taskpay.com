import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Lock, Phone, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { BrandLogo } from '../../components/BrandLogo';
import {
  DEFAULT_PAYSTACK_CONFIG,
  PaystackApiError,
  fetchPaystackStatus,
  initializeActivationPayment,
  normalizeClientKenyanPhone,
} from '../../lib/paystackClient';
import { PaystackPaymentConfig } from '../../lib/types';
import { inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from '../../components/UIPrimitives';

export function ActivateWorkplacePage() {
  const { firebaseUser, userRecord, isStaff, sendVerification, refreshAuthProfile, logout } = useAuth();
  const { pushToast } = usePlatform();
  const navigate = useNavigate();

  const [config, setConfig] = useState<PaystackPaymentConfig>(DEFAULT_PAYSTACK_CONFIG);
  const [phone, setPhone] = useState(userRecord?.phone || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [missingEnvVars, setMissingEnvVars] = useState<string[]>([]);
  const [verifySent, setVerifySent] = useState(false);

  useEffect(() => {
    fetchPaystackStatus()
      .then((res) => setConfig(res.config))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isStaff) {
      navigate('/staff', { replace: true });
      return;
    }
    if (userRecord?.workplaceActivated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isStaff, userRecord?.workplaceActivated, navigate]);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMissingEnvVars([]);

    const normalized = normalizeClientKenyanPhone(phone);
    if (!normalized) {
      setError('Enter a valid Kenyan mobile number (e.g. 0712345678 or +254712345678).');
      return;
    }

    setBusy(true);
    try {
      const init = await initializeActivationPayment(normalized);
      window.location.href = init.authorizationUrl;
    } catch (err) {
      if (err instanceof PaystackApiError) {
        if (err.payload.alreadyActivated) {
          await refreshAuthProfile();
          navigate('/dashboard', { replace: true });
          return;
        }
        setError(err.message);
        if (err.missingEnvVars.length > 0) setMissingEnvVars(err.missingEnvVars);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to start Paystack checkout.');
      }
      setBusy(false);
    }
  };

  const handleResend = async () => {
    try {
      await sendVerification();
      setVerifySent(true);
      pushToast('Verification email sent.', 'success');
    } catch {
      pushToast('Could not send verification email right now.', 'error');
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#050A12] text-[#F8FAFC] flex flex-col">
      <header className="h-16 px-4 sm:px-8 border-b border-white/[0.07] glass-nav flex items-center justify-between">
        <Link to="/">
          <BrandLogo size="sm" />
        </Link>
        <div className="flex items-center gap-4 text-xs">
          <Link to="/contact" className="text-[#94A3B8] hover:text-[#F8FAFC]">
            Support
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="text-[#94A3B8] hover:text-rose-400 cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-lg glass-panel rounded-2xl border border-white/[0.09] p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-[#00D98B]/12 border border-[#00D98B]/25 flex items-center justify-center text-[#00D98B]">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F8FAFC]">
              Activate Your Workplace
            </h1>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              Complete a one-time activation payment to unlock assignments, video campaigns, earnings wallet, and withdrawals on TASKPAY.COM.
            </p>
          </div>

          <div className="rounded-xl bg-[#080F1B] border border-white/[0.08] p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#94A3B8]">One-time activation fee</p>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-[#00D98B]">
                KSh {config.activationFeeKes.toFixed(0)}
              </p>
            </div>
            <div className="text-right text-xs text-[#94A3B8] space-y-1">
              <p className="text-[#F8FAFC] font-medium">Paystack Secure Checkout</p>
              <p>M-Pesa &amp; Card (KES)</p>
            </div>
          </div>

          {firebaseUser && !firebaseUser.emailVerified && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-4 text-xs text-amber-100 space-y-2">
              <p className="font-semibold text-amber-200">Verify your email address first</p>
              <p className="leading-relaxed">
                Confirm <strong>{firebaseUser.email}</strong> before paying so your activation receipt and account security remain protected.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <button type="button" onClick={() => void handleResend()} className="underline hover:text-white cursor-pointer">
                  {verifySent ? 'Email sent — resend again' : 'Resend verification email'}
                </button>
                <span aria-hidden="true">·</span>
                <button type="button" onClick={() => void refreshAuthProfile()} className="underline hover:text-white cursor-pointer">
                  I have verified
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 text-xs text-rose-100 space-y-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{error}</p>
              </div>
              {missingEnvVars.length > 0 && (
                <div className="pt-1 border-t border-rose-500/20 text-[11px] text-rose-200/90">
                  Pending server configuration keys: <span className="font-mono">{missingEnvVars.join(', ')}</span>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handlePay} className="space-y-4">
            <div>
              <label className={labelClass} htmlFor="activation-phone">
                Kenyan Phone Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="activation-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0712345678 or +254712345678"
                  className={`${inputClass} pl-10 font-mono`}
                  required
                />
              </div>
              <p className="text-[11px] text-[#64748B] mt-1.5">
                Used to link your Paystack activation reference to your account.
              </p>
            </div>

            <button
              type="submit"
              disabled={busy || Boolean(firebaseUser && !firebaseUser.emailVerified)}
              className={`${primaryBtnClass} w-full`}
            >
              {busy ? 'Redirecting to Paystack...' : `Pay KSh ${config.activationFeeKes.toFixed(0)} via Paystack`}
              {!busy && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="pt-4 border-t border-white/[0.07] space-y-2 text-xs text-[#94A3B8]">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
              <span>Your workplace unlocks automatically only after server-side Paystack verification confirms reference, amount, currency, and status.</span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#00D98B] shrink-0 mt-0.5" />
              <span>Withdrawals carry a transparent {config.withdrawalChargePercent}% transaction charge deducted from the requested amount.</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 text-xs">
            <Link to="/legal/payment-policy" className="text-[#94A3B8] hover:text-[#F8FAFC] underline">
              Payment Policy
            </Link>
            <button type="button" onClick={() => void refreshAuthProfile()} className={secondaryBtnClass}>
              Refresh Activation Status
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
