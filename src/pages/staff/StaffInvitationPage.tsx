import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  MailCheck,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { doc, getDoc, setDoc, writeBatch } from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
} from 'firebase/auth';
import { auth, db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { ROLE_LABELS, formatDate, formatMoney } from '../../lib/constants';
import {
  ALL_PERMISSIONS,
  getDefaultLandingRoute,
  resolveEffectivePermissions,
} from '../../lib/permissions';
import { StaffInvitation } from '../../lib/types';
import { logAuditEvent } from '../../lib/firestoreService';
import { BrandLogo } from '../../components/BrandLogo';
import { AtmosphereBackground } from '../../components/AtmosphereBackground';
import {
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

function evaluatePasswordStrength(pw: string) {
  const checks = {
    length: pw.length >= 8,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    number: /\d/.test(pw),
  };
  const score = Object.values(checks).filter(Boolean).length;
  const label =
    pw.length === 0
      ? ''
      : score <= 1
      ? 'Weak'
      : score === 2
      ? 'Fair'
      : score === 3
      ? 'Good'
      : 'Strong';
  const color =
    score <= 1
      ? 'bg-rose-500'
      : score === 2
      ? 'bg-amber-400'
      : score === 3
      ? 'bg-[#38BDF8]'
      : 'bg-[#00D98B]';
  return { checks, score, label, color, valid: score === 4 };
}

export function StaffInvitationPage() {
  const { token = '' } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const {
    firebaseUser,
    authReady,
    signInWithGoogle,
    logout,
    sendVerification,
    refreshAuthProfile,
  } = useAuth();
  const { pushToast, settings } = usePlatform();

  const [invitation, setInvitation] = useState<StaffInvitation | null>(null);
  const [loadingInvite, setLoadingInvite] = useState(true);
  const [inviteError, setInviteError] = useState('');
  const [inviteState, setInviteState] = useState<'valid' | 'invalid' | 'expired' | 'revoked' | 'accepted'>('valid');

  // Registration fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptPolicy, setAcceptPolicy] = useState(false);

  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [awaitingEmailVerify, setAwaitingEmailVerify] = useState(false);
  const [activated, setActivated] = useState(false);

  const pwStrength = useMemo(() => evaluatePasswordStrength(password), [password]);

  // Verify invitation token immediately from Firestore
  useEffect(() => {
    let active = true;
    async function verifyToken() {
      if (!token || token.length < 32) {
        if (active) {
          setInviteState('invalid');
          setInviteError('This invitation link is invalid or incomplete. Please contact the Super Admin for a valid link.');
          setLoadingInvite(false);
        }
        return;
      }

      try {
        const snap = await getDoc(doc(db, 'staffInvitations', token));
        if (!active) return;

        if (!snap.exists()) {
          setInviteState('invalid');
          setInviteError('Invitation not found. It may have been removed or entered incorrectly.');
          return;
        }

        const data = { id: snap.id, ...(snap.data() as Omit<StaffInvitation, 'id'>) };

        if (data.token && data.token !== token) {
          setInviteState('invalid');
          setInviteError('Invitation token verification failed.');
          return;
        }

        if (data.status === 'revoked') {
          setInviteState('revoked');
          setInviteError('This staff invitation has been revoked by an administrator.');
          return;
        }

        if (data.status === 'accepted') {
          setInviteState('accepted');
          setInviteError('This invitation has already been used to activate a staff account.');
          return;
        }

        const expiresMs =
          data.expiresAtMs || (data.expiresAt ? new Date(data.expiresAt).getTime() : 0);
        if (expiresMs > 0 && Date.now() > expiresMs) {
          setInviteState('expired');
          setInviteError('This invitation has expired. Ask the Super Admin to send a fresh invitation.');
          return;
        }

        setInvitation(data);
        setFullName(data.fullName || '');
        setInviteState('valid');
      } catch {
        if (active) {
          setInviteState('invalid');
          setInviteError('Unable to verify this invitation right now. Please try again or contact the Super Admin.');
        }
      } finally {
        if (active) setLoadingInvite(false);
      }
    }

    void verifyToken();
    return () => {
      active = false;
    };
  }, [token]);

  const activateStaffRecords = async (fbUser: NonNullable<typeof firebaseUser>, displayName: string, staffPhone: string) => {
    if (!invitation) return;
    if ((fbUser.email || '').toLowerCase() !== invitation.email.toLowerCase()) {
      throw new Error(`Please sign in with the exact invited email address (${invitation.email}).`);
    }
    if (!fbUser.emailVerified) {
      setAwaitingEmailVerify(true);
      return;
    }

    const now = new Date().toISOString();
    const effectivePerms = resolveEffectivePermissions(
      invitation.role,
      invitation.permissions
    );
    const cleanName = (displayName || invitation.fullName || invitation.email.split('@')[0] || 'Staff Member').slice(0, 120);
    const cleanPhone = staffPhone.trim().slice(0, 40);

    // Ensure core user doc exists before batch updating role
    const uSnap = await getDoc(doc(db, 'users', fbUser.uid));
    if (!uSnap.exists()) {
      await setDoc(doc(db, 'users', fbUser.uid), {
        uid: fbUser.uid,
        email: (fbUser.email || invitation.email).toLowerCase(),
        fullName: cleanName,
        phone: cleanPhone,
        country: '',
        role: 'student',
        accountStatus: 'active',
        emailVerified: true,
        photoUrl: (fbUser.photoURL || '').slice(0, 500),
        createdAt: now,
        updatedAt: now,
      });
    }

    const batch = writeBatch(db);

    batch.update(doc(db, 'staffInvitations', invitation.id), {
      status: 'accepted',
      acceptedBy: fbUser.uid,
      acceptedAt: now,
    });

    batch.set(doc(db, 'staffProfiles', fbUser.uid), {
      uid: fbUser.uid,
      email: (fbUser.email || invitation.email).toLowerCase(),
      fullName: cleanName,
      phone: cleanPhone,
      role: invitation.role,
      permissions: effectivePerms,
      ...(typeof invitation.paymentApprovalLimit === 'number'
        ? { paymentApprovalLimit: invitation.paymentApprovalLimit }
        : {}),
      active: true,
      invitedBy: invitation.invitedBy,
      invitationId: invitation.id,
      createdAt: now,
      updatedAt: now,
    });

    batch.update(doc(db, 'users', fbUser.uid), {
      fullName: cleanName,
      phone: cleanPhone,
      role: invitation.role,
      permissions: effectivePerms,
      invitedBy: invitation.invitedBy,
      accountStatus: 'active',
      emailVerified: true,
      updatedAt: now,
    });

    await batch.commit();

    await logAuditEvent({
      action: 'staff_invitation_accepted',
      targetType: 'staffInvitations',
      targetId: invitation.id,
      details: `Onboarded ${invitation.email} as ${invitation.role} (${effectivePerms.length} perms)`,
      actorRole: invitation.role,
    });

    await refreshAuthProfile();
    setActivated(true);
    pushToast(`Staff workplace activated as ${ROLE_LABELS[invitation.role]}.`, 'success');

    const landing = getDefaultLandingRoute(invitation.role, effectivePerms);
    setTimeout(() => {
      navigate(landing, { replace: true });
    }, 900);
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invitation) return;
    setFormError('');

    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();
    if (cleanName.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (cleanPhone.length < 7) {
      setFormError('Please enter a valid phone number.');
      return;
    }
    if (!acceptPolicy) {
      setFormError('You must accept the staff confidentiality and terms policy to proceed.');
      return;
    }

    setBusy(true);
    try {
      // If user already signed in (e.g. via Google matching invited email)
      if (firebaseUser) {
        await activateStaffRecords(firebaseUser, cleanName, cleanPhone);
        return;
      }

      // Otherwise create a brand new Firebase Auth account with the invited email
      if (!pwStrength.valid) {
        setFormError('Password must be at least 8 characters and include uppercase, lowercase, and a number.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Passwords do not match.');
        return;
      }

      const cred = await createUserWithEmailAndPassword(auth, invitation.email, password);
      await updateProfile(cred.user, { displayName: cleanName });

      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Delayed delivery tolerated
      }

      await setDoc(doc(db, 'users', cred.user.uid), {
        uid: cred.user.uid,
        email: invitation.email.toLowerCase(),
        fullName: cleanName,
        phone: cleanPhone,
        country: '',
        role: 'student',
        accountStatus: 'pending_approval',
        emailVerified: cred.user.emailVerified,
        photoUrl: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      await logAuditEvent({
        action: 'staff_account_registered_pending_verify',
        targetType: 'users',
        targetId: cred.user.uid,
        details: `Created account for invited staff ${invitation.email} (${invitation.role})`,
        actorRole: 'student',
      });

      setAwaitingEmailVerify(true);
      pushToast('Account created! Please verify your email inbox to activate your staff workplace.', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Onboarding failed.';
      if (msg.includes('auth/operation-not-allowed')) {
        setFormError('Email/Password sign-up is not yet enabled in Firebase Console. Use Continue with Google below if your invited email is a Google account.');
      } else if (msg.includes('auth/email-already-in-use')) {
        setFormError('An account with this email already exists. Please sign in at the Staff Portal Login to accept your invitation.');
      } else {
        setFormError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleOnboarding = async () => {
    setFormError('');
    setBusy(true);
    try {
      const result = await signInWithGoogle(undefined, settings, true);
      if (invitation && (result.userDoc.email || '').toLowerCase() !== invitation.email.toLowerCase()) {
        await logout();
        setFormError(`Please choose the exact invited email address (${invitation.email}).`);
        return;
      }
      if (!fullName && result.userDoc.fullName) {
        setFullName(result.userDoc.fullName);
      }
      pushToast('Email verified. Confirm your phone number and accept the staff policy to finish.', 'success');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyAndActivate = async () => {
    setFormError('');
    setBusy(true);
    try {
      await refreshAuthProfile();
      const refreshed = auth.currentUser;
      if (!refreshed) {
        setFormError('Please sign in again to complete activation.');
        return;
      }
      if (!refreshed.emailVerified) {
        setFormError('Email is not verified yet. Open the link in your inbox, then click again.');
        return;
      }
      await activateStaffRecords(refreshed, fullName.trim(), phone.trim());
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to activate staff account.');
    } finally {
      setBusy(false);
    }
  };

  const permLabels = invitation
    ? resolveEffectivePermissions(invitation.role, invitation.permissions).map(
        (k) => ALL_PERMISSIONS.find((p) => p.key === k)?.label || k
      )
    : [];

  return (
    <div className="min-h-screen relative bg-[#050A12] text-[#F8FAFC] flex items-center justify-center px-4 py-12 overflow-x-clip">
      <AtmosphereBackground />

      <div className="relative z-10 w-full max-w-xl glass-panel rounded-2xl p-8">
        <div className="mb-6">
          <div className="flex items-center justify-between gap-3">
            <BrandLogo size="md" />
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#38BDF8]">
              <Lock className="w-3.5 h-3.5" />
              STAFF PORTAL
            </span>
          </div>
          <h1 className="text-2xl font-bold text-[#F8FAFC] mt-5">
            TASKPAY.COM STAFF PORTAL
          </h1>
          <p className="text-sm text-[#CBD5E1]/85 mt-1.5 leading-relaxed">
            Welcome to TASKPAY.COM. You have been invited to join the TASKPAY.COM team. Complete your account setup to activate your assigned workplace.
          </p>
        </div>

        {loadingInvite ? (
          <div className="py-12 text-center text-sm text-[#94A3B8]">
            Verifying invitation link...
          </div>
        ) : inviteState !== 'valid' || !invitation ? (
          <div className="text-center py-4 space-y-4">
            <ShieldAlert className="w-11 h-11 text-rose-400 mx-auto" />
            <h2 className="text-lg font-bold text-[#F8FAFC]">
              {inviteState === 'accepted'
                ? 'Invitation Already Used'
                : inviteState === 'revoked'
                ? 'Invitation Revoked'
                : inviteState === 'expired'
                ? 'Invitation Expired'
                : 'Invalid Invitation Link'}
            </h2>
            <p className="text-sm text-[#94A3B8] leading-relaxed">{inviteError}</p>
            {inviteState === 'accepted' && (
              <Link to="/staff/login" className={primaryBtnClass}>
                Go to Staff Portal Sign In
              </Link>
            )}
          </div>
        ) : activated ? (
          <div className="text-center py-6 space-y-3">
            <CheckCircle2 className="w-12 h-12 text-[#00D98B] mx-auto" />
            <h2 className="text-xl font-bold text-[#F8FAFC]">Workplace Activated</h2>
            <p className="text-sm text-[#94A3B8]">
              Redirecting you to your assigned {ROLE_LABELS[invitation.role]} workplace...
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Trusted read-only role & permission card */}
            <div className="rounded-xl bg-[#080F1B]/80 border border-white/[0.08] p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#94A3B8]">Assigned Role (locked by invitation)</span>
                <span className="font-semibold text-[#00D98B]">{ROLE_LABELS[invitation.role]}</span>
              </div>
              {typeof invitation.paymentApprovalLimit === 'number' && invitation.paymentApprovalLimit > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#94A3B8]">Payment Approval Limit (USD)</span>
                  <span className="font-mono font-semibold text-[#38BDF8]">
                    {formatMoney(invitation.paymentApprovalLimit, 'USD')}
                  </span>
                </div>
              )}
              {invitation.expiresAt && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#94A3B8]">Invitation Expires</span>
                  <span className="text-[#CBD5E1]">{formatDate(invitation.expiresAt)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-white/[0.07]">
                <p className="text-[#94A3B8] mb-1.5">Authorized Permissions ({permLabels.length})</p>
                <p className="text-[#CBD5E1] leading-relaxed">
                  {permLabels.join(' · ') || 'Standard assigned workplace access'}
                </p>
              </div>
            </div>

            {formError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-200 leading-relaxed space-y-1.5">
                <p>{formError}</p>
                {firebaseUser && (firebaseUser.email || '').toLowerCase() !== invitation.email.toLowerCase() && (
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="text-[#38BDF8] font-medium hover:underline cursor-pointer"
                  >
                    Sign out and switch account
                  </button>
                )}
              </div>
            )}

            {awaitingEmailVerify && firebaseUser && !firebaseUser.emailVerified ? (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-5 space-y-4 text-xs text-amber-100">
                <div className="flex items-start gap-3">
                  <MailCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold text-sm text-[#F8FAFC]">Verify your email address</p>
                    <p className="leading-relaxed text-amber-200/90">
                      We sent a verification link to <strong>{invitation.email}</strong>. Click the link in your inbox, then activate your staff workplace below.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleVerifyAndActivate()}
                    className={primaryBtnClass}
                  >
                    <UserCheck className="w-4 h-4" />
                    {busy ? 'Checking...' : 'I Have Verified — Activate Workplace'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void sendVerification()
                        .then(() => pushToast('Verification email resent.', 'success'))
                        .catch(() => pushToast('Please wait a moment before resending.', 'error'))
                    }
                    className={secondaryBtnClass}
                  >
                    Resend Link
                  </button>
                </div>
              </div>
            ) : (
              <>
                {!firebaseUser && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => void handleGoogleOnboarding()}
                      disabled={busy}
                      className={`${secondaryBtnClass} w-full`}
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#EA4335"
                          d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                        />
                      </svg>
                      Continue with Google ({invitation.email})
                    </button>
                    <div className="relative flex items-center justify-center">
                      <div className="border-t border-white/[0.08] w-full" />
                      <span className="px-3 text-xs text-[#64748B] whitespace-nowrap">or set a password</span>
                      <div className="border-t border-white/[0.08] w-full" />
                    </div>
                  </div>
                )}

                <form onSubmit={handleCompleteOnboarding} className="space-y-4">
                  <div>
                    <label className={labelClass}>Email Address (verified from invitation)</label>
                    <input
                      type="email"
                      value={invitation.email}
                      readOnly
                      className={`${inputClass} opacity-75 cursor-not-allowed`}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>Full Name</label>
                      <input
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Your full name"
                        className={inputClass}
                        required
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Phone Number</label>
                      <input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+254..."
                        className={inputClass}
                        required
                      />
                    </div>
                  </div>

                  {!firebaseUser && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className={labelClass}>Create Password</label>
                          <div className="relative">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              className={`${inputClass} pr-10`}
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
                        <div>
                          <label className={labelClass}>Confirm Password</label>
                          <input
                            type={showPassword ? 'text' : 'password'}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            className={inputClass}
                            required
                          />
                        </div>
                      </div>

                      {password.length > 0 && (
                        <div className="space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between text-[#94A3B8]">
                            <span>Password strength</span>
                            <span className="font-semibold text-[#F8FAFC]">{pwStrength.label}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden flex gap-1">
                            {[1, 2, 3, 4].map((step) => (
                              <div
                                key={step}
                                className={`flex-1 transition-colors ${
                                  pwStrength.score >= step ? pwStrength.color : 'bg-transparent'
                                }`}
                              />
                            ))}
                          </div>
                          <p className="text-[#64748B]">
                            Use 8+ characters with uppercase, lowercase, and a number.
                          </p>
                        </div>
                      )}
                    </>
                  )}

                  <label className="flex items-start gap-2.5 text-xs text-[#94A3B8] pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptPolicy}
                      onChange={(e) => setAcceptPolicy(e.target.checked)}
                      className="mt-0.5 accent-[#00D98B]"
                    />
                    <span>
                      I accept the TASKPAY.COM{' '}
                      <Link to="/terms" target="_blank" rel="noopener noreferrer" className="text-[#38BDF8] hover:underline">
                        Terms and Conditions
                      </Link>{' '}
                      and agree to uphold strict confidentiality and role-based access policies.
                    </span>
                  </label>

                  <button type="submit" disabled={busy} className={`${primaryBtnClass} w-full`}>
                    {busy
                      ? 'Setting up account...'
                      : firebaseUser
                      ? 'Complete Setup & Activate Workplace'
                      : 'Create Staff Account'}
                  </button>
                </form>
              </>
            )}

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#00D98B] shrink-0" />
              <span>Single-use invitation. Role and permissions cannot be modified by the invitee.</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
