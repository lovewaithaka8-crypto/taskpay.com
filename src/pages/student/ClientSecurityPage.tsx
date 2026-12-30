import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { CheckCircle2, KeyRound, LifeBuoy, MailCheck, ShieldAlert, ShieldCheck } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime, formatStatusLabel } from '../../lib/constants';
import { ClientAccountRestriction } from '../../lib/clientManagementTypes';
import { logClientSecurityEvent } from '../../lib/clientManagementService';
import {
  EmptyState,
  LoadingRows,
  PageHeader,
  StatusText,
  dangerBtnClass,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

export function ClientSecurityPage() {
  const { firebaseUser, userRecord, effectiveRole, sendVerification, sendResetEmail, refreshAuthProfile } = useAuth();
  const { pushToast: rawPushToast } = usePlatform();
  const pushToast = (type: 'success' | 'error' | 'info', message: string) => rawPushToast(message, type);
  const [restrictions, setRestrictions] = useState<ClientAccountRestriction[]>([]);
  const [loading, setLoading] = useState(true);
  const [deactReason, setDeactReason] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    let active = true;
    (async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'clientAccountRestrictions'), where('clientId', '==', uid), limit(30))
        );
        if (active) {
          setRestrictions(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<ClientAccountRestriction, 'id'>) }))
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          );
        }
      } catch {
        // Non-fatal
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  const handleResendVerification = async () => {
    setSending(true);
    try {
      await sendVerification();
      pushToast('success', 'Verification email sent. Check your inbox.');
    } catch {
      pushToast('error', 'Could not send verification email right now.');
    } finally {
      setSending(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!firebaseUser?.email) return;
    setSending(true);
    try {
      await sendResetEmail(firebaseUser.email);
      pushToast('success', `Password reset link sent to ${firebaseUser.email}.`);
    } catch {
      pushToast('error', 'Could not send password reset email right now.');
    } finally {
      setSending(false);
    }
  };

  const handleRequestDeactivation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !deactReason.trim()) return;
    setSending(true);
    try {
      await logClientSecurityEvent({
        clientId: firebaseUser.uid,
        eventType: 'account_deactivated',
        summary: `Client requested account deactivation review: ${deactReason.trim()}`,
        severity: 'warning',
        actor: {
          uid: firebaseUser.uid,
          fullName: userRecord?.fullName || 'Client',
          role: effectiveRole,
        },
      });
      pushToast('success', 'Your deactivation request has been logged for our support team to review.');
      setDeactReason('');
    } catch {
      pushToast('error', 'Could not submit deactivation request. Please use Complaints & Support.');
    } finally {
      setSending(false);
    }
  };

  const activeRestrictions = restrictions.filter((r) => r.status === 'active');

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Account & Security"
        subtitle="Manage email verification, password reset, active account restrictions, and deactivation requests."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[#00D98B]" />
            <h2 className="font-semibold text-[#F8FAFC]">Account Status & Verification</h2>
          </div>
          <dl className="grid grid-cols-2 gap-y-2.5 text-sm">
            <dt className="text-[#94A3B8]">Account Status</dt>
            <dd><StatusText status={userRecord?.accountStatus || 'pending_approval'} /></dd>
            <dt className="text-[#94A3B8]">Email Address</dt>
            <dd className="text-[#F8FAFC] truncate">{firebaseUser?.email || '—'}</dd>
            <dt className="text-[#94A3B8]">Email Verified</dt>
            <dd className={firebaseUser?.emailVerified ? 'text-[#00D98B] font-semibold' : 'text-amber-300 font-semibold'}>
              {firebaseUser?.emailVerified ? 'Verified' : 'Not Verified'}
            </dd>
            <dt className="text-[#94A3B8]">Workplace Activated</dt>
            <dd className="text-[#F8FAFC]">{userRecord?.workplaceActivated ? 'Yes' : 'Pending'}</dd>
          </dl>
          <div className="flex flex-wrap gap-2.5 pt-2">
            {!firebaseUser?.emailVerified && (
              <>
                <button type="button" disabled={sending} onClick={() => void handleResendVerification()} className={primaryBtnClass}>
                  <MailCheck className="w-4 h-4" /> Resend Verification Email
                </button>
                <button type="button" onClick={() => void refreshAuthProfile()} className={secondaryBtnClass}>
                  I Have Verified
                </button>
              </>
            )}
            <button type="button" disabled={sending} onClick={() => void handlePasswordReset()} className={secondaryBtnClass}>
              <KeyRound className="w-4 h-4" /> Reset Password
            </button>
          </div>
        </div>

        <form onSubmit={handleRequestDeactivation} className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-400" />
            <h2 className="font-semibold text-[#F8FAFC]">Request Account Deactivation</h2>
          </div>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Deactivating your account pauses portal access. Completed payment records and compliance audit logs are retained as required by platform policy.
          </p>
          <div>
            <label className={labelClass}>Reason for request</label>
            <textarea
              rows={3}
              className={inputClass}
              placeholder="Explain why you would like to deactivate your account..."
              value={deactReason}
              onChange={(e) => setDeactReason(e.target.value)}
              required
            />
          </div>
          <button type="submit" disabled={sending} className={dangerBtnClass}>
            Submit Deactivation Request
          </button>
        </form>
      </div>

      <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-semibold text-[#F8FAFC]">Account Restrictions & Notices</h2>
          <Link to="/dashboard/complaints" className="text-xs font-medium text-[#00D98B] hover:underline inline-flex items-center gap-1">
            <LifeBuoy className="w-3.5 h-3.5" /> Need Help?
          </Link>
        </div>
        {loading ? (
          <LoadingRows rows={2} />
        ) : activeRestrictions.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="w-8 h-8 text-[#00D98B]" />}
            title="No active restrictions"
            description="Your account is in good standing with no active feature restrictions."
          />
        ) : (
          <div className="space-y-3">
            {activeRestrictions.map((r) => (
              <div key={r.id} className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-4 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-amber-200">{formatStatusLabel(r.restrictionType)}</span>
                  <span className="text-[#94A3B8]">{formatDateTime(r.effectiveAt)}</span>
                </div>
                <p className="text-[#F8FAFC]">{r.clientExplanation}</p>
                {r.affectedFeatures?.length > 0 && (
                  <p className="text-[#CBD5E1]">Affected features: {r.affectedFeatures.map((f) => formatStatusLabel(f)).join(', ')}</p>
                )}
                {r.expiresAt && <p className="text-[#94A3B8]">Scheduled review/expiry: {formatDateTime(r.expiresAt)}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
