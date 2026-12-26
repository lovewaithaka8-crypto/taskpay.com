import React, { useEffect, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { CheckCircle2, KeyRound, ShieldAlert } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { ROLE_LABELS } from '../../lib/constants';
import { ALL_PERMISSIONS } from '../../lib/permissions';
import { logAuditEvent } from '../../lib/firestoreService';
import {
  PageHeader,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

export function StaffAccountSettings() {
  const {
    firebaseUser,
    staffProfile,
    userRecord,
    effectiveRole,
    effectivePermissions,
    refreshAuthProfile,
    sendResetEmail,
  } = useAuth();
  const { pushToast } = usePlatform();

  const [fullName, setFullName] = useState(staffProfile?.fullName || userRecord?.fullName || '');
  const [phone, setPhone] = useState(staffProfile?.phone || userRecord?.phone || '');
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  useEffect(() => {
    setFullName(staffProfile?.fullName || userRecord?.fullName || '');
    setPhone(staffProfile?.phone || userRecord?.phone || '');
  }, [staffProfile, userRecord]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!fullName.trim()) {
      pushToast('Full name is required.', 'error');
      return;
    }
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const cleanName = fullName.trim().slice(0, 120);
      const cleanPhone = phone.trim().slice(0, 40);

      await updateDoc(doc(db, 'staffProfiles', firebaseUser.uid), {
        fullName: cleanName,
        phone: cleanPhone,
        updatedAt: now,
      });
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        fullName: cleanName,
        phone: cleanPhone,
        updatedAt: now,
      });
      await logAuditEvent({
        action: 'staff_profile_updated',
        targetType: 'staffProfiles',
        targetId: firebaseUser.uid,
        details: 'Updated staff profile details',
        actorRole: effectiveRole,
      });
      await refreshAuthProfile();
      pushToast('Staff profile updated.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update profile.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSendReset = async () => {
    if (!firebaseUser?.email) return;
    setResetBusy(true);
    try {
      await sendResetEmail(firebaseUser.email);
      pushToast(`Password reset link sent to ${firebaseUser.email}.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not send reset email.', 'error');
    } finally {
      setResetBusy(false);
    }
  };

  const permLabels = ALL_PERMISSIONS.filter((p) => effectivePermissions.includes(p.key));

  return (
    <div className="space-y-8 max-w-3xl">
      <PageHeader
        title="Staff Account Settings"
        subtitle="Manage your personal contact information, review your assigned permissions, and secure your staff credentials."
      />

      <form
        onSubmit={handleSave}
        className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-5"
      >
        <h2 className="text-base font-bold text-[#F8FAFC]">Profile Information</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Full Name</label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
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
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Verified Email (Read-only)</label>
            <input
              value={firebaseUser?.email || ''}
              className={`${inputClass} opacity-75 cursor-not-allowed`}
              readOnly
            />
          </div>
          <div>
            <label className={labelClass}>Assigned Role (Admin-Controlled)</label>
            <input
              value={ROLE_LABELS[effectiveRole] || effectiveRole}
              className={`${inputClass} opacity-75 cursor-not-allowed`}
              readOnly
            />
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {firebaseUser?.emailVerified ? (
            <span className="inline-flex items-center gap-1.5 text-[#00D98B]">
              <CheckCircle2 className="w-4 h-4" />
              Email address verified
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-amber-400">
              <ShieldAlert className="w-4 h-4" />
              Email address not yet verified
            </span>
          )}
        </div>

        <button type="submit" disabled={busy} className={primaryBtnClass}>
          {busy ? 'Saving...' : 'Save Changes'}
        </button>
      </form>

      <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-[#F8FAFC]">Password & Security</h2>
        <p className="text-xs text-[#94A3B8] leading-relaxed">
          Send a secure password reset email to {firebaseUser?.email}. For role or permission changes, contact a Super Administrator.
        </p>
        <button
          type="button"
          onClick={() => void handleSendReset()}
          disabled={resetBusy}
          className={secondaryBtnClass}
        >
          <KeyRound className="w-4 h-4" />
          {resetBusy ? 'Sending...' : 'Send Password Reset Email'}
        </button>
      </div>

      <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-[#F8FAFC]">
          Assigned Module Permissions ({permLabels.length})
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {permLabels.map((perm) => (
            <div
              key={perm.key}
              className="rounded-xl bg-[#080F1B] border border-white/[0.06] px-3.5 py-2.5"
            >
              <p className="text-xs font-semibold text-[#F8FAFC]">{perm.label}</p>
              <p className="text-[11px] text-[#94A3B8] mt-0.5">{perm.description}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
