import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { auth } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { COUNTRIES } from '../../lib/constants';
import { registerSchema } from '../../lib/validators';
import { getDefaultLandingRoute } from '../../lib/permissions';
import { DEFAULT_POLICY_BY_SLUG } from '../../lib/policies';
import { recordPolicyAcceptances } from '../../lib/policyAcceptanceService';
import { BrandLogo } from '../../components/BrandLogo';
import { inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from '../../components/UIPrimitives';

import { SelfSignupAccountType } from '../../lib/types';

export function RegisterPage() {
  const { registerWithEmail, signInWithGoogle } = useAuth();
  const { settings, portalSettings, pushToast } = usePlatform();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const initialTypeParam = params.get('type');
  const initialAccountType: SelfSignupAccountType =
    initialTypeParam === 'worker'
      ? 'worker'
      : initialTypeParam === 'client'
      ? 'client'
      : 'student';

  const [accountType, setAccountType] = useState<SelfSignupAccountType>(initialAccountType);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('Kenya');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState(params.get('ref') || '');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!settings.registrationEnabled || !portalSettings.registrationOpen) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-14">
        <div className="max-w-md w-full bg-[#0D1726] border border-white/[0.09] rounded-2xl p-8 text-center">
          <h1 className="text-xl font-bold mb-2">Registrations Temporarily Paused</h1>
          <p className="text-sm text-[#94A3B8] mb-6">
            New account registrations are currently paused by the Super Administrator. Please check back later.
          </p>
          <Link to="/" className={secondaryBtnClass}>Back to Home</Link>
        </div>
      </div>
    );
  }

  const isSelectedTypeClosed =
    (accountType === 'client' && !portalSettings.clientApplicationsOpen) ||
    (accountType === 'worker' && !portalSettings.workerApplicationsOpen);

  const recordCoreConsent = async (uid: string, source: 'registration' | 'google_signup') => {
    const termsDoc = DEFAULT_POLICY_BY_SLUG['terms-and-conditions'];
    const privacyDoc = DEFAULT_POLICY_BY_SLUG['privacy-policy'];
    const toRecord = [termsDoc, privacyDoc].filter(Boolean);
    if (toRecord.length > 0) {
      await recordPolicyAcceptances({ userId: uid, policies: toRecord, source });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isSelectedTypeClosed) {
      setError(`${accountType === 'client' ? 'Client' : 'Worker'} applications are currently paused by the Super Administrator.`);
      return;
    }

    const parsed = registerSchema.safeParse({
      fullName,
      email,
      phone,
      country,
      password,
      confirmPassword,
      accountType,
      referralCode,
      acceptTerms,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please check your registration details.');
      return;
    }

    setBusy(true);
    try {
      await registerWithEmail({
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        phone: parsed.data.phone,
        country: parsed.data.country,
        password: parsed.data.password,
        accountType,
        referralCode: parsed.data.referralCode,
        settings,
      });
      if (accountType === 'client') {
        pushToast('Client account created. Complete onboarding to unlock your Client Workplace.', 'success');
        navigate('/onboarding', { replace: true });
      } else {
        if (auth.currentUser) {
          try {
            await recordCoreConsent(auth.currentUser.uid, 'registration');
          } catch {
            // Prompted by PolicyReacceptanceBanner if network interrupted
          }
        }
        pushToast('Account created. A verification email has been sent to your inbox.', 'success');
        navigate('/verify-email', { replace: true });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      if (msg.includes('auth/operation-not-allowed')) {
        setError(
          'Email/Password registration is not yet enabled in Firebase Console. Enable Email/Password under Authentication → Sign-in method, or register immediately with Google below.'
        );
      } else if (msg.includes('auth/email-already-in-use')) {
        setError('An account with this email already exists. Try signing in instead.');
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    if (!acceptTerms) {
      setError('Please read and tick the Terms and Conditions and Privacy Policy checkbox before registering.');
      return;
    }
    setBusy(true);
    try {
      const result = await signInWithGoogle(referralCode, settings);
      if (result.userDoc.accountStatus === 'suspended') {
        setError('This account is suspended. Contact support for assistance.');
        return;
      }
      if (result.effectiveRole === 'client') {
        pushToast('Welcome! Complete client onboarding to open your Client Workplace.', 'success');
        navigate('/onboarding', { replace: true });
        return;
      }
      if (auth.currentUser) {
        try {
          await recordCoreConsent(auth.currentUser.uid, 'google_signup');
        } catch {
          // Non-blocking fallback handled by PolicyReacceptanceBanner
        }
      }
      pushToast('Account ready.', 'success');
      navigate(
        getDefaultLandingRoute(result.effectiveRole, result.effectivePermissions),
        { replace: true }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-up failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg bg-[#0D1726] border border-white/[0.09] rounded-2xl p-8">
        <div className="mb-6">
          <BrandLogo size="md" />
          <h1 className="text-2xl font-bold text-[#F8FAFC] mt-5">Create Your Account</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            {settings.manualApprovalRequired
              ? 'Select your account type. New registrations enter review after email verification.'
              : 'Choose how you want to use TASKPAY.COM and verify your email address.'}
          </p>
        </div>

        {/* Account Type Selector (strictly non-privileged roles only) */}
        <div className="mb-5">
          <label className={labelClass}>Account type</label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { key: 'client', label: 'Client', desc: 'Post tasks & hire', open: portalSettings.clientApplicationsOpen },
                { key: 'worker', label: 'Worker', desc: 'Bid & complete tasks', open: portalSettings.workerApplicationsOpen },
                { key: 'student', label: 'Client Plus', desc: 'Tasks & videos', open: true },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setAccountType(opt.key)}
                className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                  accountType === opt.key
                    ? 'border-[#00D98B] bg-[#00D98B]/10 text-[#F8FAFC]'
                    : 'border-white/[0.09] bg-[#070E1A] text-[#94A3B8] hover:border-white/20'
                } ${!opt.open ? 'opacity-50' : ''}`}
              >
                <p className="text-xs font-semibold">{opt.label}</p>
                <p className="text-[11px] text-[#94A3B8] mt-0.5 leading-tight">
                  {opt.open ? opt.desc : 'Paused'}
                </p>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#64748B] mt-2">
            Agent and administrative roles are assigned exclusively by the Super Administrator after verification.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-200 leading-relaxed">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className={`${secondaryBtnClass} w-full mb-5`}
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
          </svg>
          Register with Google
        </button>

        <div className="relative flex items-center justify-center mb-5">
          <div className="border-t border-white/[0.08] w-full" />
          <span className="bg-[#0D1726] px-3 text-xs text-[#64748B] whitespace-nowrap">or register with email</span>
          <div className="border-t border-white/[0.08] w-full" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={labelClass}>Full name</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} required />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Email address</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className={labelClass}>Phone number</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+254..." className={inputClass} required />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Country</label>
              <select value={country} onChange={(e) => setCountry(e.target.value)} className={inputClass}>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Referral code (optional)</label>
              <input value={referralCode} onChange={(e) => setReferralCode(e.target.value.toUpperCase())} placeholder="TPXXXX" className={inputClass} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} minLength={8} required />
            </div>
            <div>
              <label className={labelClass}>Confirm password</label>
              <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={inputClass} minLength={8} required />
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#94A3B8] pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              className="mt-0.5 accent-[#00D98B]"
            />
            <span>
              I have read and explicitly agree to the{' '}
              <Link
                to="/legal/terms-and-conditions"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#38BDF8] hover:underline"
              >
                Terms and Conditions
              </Link>
              {' '}and{' '}
              <Link
                to="/legal/privacy-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#38BDF8] hover:underline"
              >
                Privacy Policy
              </Link>
              {' '}(opens in new tab). I confirm I will maintain only one account and uphold academic integrity.
            </span>
          </label>

          <button type="submit" disabled={busy} className={`${primaryBtnClass} w-full`}>
            {busy ? 'Creating account...' : 'Create Client Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#94A3B8]">
          Already registered?{' '}
          <Link to="/login" className="text-[#00D98B] font-semibold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

