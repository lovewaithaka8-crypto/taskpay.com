import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { applyActionCode, reload } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileCheck2,
  Lock,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { COUNTRIES, ROLE_LABELS, formatDate } from '../../lib/constants';
import { getDefaultLandingRoute } from '../../lib/permissions';
import { parsePolicyContent } from '../../lib/policyTypes';
import {
  AUTH_EMAIL_COOLDOWN_MS,
  AUTH_EMAIL_COOLDOWN_SECONDS,
  getCooldownRemainingSeconds,
  mapFirebaseActionError,
  readCooldownTimestamp,
  writeCooldownTimestamp,
} from '../../lib/authEmailUtils';
import {
  PROFILE_FIELD_LABELS,
  isProfileFieldComplete,
  saveOnboardingProfile,
  syncOnboardingFlagsToUser,
  validateOnboardingProfileValues,
} from '../../lib/onboardingService';
import {
  isPolicyAcceptedAtVersion,
  recordPolicyAcceptances,
} from '../../lib/policyAcceptanceService';
import { logAuditEvent } from '../../lib/firestoreService';
import { OnboardingProfileField, PlatformPolicy } from '../../lib/types';
import { BrandLogo } from '../../components/BrandLogo';
import {
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

const STEPS = [
  { id: 1 as const, label: 'Verify Email', short: 'Email', icon: MailCheck },
  { id: 2 as const, label: 'Client Profile', short: 'Profile', icon: UserCheck },
  { id: 3 as const, label: 'Accept Policies', short: 'Policies', icon: FileCheck2 },
  { id: 4 as const, label: 'Account Approval', short: 'Approval', icon: ShieldAlert },
  { id: 5 as const, label: 'Ready', short: 'Ready', icon: ShieldCheck },
];

export function OnboardingPage() {
  const {
    firebaseUser,
    userRecord,
    studentProfile,
    isStaff,
    effectiveRole,
    effectivePermissions,
    sendVerification,
    refreshAuthProfile,
    logout,
    onboardingSettings,
    onboardingStatus,
    onboardingAcceptances,
    onboardingLoading,
    refreshOnboardingStatus,
  } = useAuth();
  const { pushToast } = usePlatform();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();

  const returnFrom = (location.state as { from?: string } | null)?.from;
  const oobCode = params.get('oobCode');
  const oobMode = params.get('mode');

  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const initializedStepRef = useRef(false);
  const autoSentRef = useRef(false);
  const actionCodeAppliedRef = useRef(false);

  // Step 1 state
  const [emailStatus, setEmailStatus] = useState<
    'pending' | 'sending' | 'sent' | 'checking' | 'verified' | 'unverified' | 'error'
  >(firebaseUser?.emailVerified ? 'verified' : 'pending');
  const [emailMsg, setEmailMsg] = useState('');
  const [cooldown, setCooldown] = useState(0);

  // Step 2 state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('Kenya');
  const [profileErrors, setProfileErrors] = useState<Partial<Record<OnboardingProfileField, string>>>({});
  const [savingProfile, setSavingProfile] = useState(false);

  // Step 3 state
  const [openedSlugs, setOpenedSlugs] = useState<Record<string, boolean>>({});
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const [checkedSlugs, setCheckedSlugs] = useState<Record<string, boolean>>({});
  const [savingPolicies, setSavingPolicies] = useState(false);
  const [policyError, setPolicyError] = useState('');

  // Step 4 state
  const [finalizing, setFinalizing] = useState(false);
  const [finalizedReady, setFinalizedReady] = useState(false);
  const [finalError, setFinalError] = useState('');

  const emailKey = firebaseUser?.email || firebaseUser?.uid || 'current';

  // STRICT CLIENT-ONLY SCOPE: redirect workers, students, agents, staff, and admins to their own workplace immediately
  useEffect(() => {
    if (firebaseUser && effectiveRole !== 'client') {
      navigate(getDefaultLandingRoute(effectiveRole, effectivePermissions), { replace: true });
    }
  }, [firebaseUser, effectiveRole, effectivePermissions, navigate]);

  // Sync cooldown countdown every second
  useEffect(() => {
    const syncTimer = () => {
      setCooldown(
        getCooldownRemainingSeconds(readCooldownTimestamp('verify', emailKey), AUTH_EMAIL_COOLDOWN_MS)
      );
    };
    syncTimer();
    const id = window.setInterval(syncTimer, 1000);
    return () => window.clearInterval(id);
  }, [emailKey]);

  // Initialize profile inputs from existing user / student records without overwriting edits
  useEffect(() => {
    if (!userRecord && !studentProfile) return;
    setFullName((prev) => prev || userRecord?.fullName || studentProfile?.fullName || firebaseUser?.displayName || '');
    setPhone((prev) => prev || userRecord?.phone || studentProfile?.phone || '');
    setCountry((prev) => userRecord?.country || studentProfile?.country || prev || 'Kenya');
  }, [userRecord, studentProfile, firebaseUser?.displayName]);

  // Pre-set active step once evaluation completes
  useEffect(() => {
    if (onboardingLoading || !onboardingStatus || initializedStepRef.current) return;
    initializedStepRef.current = true;
    setActiveStep(onboardingStatus.firstIncompleteStep);
    if (onboardingStatus.emailVerified) {
      setEmailStatus('verified');
    }
  }, [onboardingLoading, onboardingStatus]);

  // Keep email status synced if verified externally
  useEffect(() => {
    if (firebaseUser?.emailVerified) {
      setEmailStatus('verified');
    }
  }, [firebaseUser?.emailVerified]);

  // Apply Firebase oobCode when user clicks email verification link landing on /onboarding
  useEffect(() => {
    if (!oobCode || (oobMode && oobMode !== 'verifyEmail') || actionCodeAppliedRef.current) return;
    actionCodeAppliedRef.current = true;
    setEmailStatus('checking');
    (async () => {
      try {
        await applyActionCode(auth, oobCode);
        if (auth.currentUser) {
          await reload(auth.currentUser);
          await refreshAuthProfile();
          await refreshOnboardingStatus();
          if (auth.currentUser.emailVerified) {
            setEmailStatus('verified');
            setEmailMsg('Your email address has been verified via Firebase Authentication.');
            pushToast('Email verified successfully.', 'success');
          } else {
            setEmailStatus('unverified');
            setEmailMsg(
              'The verification link was processed, but Firebase still reports unverified. Click "I Have Verified My Email" below to refresh.'
            );
          }
        }
      } catch (err) {
        setEmailStatus('error');
        setEmailMsg(mapFirebaseActionError(err));
      }
    })();
  }, [oobCode, oobMode, refreshAuthProfile, refreshOnboardingStatus, pushToast]);

  // Automatically send initial verification email once on first unverified landing (cooldown-guarded)
  useEffect(() => {
    if (
      onboardingLoading ||
      !firebaseUser ||
      firebaseUser.emailVerified ||
      effectiveRole !== 'client' ||
      isStaff ||
      !onboardingSettings.requireEmailVerification ||
      autoSentRef.current ||
      oobCode
    ) {
      return;
    }
    const existingCooldown = getCooldownRemainingSeconds(
      readCooldownTimestamp('verify', emailKey),
      AUTH_EMAIL_COOLDOWN_MS
    );
    if (existingCooldown > 0) {
      autoSentRef.current = true;
      setEmailStatus('sent');
      setEmailMsg(
        `A verification email was recently sent to ${firebaseUser.email}. Check your inbox and spam folder, or resend when the timer finishes.`
      );
      return;
    }

    autoSentRef.current = true;
    setEmailStatus('sending');
    void (async () => {
      try {
        await sendVerification();
        writeCooldownTimestamp('verify', emailKey);
        setCooldown(AUTH_EMAIL_COOLDOWN_SECONDS);
        setEmailStatus('sent');
        setEmailMsg(
          `We sent a verification link to ${firebaseUser.email}. Open your inbox (and spam folder), click the link, then return here and click "I Have Verified My Email".`
        );
      } catch (err) {
        setEmailStatus('error');
        setEmailMsg(mapFirebaseActionError(err));
      }
    })();
  }, [
    onboardingLoading,
    firebaseUser,
    effectiveRole,
    isStaff,
    onboardingSettings.requireEmailVerification,
    emailKey,
    oobCode,
    sendVerification,
  ]);

  const handleResendEmail = async () => {
    if (!firebaseUser) return;
    const remaining = getCooldownRemainingSeconds(
      readCooldownTimestamp('verify', emailKey),
      AUTH_EMAIL_COOLDOWN_MS
    );
    if (remaining > 0) {
      setCooldown(remaining);
      setEmailMsg(`Please wait ${remaining}s before requesting another verification email.`);
      return;
    }

    setEmailStatus('sending');
    setEmailMsg('');
    try {
      await sendVerification();
      writeCooldownTimestamp('verify', emailKey);
      setCooldown(AUTH_EMAIL_COOLDOWN_SECONDS);
      setEmailStatus('sent');
      setEmailMsg(
        `A new verification email has been sent to ${firebaseUser.email}. Check your inbox and spam folder.`
      );
      pushToast('Verification email sent.', 'success');
    } catch (err) {
      const msg = mapFirebaseActionError(err);
      setEmailStatus('error');
      setEmailMsg(msg);
      pushToast(msg, 'error');
    }
  };

  const handleConfirmEmailVerified = async () => {
    if (!auth.currentUser) {
      setEmailStatus('error');
      setEmailMsg('Your session expired. Please sign in again to verify your email.');
      return;
    }
    setEmailStatus('checking');
    setEmailMsg('');
    try {
      await reload(auth.currentUser);
      await refreshAuthProfile();
      await refreshOnboardingStatus();

      if (auth.currentUser.emailVerified) {
        setEmailStatus('verified');
        setEmailMsg('Verified! Firebase Authentication confirmed your email address.');
        pushToast('Email verified successfully.', 'success');
      } else {
        setEmailStatus('unverified');
        setEmailMsg(
          'Your email is still reported as unverified by Firebase Authentication. Please open the link sent to your inbox first, then click this button again.'
        );
        pushToast('Email is not verified yet.', 'info');
      }
    } catch (err) {
      setEmailStatus('error');
      setEmailMsg(mapFirebaseActionError(err));
    }
  };

  const handleSaveProfileStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setProfileErrors({});

    const accountTypeValue = userRecord?.accountType || userRecord?.role || 'client';
    const validation = validateOnboardingProfileValues(
      { fullName, phone, country, accountType: accountTypeValue },
      onboardingSettings.requiredProfileFields
    );
    if (!validation.valid) {
      setProfileErrors(validation.errors);
      pushToast('Please complete all required account fields.', 'error');
      return;
    }

    setSavingProfile(true);
    try {
      await saveOnboardingProfile({
        uid: firebaseUser.uid,
        fullName,
        phone,
        country,
        profileCompleted: true,
      });
      await logAuditEvent({
        action: 'onboarding_profile_completed',
        targetType: 'users',
        targetId: firebaseUser.uid,
        details: 'Client verified and saved required onboarding profile information',
        actorRole: effectiveRole,
      });
      await refreshAuthProfile();
      await refreshOnboardingStatus();
      pushToast('Account information saved.', 'success');
      setActiveStep(3);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save profile details.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const requiredPolicies: PlatformPolicy[] = useMemo(
    () => onboardingStatus?.requiredPolicies || [],
    [onboardingStatus?.requiredPolicies]
  );

  const policyAcceptedMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const p of requiredPolicies) {
      map[p.slug] = isPolicyAcceptedAtVersion(onboardingAcceptances, p);
    }
    return map;
  }, [requiredPolicies, onboardingAcceptances]);

  const unacceptedPolicies = useMemo(
    () => requiredPolicies.filter((p) => !policyAcceptedMap[p.slug]),
    [requiredPolicies, policyAcceptedMap]
  );

  const allUnacceptedChecked =
    unacceptedPolicies.length === 0 ||
    unacceptedPolicies.every((p) => Boolean(openedSlugs[p.slug] && checkedSlugs[p.slug]));

  const toggleOpenPolicy = (slug: string) => {
    setOpenedSlugs((prev) => ({ ...prev, [slug]: true }));
    setExpandedSlug((prev) => (prev === slug ? null : slug));
  };

  const handleAcceptPolicies = async () => {
    if (!firebaseUser) return;
    setPolicyError('');

    if (unacceptedPolicies.length === 0) {
      setActiveStep(4);
      return;
    }

    const notOpened = unacceptedPolicies.find((p) => !openedSlugs[p.slug]);
    if (notOpened) {
      setPolicyError(`Please open and review "${notOpened.title}" before accepting.`);
      return;
    }

    const notChecked = unacceptedPolicies.find((p) => !checkedSlugs[p.slug]);
    if (notChecked) {
      setPolicyError(`Please tick the acceptance checkbox for "${notChecked.title}" to continue.`);
      return;
    }

    setSavingPolicies(true);
    try {
      const hasPriorAcceptances = onboardingAcceptances.length > 0;
      await recordPolicyAcceptances({
        userId: firebaseUser.uid,
        email: firebaseUser.email || undefined,
        policies: unacceptedPolicies,
        source: hasPriorAcceptances ? 'reacceptance' : 'onboarding',
      });
      await logAuditEvent({
        action: 'onboarding_policies_accepted',
        targetType: 'policyAcceptances',
        targetId: firebaseUser.uid,
        details: `Accepted ${unacceptedPolicies.map((p) => `${p.policyId}@v${p.version}`).join(', ')}`,
        actorRole: effectiveRole,
      });
      await refreshOnboardingStatus();
      setCheckedSlugs({});
      pushToast('Policy acceptances recorded permanently.', 'success');
      setActiveStep(4);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save policy acceptances.';
      setPolicyError(msg);
      pushToast(msg, 'error');
    } finally {
      setSavingPolicies(false);
    }
  };

  const handleFinalizeReadiness = useCallback(async () => {
    if (!firebaseUser || !onboardingStatus) return;
    setFinalError('');
    setFinalizing(true);
    try {
      if (!auth.currentUser) {
        setFinalError('Your session expired. Please sign in again to finish verification.');
        return;
      }
      await reload(auth.currentUser);
      const refreshed = await refreshOnboardingStatus();
      const evalToUse = refreshed || onboardingStatus;

      if (!evalToUse.allRequirementsMet) {
        if (!evalToUse.emailVerified && evalToUse.emailVerificationRequired) {
          setFinalError('Email verification is not confirmed yet. Complete Step 1 first.');
        } else if (!evalToUse.profileComplete) {
          setFinalError('Required profile details are incomplete. Complete Step 2 first.');
        } else if (!evalToUse.policiesComplete) {
          setFinalError('All required platform policies must be accepted in their latest version.');
        } else if (!evalToUse.accountStatusOk) {
          setFinalError(evalToUse.accountBlockedReason || 'Your account cannot access the workplace.');
        } else if (!evalToUse.approvalComplete) {
          setFinalError('Your account is still awaiting administrator approval.');
        }
        return;
      }

      if (!userRecord?.onboardingCompleted || userRecord?.emailVerifiedStatus !== 'verified') {
        await syncOnboardingFlagsToUser({
          uid: firebaseUser.uid,
          emailVerified: evalToUse.emailVerified,
          profileCompleted: evalToUse.profileComplete,
          onboardingCompleted: true,
          existingCompletedAt: userRecord?.onboardingCompletedAt,
        });
        await logAuditEvent({
          action: 'onboarding_completed',
          targetType: 'users',
          targetId: firebaseUser.uid,
          details: 'All mandatory verification, profile, policy, and status checks passed',
          actorRole: effectiveRole,
        });
        await refreshAuthProfile();
      }
      setFinalizedReady(true);
    } catch (err) {
      setFinalError(err instanceof Error ? err.message : 'Could not finalize account verification.');
    } finally {
      setFinalizing(false);
    }
  }, [firebaseUser, onboardingStatus, refreshOnboardingStatus, refreshAuthProfile, userRecord, effectiveRole]);

  // Auto-run readiness finalization when arriving on Step 5 with all checks met
  useEffect(() => {
    if (
      activeStep === 5 &&
      onboardingStatus?.allRequirementsMet &&
      !finalizedReady &&
      !finalizing &&
      !finalError
    ) {
      void handleFinalizeReadiness();
    }
  }, [activeStep, onboardingStatus?.allRequirementsMet, finalizedReady, finalizing, finalError, handleFinalizeReadiness]);

  const handleEnterWorkplace = () => {
    if (!onboardingStatus?.canAccessWorkplace && !finalizedReady) {
      pushToast('Complete all mandatory client onboarding steps first.', 'error');
      return;
    }
    if (
      returnFrom &&
      returnFrom.startsWith('/client')
    ) {
      navigate(returnFrom, { replace: true });
      return;
    }
    navigate('/client', { replace: true });
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  const stepComplete = {
    1: Boolean(!onboardingSettings.requireEmailVerification || firebaseUser?.emailVerified),
    2: Boolean(onboardingStatus?.profileComplete),
    3: Boolean(onboardingStatus?.policiesComplete),
    4: Boolean(onboardingStatus?.accountStatusOk && onboardingStatus?.approvalComplete),
    5: Boolean(onboardingStatus?.allRequirementsMet),
  };

  const completedCount = [
    stepComplete[1],
    stepComplete[2],
    stepComplete[3],
    stepComplete[4],
    stepComplete[5],
  ].filter(Boolean).length;
  const progressPercent = Math.round((completedCount / 5) * 100);

  const canJumpToStep = (target: 1 | 2 | 3 | 4 | 5) => {
    if (target === 1) return true;
    if (target === 2) return stepComplete[1];
    if (target === 3) return stepComplete[1] && stepComplete[2];
    if (target === 4) return stepComplete[1] && stepComplete[2] && stepComplete[3];
    if (target === 5) return stepComplete[1] && stepComplete[2] && stepComplete[3] && stepComplete[4];
    return false;
  };

  if (onboardingLoading || !onboardingStatus) {
    return (
      <div className="min-h-screen bg-[#050A12] text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <RefreshCw className="w-6 h-6 text-[#00D98B] animate-spin mx-auto" />
          <p className="text-sm text-[#94A3B8]">Checking your verification and policy compliance status...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050A12] text-[#F8FAFC] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 border-b border-white/[0.07] glass-nav flex items-center justify-between gap-4">
        <Link to="/" className="shrink-0">
          <BrandLogo size="sm" />
        </Link>
        <div className="flex items-center gap-4 text-xs">
          <span className="hidden sm:inline text-[#94A3B8] truncate max-w-[220px]">
            {firebaseUser?.email}
          </span>
          <Link to="/legal" target="_blank" rel="noopener noreferrer" className="text-[#94A3B8] hover:text-[#F8FAFC]">
            Policies
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 text-[#94A3B8] hover:text-rose-400 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* Intro & Progress */}
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wider uppercase text-[#00D98B]">
                Client Account Onboarding
              </p>
              <h1 className="tp-page-title text-[#F8FAFC] mt-1">
                Complete Your TASKPAY Client Onboarding
              </h1>
              <p className="text-sm text-[#94A3B8] mt-1 max-w-2xl">
                Verify your email, complete your client profile, accept our three required policies, and confirm account approval before entering the Client Workplace.
              </p>
            </div>
            <div className="shrink-0 text-left sm:text-right">
              <p className="text-xs text-[#94A3B8]">Progress</p>
              <p className="text-lg font-bold text-[#00D98B] tabular-nums">{progressPercent}%</p>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-2 rounded-full bg-white/[0.06] overflow-hidden">
            <div
              className="h-full bg-[#00D98B] transition-all duration-300 rounded-full"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* 5-Step Stepper */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {STEPS.map((s) => {
              const Icon = s.icon;
              const isDone = stepComplete[s.id];
              const isActive = activeStep === s.id;
              const unlocked = canJumpToStep(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => unlocked && setActiveStep(s.id)}
                  className={`rounded-xl border p-3 text-left transition-all flex items-center gap-3 ${
                    isActive
                      ? 'bg-[#00D98B]/12 border-[#00D98B]/50 text-[#F8FAFC]'
                      : isDone
                      ? 'bg-[#0D1726] border-[#00D98B]/25 text-[#D1FAE5]'
                      : 'bg-[#080F1B] border-white/[0.07] text-[#64748B]'
                  } ${unlocked ? 'cursor-pointer hover:border-[#00D98B]/40' : 'cursor-not-allowed opacity-70'}`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${
                      isDone
                        ? 'bg-[#00D98B] text-[#050A12]'
                        : isActive
                        ? 'bg-[#00D98B]/20 text-[#00D98B] border border-[#00D98B]/40'
                        : 'bg-white/[0.05] text-[#64748B]'
                    }`}
                  >
                    {isDone ? <Check className="w-4 h-4" /> : s.id}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider text-[#94A3B8]">Step {s.id}</p>
                    <p className="text-xs font-semibold truncate flex items-center gap-1">
                      <Icon className="w-3 h-3 shrink-0 hidden md:inline" />
                      <span className="hidden sm:inline">{s.label}</span>
                      <span className="sm:hidden">{s.short}</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Account Blocked Global Notice */}
        {!onboardingStatus.accountStatusOk && (
          <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-5 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-2 text-sm">
              <p className="font-bold text-rose-100">
                Account {onboardingStatus.accountStatus === 'suspended' ? 'Suspended' : 'Restricted'}
              </p>
              <p className="text-xs text-rose-200 leading-relaxed">
                {onboardingStatus.accountBlockedReason}
              </p>
              <Link to="/contact" className="inline-flex items-center gap-1 text-xs font-semibold text-white underline">
                Contact Support Centre
              </Link>
            </div>
          </div>
        )}

        {/* STEP 1: Verify Email Address */}
        {activeStep === 1 && (
          <section className="glass-panel rounded-2xl border border-white/[0.09] p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#38BDF8]/12 border border-[#38BDF8]/25 flex items-center justify-center text-[#38BDF8] shrink-0">
                <MailCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#F8FAFC]">Step 1: Verify Your Email Address</h2>
                <p className="text-sm text-[#94A3B8] mt-1 leading-relaxed">
                  Email verification protects your account, wallet, and task submissions from unauthorized access. We verify this directly through Firebase Authentication.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#080F1B] border border-white/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-[#64748B]">Registered Email</p>
                <p className="text-sm font-semibold text-[#F8FAFC] break-all mt-0.5">
                  {firebaseUser?.email}
                </p>
              </div>
              {stepComplete[1] ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00D98B] shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                  Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 shrink-0">
                  <Clock className="w-4 h-4" />
                  Pending Verification
                </span>
              )}
            </div>

            {/* Dynamic Status Message */}
            {emailStatus === 'verified' && (
              <div className="rounded-xl bg-[#00D98B]/10 border border-[#00D98B]/30 p-4 text-xs sm:text-sm text-[#D1FAE5] flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#00D98B] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#F8FAFC]">Email Verified</p>
                  <p className="mt-0.5">{emailMsg || 'Your email address has been confirmed by Firebase Authentication.'}</p>
                </div>
              </div>
            )}

            {emailStatus === 'sending' && (
              <div className="rounded-xl bg-[#38BDF8]/10 border border-[#38BDF8]/25 p-4 text-xs sm:text-sm text-[#BAE6FD] flex items-center gap-3">
                <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                <span>Sending verification email via Firebase Authentication...</span>
              </div>
            )}

            {emailStatus === 'checking' && (
              <div className="rounded-xl bg-[#38BDF8]/10 border border-[#38BDF8]/25 p-4 text-xs sm:text-sm text-[#BAE6FD] flex items-center gap-3">
                <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                <span>Checking live email verification status with Firebase...</span>
              </div>
            )}

            {emailStatus === 'sent' && emailMsg && (
              <div className="rounded-xl bg-[#38BDF8]/10 border border-[#38BDF8]/25 p-4 text-xs text-[#BAE6FD] leading-relaxed">
                {emailMsg}
              </div>
            )}

            {emailStatus === 'unverified' && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-4 text-xs sm:text-sm text-amber-200 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-100">Not Yet Verified</p>
                  <p className="mt-0.5 leading-relaxed">{emailMsg}</p>
                </div>
              </div>
            )}

            {emailStatus === 'error' && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 text-xs sm:text-sm text-rose-200 flex items-start gap-3">
                <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-rose-100">Verification Issue</p>
                  <p className="mt-0.5 leading-relaxed">{emailMsg}</p>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              {stepComplete[1] ? (
                <button
                  type="button"
                  onClick={() => setActiveStep(2)}
                  className={`${primaryBtnClass} w-full sm:w-auto sm:ml-auto`}
                >
                  Continue to Account Info
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={emailStatus === 'checking' || emailStatus === 'sending'}
                    onClick={() => void handleConfirmEmailVerified()}
                    className={`${primaryBtnClass} flex-1`}
                  >
                    <RefreshCw className={`w-4 h-4 ${emailStatus === 'checking' ? 'animate-spin' : ''}`} />
                    I Have Verified My Email
                  </button>
                  <button
                    type="button"
                    disabled={emailStatus === 'sending' || emailStatus === 'checking' || cooldown > 0}
                    onClick={() => void handleResendEmail()}
                    className={`${secondaryBtnClass} flex-1`}
                  >
                    <MailCheck className="w-4 h-4" />
                    {cooldown > 0 ? `Resend Available in ${cooldown}s` : 'Resend Verification Email'}
                  </button>
                </>
              )}
            </div>

            {!stepComplete[1] && (
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Tip: If you do not see the email within two minutes, check your Spam or Promotions folder. Clicking &ldquo;I Have Verified My Email&rdquo; refreshes your live Firebase Authentication status; you cannot skip this step until verified.
              </p>
            )}
          </section>
        )}

        {/* STEP 2: Complete Account Information */}
        {activeStep === 2 && (
          <section className="glass-panel rounded-2xl border border-white/[0.09] p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#00D98B]/12 border border-[#00D98B]/25 flex items-center justify-center text-[#00D98B] shrink-0">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#F8FAFC]">Step 2: Complete Account Information</h2>
                <p className="text-sm text-[#94A3B8] mt-1 leading-relaxed">
                  Review your details below and fill in any missing required information so TASKPAY can secure payouts, notifications, and task verification.
                </p>
              </div>
            </div>

            {/* Required fields summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {onboardingSettings.requiredProfileFields.map((field) => {
                const done = isProfileFieldComplete(field, userRecord, studentProfile);
                return (
                  <div
                    key={field}
                    className={`rounded-xl border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                      done
                        ? 'bg-[#00D98B]/8 border-[#00D98B]/25 text-[#D1FAE5]'
                        : 'bg-amber-500/10 border-amber-500/25 text-amber-200'
                    }`}
                  >
                    <span className="truncate">{PROFILE_FIELD_LABELS[field]}</span>
                    {done ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#00D98B] shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    )}
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleSaveProfileStep} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="onb-full-name" className={labelClass}>
                    Full name {onboardingSettings.requiredProfileFields.includes('fullName') && <span className="text-[#00D98B]">*</span>}
                  </label>
                  <input
                    id="onb-full-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className={inputClass}
                    maxLength={120}
                    required={onboardingSettings.requiredProfileFields.includes('fullName')}
                  />
                  {profileErrors.fullName && (
                    <p className="text-xs text-rose-300 mt-1">{profileErrors.fullName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="onb-phone" className={labelClass}>
                    Phone number {onboardingSettings.requiredProfileFields.includes('phone') && <span className="text-[#00D98B]">*</span>}
                  </label>
                  <input
                    id="onb-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+254712345678"
                    className={inputClass}
                    maxLength={40}
                    required={onboardingSettings.requiredProfileFields.includes('phone')}
                  />
                  {profileErrors.phone && (
                    <p className="text-xs text-rose-300 mt-1">{profileErrors.phone}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="onb-country" className={labelClass}>
                    Country {onboardingSettings.requiredProfileFields.includes('country') && <span className="text-[#00D98B]">*</span>}
                  </label>
                  <select
                    id="onb-country"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className={inputClass}
                    required={onboardingSettings.requiredProfileFields.includes('country')}
                  >
                    <option value="">Select country</option>
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  {profileErrors.country && (
                    <p className="text-xs text-rose-300 mt-1">{profileErrors.country}</p>
                  )}
                </div>

                <div>
                  <label className={labelClass}>Account type</label>
                  <div className="rounded-xl bg-[#080F1B] border border-white/[0.08] px-4 py-2.5 text-sm text-[#CBD5E1] flex items-center justify-between">
                    <span>{ROLE_LABELS[userRecord?.accountType || effectiveRole] || 'Client'}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#00D98B]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Assigned
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] mt-1">
                    Contact support if your account type needs to be updated.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => setActiveStep(1)}
                  className={`${secondaryBtnClass} w-full sm:w-auto`}
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button type="submit" disabled={savingProfile} className={`${primaryBtnClass} w-full sm:w-auto`}>
                  {savingProfile ? 'Saving...' : 'Save & Continue to Policies'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          </section>
        )}

        {/* STEP 3: Review and Accept Required TASKPAY Policies */}
        {activeStep === 3 && (
          <section className="glass-panel rounded-2xl border border-white/[0.09] p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 flex items-center justify-center text-[#C4B5FD] shrink-0">
                <FileCheck2 className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#F8FAFC]">Step 3: Review and Accept Platform Policies</h2>
                <p className="text-sm text-[#94A3B8] mt-1 leading-relaxed">
                  Open and read each published policy document below, then tick its individual acceptance box. Your versioned consent is stored permanently for compliance and audit integrity.
                </p>
              </div>
            </div>

            {policyError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{policyError}</span>
              </div>
            )}

            <div className="space-y-4">
              {requiredPolicies.map((policy, idx) => {
                const alreadyAccepted = Boolean(policyAcceptedMap[policy.slug]);
                const opened = Boolean(openedSlugs[policy.slug]) || alreadyAccepted;
                const expanded = expandedSlug === policy.slug;
                const checked = alreadyAccepted || Boolean(checkedSlugs[policy.slug]);
                const sections = expanded ? parsePolicyContent(policy.content) : [];

                return (
                  <div
                    key={policy.slug}
                    className={`rounded-2xl border transition-colors ${
                      alreadyAccepted
                        ? 'bg-[#00D98B]/[0.05] border-[#00D98B]/30'
                        : opened
                        ? 'bg-[#080F1B] border-white/[0.12]'
                        : 'bg-[#080F1B] border-amber-500/25'
                    }`}
                  >
                    <div className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-mono text-[#38BDF8]">{policy.policyId}</span>
                            <span className="text-[#64748B]">·</span>
                            <span className="text-[#CBD5E1] font-medium">Version {policy.version}</span>
                            <span className="text-[#64748B]">·</span>
                            <span className="text-[#94A3B8]">Effective {formatDate(policy.effectiveDate)}</span>
                            {alreadyAccepted ? (
                              <span className="inline-flex items-center gap-1 text-[#00D98B] font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Accepted (v{policy.version})
                              </span>
                            ) : opened ? (
                              <span className="inline-flex items-center gap-1 text-[#38BDF8] font-medium">
                                <BookOpen className="w-3.5 h-3.5" />
                                Reviewed
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                                <Lock className="w-3 h-3" />
                                Open to Review
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-bold text-[#F8FAFC]">
                            {idx + 1}. {policy.title}
                          </h3>
                          {policy.summary && (
                            <p className="text-xs text-[#94A3B8] leading-relaxed">{policy.summary}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleOpenPolicy(policy.slug)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] px-3 py-2 text-xs font-semibold text-[#F8FAFC] cursor-pointer whitespace-nowrap"
                          >
                            <BookOpen className="w-3.5 h-3.5 text-[#00D98B]" />
                            {expanded ? 'Hide Document' : 'Read Full Policy'}
                            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                          <Link
                            to={`/legal/${policy.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setOpenedSlugs((prev) => ({ ...prev, [policy.slug]: true }))}
                            className="p-2 rounded-xl border border-white/[0.09] text-[#94A3B8] hover:text-[#38BDF8] hover:bg-white/[0.05]"
                            title="Open in new tab"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>

                      {/* Full Policy Content Reader */}
                      {expanded && (
                        <div className="mt-3 rounded-xl bg-[#050A12] border border-white/[0.08] p-4 sm:p-5 max-h-[380px] overflow-y-auto space-y-5">
                          {sections.length > 0 ? (
                            sections.map((sec) => (
                              <div key={sec.id} className="space-y-2">
                                <h4 className="text-sm font-bold text-[#F8FAFC]">
                                  {sec.number}. {sec.heading}
                                </h4>
                                {sec.paragraphs.map((para, pIdx) => (
                                  <p key={pIdx} className="text-xs sm:text-[13px] text-[#CBD5E1] leading-relaxed">
                                    {para}
                                  </p>
                                ))}
                                {sec.bullets.length > 0 && (
                                  <ul className="list-disc pl-5 space-y-1 text-xs sm:text-[13px] text-[#CBD5E1]">
                                    {sec.bullets.map((b, bIdx) => (
                                      <li key={bIdx}>{b}</li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            ))
                          ) : (
                            <p className="text-xs sm:text-[13px] text-[#CBD5E1] whitespace-pre-wrap leading-relaxed">
                              {policy.content}
                            </p>
                          )}
                          <div className="pt-3 border-t border-white/[0.06] text-[11px] text-[#64748B]">
                            Last updated: {formatDate(policy.lastUpdated)} · Policy ID: {policy.policyId} · Version {policy.version}
                          </div>
                        </div>
                      )}

                      {/* Separate explicit acceptance checkbox */}
                      <label
                        className={`flex items-start gap-2.5 pt-2 border-t border-white/[0.06] text-xs ${
                          alreadyAccepted
                            ? 'text-[#D1FAE5]'
                            : opened
                            ? 'text-[#E2E8F0] cursor-pointer'
                            : 'text-[#64748B] cursor-not-allowed'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={alreadyAccepted || !opened}
                          checked={checked}
                          onChange={(e) => {
                            setPolicyError('');
                            setCheckedSlugs((prev) => ({ ...prev, [policy.slug]: e.target.checked }));
                          }}
                          className="mt-0.5 accent-[#00D98B] w-4 h-4 shrink-0"
                        />
                        <span className="leading-relaxed">
                          {alreadyAccepted ? (
                            <>You have accepted <strong>{policy.title}</strong> (Version {policy.version}).</>
                          ) : opened ? (
                            <>
                              I have read, understood, and explicitly accept the{' '}
                              <strong>{policy.title}</strong> (Version {policy.version}).
                            </>
                          ) : (
                            <>Open and review &ldquo;{policy.title}&rdquo; above to enable this acceptance checkbox.</>
                          )}
                        </span>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={() => setActiveStep(2)}
                className={`${secondaryBtnClass} w-full sm:w-auto`}
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                disabled={savingPolicies || (unacceptedPolicies.length > 0 && !allUnacceptedChecked)}
                onClick={() => void handleAcceptPolicies()}
                className={`${primaryBtnClass} w-full sm:w-auto`}
              >
                {savingPolicies
                  ? 'Recording Acceptance...'
                  : unacceptedPolicies.length === 0
                  ? 'Continue to Account Approval'
                  : `Accept ${unacceptedPolicies.length} ${unacceptedPolicies.length === 1 ? 'Policy' : 'Policies'} & Continue`}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>
        )}

        {/* STEP 4: Account Approval Check */}
        {activeStep === 4 && (
          <section className="glass-panel rounded-2xl border border-white/[0.09] p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div
                className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
                  stepComplete[4]
                    ? 'bg-[#00D98B]/12 border-[#00D98B]/25 text-[#00D98B]'
                    : 'bg-amber-500/12 border-amber-500/25 text-amber-300'
                }`}
              >
                {stepComplete[4] ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : (
                  <Clock className="w-6 h-6" />
                )}
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#F8FAFC]">Step 4: Account Approval</h2>
                <p className="text-sm text-[#94A3B8] mt-1 leading-relaxed">
                  {onboardingStatus.manualApprovalRequired
                    ? 'Manual client approval is enabled by the Super Administrator. Once your account is reviewed and approved, you can proceed to your Client Workplace.'
                    : 'Manual client approval is not currently required. Your client account standing is checked automatically.'}
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <div
                className={`rounded-xl border p-4 flex items-start gap-3 ${
                  onboardingStatus.accountStatusOk
                    ? 'bg-[#00D98B]/[0.06] border-[#00D98B]/25'
                    : 'bg-rose-500/10 border-rose-500/25'
                }`}
              >
                {onboardingStatus.accountStatusOk ? (
                  <CheckCircle2 className="w-5 h-5 text-[#00D98B] shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="text-sm font-semibold text-[#F8FAFC]">Client Account Standing</p>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    {onboardingStatus.accountStatusOk
                      ? 'Your client account is in good standing and not suspended or restricted.'
                      : onboardingStatus.accountBlockedReason || 'Your client account access is currently blocked.'}
                  </p>
                </div>
              </div>

              <div
                className={`rounded-xl border p-4 flex items-start gap-3 ${
                  onboardingStatus.approvalComplete
                    ? 'bg-[#00D98B]/[0.06] border-[#00D98B]/25'
                    : 'bg-amber-500/10 border-amber-500/25'
                }`}
              >
                {onboardingStatus.approvalComplete ? (
                  <CheckCircle2 className="w-5 h-5 text-[#00D98B] shrink-0 mt-0.5" />
                ) : (
                  <Clock className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="text-sm font-semibold text-[#F8FAFC]">Super Admin Approval Status</p>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    {onboardingStatus.approvalComplete
                      ? onboardingStatus.manualApprovalRequired
                        ? 'Approved by platform administration. You may proceed to final confirmation.'
                        : 'Manual client approval is currently disabled — no approval hold applies.'
                      : 'Pending manual client approval. An authorized TASKPAY administrator must approve your account before you can enter the Client Workplace.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={() => setActiveStep(3)}
                className={`${secondaryBtnClass} w-full sm:w-auto`}
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <div className="flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => void handleFinalizeReadiness()}
                  disabled={finalizing}
                  className={`${secondaryBtnClass} w-full sm:w-auto`}
                >
                  <RefreshCw className={`w-4 h-4 ${finalizing ? 'animate-spin' : ''}`} />
                  Refresh Approval Status
                </button>
                {stepComplete[4] ? (
                  <button
                    type="button"
                    onClick={() => setActiveStep(5)}
                    className={`${primaryBtnClass} w-full sm:w-auto`}
                  >
                    Continue to Final Confirmation
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className={`${secondaryBtnClass} w-full sm:w-auto`}
                  >
                    Sign Out
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* STEP 5: Final Confirmation */}
        {activeStep === 5 && (
          <section className="glass-panel rounded-2xl border border-white/[0.09] p-6 sm:p-8 space-y-6">
            {onboardingStatus.allRequirementsMet ? (
              <div className="text-center space-y-4 py-4">
                <div className="w-16 h-16 rounded-2xl bg-[#00D98B]/15 border border-[#00D98B]/35 flex items-center justify-center text-[#00D98B] mx-auto">
                  <ShieldCheck className="w-8 h-8" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-[#F8FAFC]">
                    Your TASKPAY account is ready!
                  </h2>
                  <p className="text-sm text-[#94A3B8] max-w-lg mx-auto">
                    Your email verification, client profile, required policy acceptances, and account approval checks are complete.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-300 shrink-0">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[#F8FAFC]">Step 5: Final Confirmation</h2>
                  <p className="text-sm text-[#94A3B8] mt-1">
                    One or more client onboarding requirements are still pending before Client Workplace access can be granted.
                  </p>
                </div>
              </div>
            )}

            {finalError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-200">
                {finalError}
              </div>
            )}

            {/* 5 Mandatory Readiness Verification Checks */}
            <div className="space-y-2.5">
              {[
                {
                  ok: !onboardingStatus.emailVerificationRequired || onboardingStatus.emailVerified,
                  title: 'Firebase Email Verification',
                  detail: onboardingStatus.emailVerified
                    ? `Verified (${firebaseUser?.email})`
                    : 'Waiting for email verification link confirmation',
                  jump: 1 as const,
                },
                {
                  ok: onboardingStatus.profileComplete,
                  title: 'Client Profile Information',
                  detail: onboardingStatus.profileComplete
                    ? 'All required client profile fields are complete'
                    : `Missing: ${onboardingStatus.missingProfileFields.map((f) => PROFILE_FIELD_LABELS[f]).join(', ')}`,
                  jump: 2 as const,
                },
                {
                  ok: onboardingStatus.policiesComplete,
                  title: 'Three Required TASKPAY Policies Accepted',
                  detail: onboardingStatus.policiesComplete
                    ? `Accepted all ${requiredPolicies.length} required policy versions`
                    : `${onboardingStatus.pendingPolicies.length} policy document(s) require your acceptance`,
                  jump: 3 as const,
                },
                {
                  ok: onboardingStatus.accountStatusOk,
                  title: 'Client Account Standing',
                  detail: onboardingStatus.accountStatusOk
                    ? 'Client account is active and in good standing'
                    : onboardingStatus.accountBlockedReason || 'Account is restricted or suspended',
                  jump: 4 as const,
                },
                {
                  ok: onboardingStatus.approvalComplete,
                  title: 'Account Approval',
                  detail: onboardingStatus.approvalComplete
                    ? onboardingStatus.manualApprovalRequired
                      ? 'Approved by platform administration'
                      : 'No manual client approval hold active'
                    : 'Pending manual client approval by a TASKPAY Administrator.',
                  jump: 4 as const,
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className={`rounded-xl border p-4 flex items-center justify-between gap-3 ${
                    item.ok
                      ? 'bg-[#00D98B]/[0.06] border-[#00D98B]/25'
                      : 'bg-[#080F1B] border-amber-500/25'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {item.ok ? (
                      <CheckCircle2 className="w-5 h-5 text-[#00D98B] shrink-0 mt-0.5" />
                    ) : (
                      <Clock className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F8FAFC]">{item.title}</p>
                      <p className="text-xs text-[#94A3B8] mt-0.5">{item.detail}</p>
                    </div>
                  </div>
                  {!item.ok && (
                    <button
                      type="button"
                      onClick={() => setActiveStep(item.jump)}
                      className="text-xs font-semibold text-[#38BDF8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Go to Step {item.jump}
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={() => void handleFinalizeReadiness()}
                disabled={finalizing}
                className={`${secondaryBtnClass} w-full sm:w-auto`}
              >
                <RefreshCw className={`w-4 h-4 ${finalizing ? 'animate-spin' : ''}`} />
                Re-check Status
              </button>

              {onboardingStatus.allRequirementsMet ? (
                <button
                  type="button"
                  disabled={finalizing}
                  onClick={handleEnterWorkplace}
                  className={`${primaryBtnClass} w-full sm:w-auto`}
                >
                  Continue to Client Workplace
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveStep(onboardingStatus.firstIncompleteStep)}
                  className={`${primaryBtnClass} w-full sm:w-auto`}
                >
                  Go to Next Incomplete Step
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
