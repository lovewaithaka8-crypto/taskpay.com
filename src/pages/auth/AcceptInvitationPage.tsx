import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  MailCheck,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { doc, getDoc, writeBatch } from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
} from 'firebase/auth';
import { auth, db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { ROLE_LABELS, formatDate } from '../../lib/constants';
import { ALL_PERMISSIONS, resolveEffectivePermissions } from '../../lib/permissions';
import { StaffInvitation } from '../../lib/types';
import { logAuditEvent } from '../../lib/firestoreService';
import { BrandLogo } from '../../components/BrandLogo';
import {
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

export function AcceptInvitationPage() {
  const [params] = useSearchParams();
  const location = useLocation();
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

  const inviteId = params.get('id') || '';
  const inviteToken = params.get('token') || '';

  const [invitation, setInvitation] = useState<StaffInvitation | null>(null);
  const [loadingInvite, setLoadingInvite] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);

  // Optional account setup for brand-new invited staff who don't use Google
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    if (!authReady || !firebaseUser || !inviteId || !inviteToken) return;
    let cancelled = false;

    const fetchInvite = async () => {
      setLoadingInvite(true);
      setError('');
      try {
        const snap = await getDoc(doc(db, 'staffInvitations', inviteId));
        if (cancelled) return;
        if (!snap.exists()) {
          setError('Invitation not found. Please request a fresh invitation from the Super Admin.');
          return;
        }
        const data = { id: snap.id, ...(snap.data() as Omit<StaffInvitation, 'id'>) };

        if (data.status === 'revoked') {
          setError('This staff invitation has been revoked by the Super Admin.');
          return;
        }
        if (data.status === 'accepted') {
          setError('This invitation has already been accepted. Please sign in at the shared login page.');
          return;
        }
        const expiresMs =
          data.expiresAtMs || (data.expiresAt ? new Date(data.expiresAt).getTime() : 0);
        if (expiresMs > 0 && Date.now() > expiresMs) {
          setError('This staff invitation has expired. Ask the Super Admin to issue a new one.');
          return;
        }
        if (data.token && data.token !== inviteToken) {
          setError('Invalid invitation token. Please open the exact invitation link provided to you.');
          return;
        }
        if ((firebaseUser.email || '').toLowerCase() !== data.email.toLowerCase()) {
          setError(
            `This invitation belongs to ${data.email}. You are signed in as ${firebaseUser.email}. Please switch accounts.`
          );
          return;
        }
        setInvitation(data);
      } catch {
        if (!cancelled) {
          setError(
            'Unable to read this invitation. Make sure you are signed in with the exact invited email address.'
          );
        }
      } finally {
        if (!cancelled) setLoadingInvite(false);
      }
    };

    void fetchInvite();
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser, inviteId, inviteToken]);

  const handleGoogleSignIn = async () => {
    setError('');
    setBusy(true);
    try {
      await signInWithGoogle(undefined, settings, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateInvitedAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, newEmail.trim(), newPassword);
      await updateProfile(cred.user, { displayName: newName.trim() });
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Delayed delivery is acceptable
      }
      await refreshAuthProfile();
      pushToast('Account created. Verify your email address to activate your invitation.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create account.';
      if (msg.includes('auth/operation-not-allowed')) {
        setError(
          'Email/Password sign-up is not yet enabled in Firebase Console. Use Continue with Google instead.'
        );
      } else if (msg.includes('auth/email-already-in-use')) {
        setError('An account with this email already exists. Please use the shared Sign In page.');
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvitation = async () => {
    if (!firebaseUser || !invitation) return;
    if (!firebaseUser.emailVerified) {
      setError('Please verify your email address before activating your staff profile.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const now = new Date().toISOString();
      const effectivePerms = resolveEffectivePermissions(
        invitation.role,
        invitation.permissions
      );
      const displayName = (
        firebaseUser.displayName ||
        invitation.fullName ||
        invitation.email.split('@')[0] ||
        'Staff Member'
      ).slice(0, 120);

      const batch = writeBatch(db);

      batch.update(doc(db, 'staffInvitations', invitation.id), {
        status: 'accepted',
        acceptedBy: firebaseUser.uid,
        acceptedAt: now,
      });

      batch.set(doc(db, 'staffProfiles', firebaseUser.uid), {
        uid: firebaseUser.uid,
        email: (firebaseUser.email || invitation.email).toLowerCase(),
        fullName: displayName,
        role: invitation.role,
        permissions: effectivePerms,
        active: true,
        invitedBy: invitation.invitedBy,
        invitationId: invitation.id,
        createdAt: now,
        updatedAt: now,
      });

      batch.update(doc(db, 'users', firebaseUser.uid), {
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
        details: `Accepted ${invitation.role} invitation for ${invitation.email}`,
        actorRole: invitation.role,
      });

      // Sign out cleanly so the newly activated staff member enters via the single shared /login page
      await logout();
      setAccepted(true);
      pushToast('Staff account activated. Please sign in through the shared login page.', 'success');
    } catch (err) {
      setError(
        err instanceof Error
          ? `Could not activate invitation: ${err.message}`
          : 'Could not activate invitation. Ensure the link has not expired or been revoked.'
      );
    } finally {
      setBusy(false);
    }
  };

  if (!inviteId || !inviteToken) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-14">
        <div className="w-full max-w-md bg-[#0D1726] border border-white/[0.09] rounded-2xl p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-[#F8FAFC] mb-2">Invalid Invitation Link</h1>
          <p className="text-sm text-[#94A3B8] mb-6 leading-relaxed">
            This invitation link is missing required verification details. Request a fresh link from the Super Admin.
          </p>
          <Link to="/login" className={primaryBtnClass}>
            Go to Sign In
          </Link>
        </div>
      </div>
    );
  }

  if (accepted) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-14">
        <div className="w-full max-w-md bg-[#0D1726] border border-white/[0.09] rounded-2xl p-8 text-center">
          <CheckCircle2 className="w-11 h-11 text-[#00D98B] mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-[#F8FAFC] mb-2">Invitation Accepted</h1>
          <p className="text-sm text-[#94A3B8] mb-6 leading-relaxed">
            Your staff role and permissions are now active. Sign in through the shared TASKPAY.COM login page to enter your assigned workspace.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login', { replace: true })}
            className={`${primaryBtnClass} w-full`}
          >
            Continue to Shared Sign In
          </button>
        </div>
      </div>
    );
  }

  const permLabels = invitation
    ? resolveEffectivePermissions(invitation.role, invitation.permissions).map(
        (k) => ALL_PERMISSIONS.find((p) => p.key === k)?.label || k
      )
    : [];

  const returnTo = `${location.pathname}${location.search}`;

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-14">
      <div className="w-full max-w-lg bg-[#0D1726] border border-white/[0.09] rounded-2xl p-8">
        <div className="mb-6">
          <BrandLogo size="md" />
          <h1 className="text-2xl font-bold text-[#F8FAFC] mt-5">
            Staff Invitation Acceptance
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1 leading-relaxed">
            Verify your invited email identity to activate your assigned role and permissions.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 text-xs text-rose-200 leading-relaxed space-y-2">
            <p>{error}</p>
            {firebaseUser && (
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

        {!authReady ? (
          <div className="py-8 text-center text-sm text-[#94A3B8]">Checking session...</div>
        ) : !firebaseUser ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={busy}
              className={`${secondaryBtnClass} w-full`}
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                />
              </svg>
              Continue with Google
            </button>

            <Link
              to="/login"
              state={{ from: returnTo }}
              className={`${primaryBtnClass} w-full`}
            >
              Sign In with Existing Account
            </Link>

            <div className="pt-2 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="w-full text-xs text-[#38BDF8] hover:underline py-2 cursor-pointer"
              >
                {showCreateForm
                  ? 'Hide new account form'
                  : 'New user? Create account with your invited email'}
              </button>

              {showCreateForm && (
                <form onSubmit={handleCreateInvitedAccount} className="mt-3 space-y-3">
                  <div>
                    <label className={labelClass}>Full Name</label>
                    <input
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className={inputClass}
                      required
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Invited Email Address</label>
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      className={inputClass}
                      required
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Create Password</label>
                    <input
                      type="password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className={inputClass}
                      required
                    />
                  </div>
                  <button type="submit" disabled={busy} className={`${primaryBtnClass} w-full`}>
                    {busy ? 'Creating account...' : 'Create Account & Verify'}
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : loadingInvite ? (
          <div className="py-8 text-center text-sm text-[#94A3B8]">Verifying invitation token...</div>
        ) : invitation ? (
          <div className="space-y-5">
            <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-5 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#94A3B8]">Invited Email</span>
                <span className="font-medium text-[#F8FAFC]">{invitation.email}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#94A3B8]">Assigned Role</span>
                <span className="font-semibold text-[#00D98B]">
                  {ROLE_LABELS[invitation.role]}
                </span>
              </div>
              {invitation.expiresAt && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#94A3B8]">Expires</span>
                  <span className="text-[#CBD5E1]">{formatDate(invitation.expiresAt)}</span>
                </div>
              )}
              <div className="pt-3 border-t border-white/[0.07]">
                <p className="text-xs text-[#94A3B8] mb-2">Granted Permissions</p>
                <div className="flex flex-wrap gap-1.5">
                  {permLabels.map((label) => (
                    <span
                      key={label}
                      className="text-[11px] text-[#CBD5E1] bg-white/[0.05] border border-white/[0.07] rounded-md px-2 py-0.5"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {!firebaseUser.emailVerified ? (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-4 space-y-3 text-xs text-amber-200">
                <div className="flex items-start gap-2.5">
                  <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    You must verify your email address ({firebaseUser.email}) before activating this staff role.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void sendVerification()}
                    className="text-[#38BDF8] font-medium hover:underline cursor-pointer"
                  >
                    Resend email
                  </button>
                  <button
                    type="button"
                    onClick={() => void refreshAuthProfile()}
                    className="text-[#00D98B] font-medium hover:underline cursor-pointer"
                  >
                    I have verified
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleAcceptInvitation()}
                disabled={busy}
                className={`${primaryBtnClass} w-full`}
              >
                <UserCheck className="w-4 h-4" />
                {busy ? 'Activating staff access...' : 'Accept Invitation & Activate Account'}
              </button>
            )}

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#00D98B] shrink-0" />
              <span>Permissions cannot be escalated beyond this invitation.</span>
            </p>
          </div>
        ) : (
          <div className="text-center pt-2">
            <Link to="/login" className={secondaryBtnClass}>
              Return to Sign In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
