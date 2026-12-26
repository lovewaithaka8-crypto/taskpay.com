import React, { useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { PageHeader, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from '../../components/UIPrimitives';

export function StudentSettings() {
  const { firebaseUser, studentProfile, sendResetEmail, sendVerification, refreshAuthProfile } = useAuth();
  const { pushToast } = usePlatform();

  const [preferredMethod, setPreferredMethod] = useState(studentProfile?.preferredPaymentMethod || 'mpesa');
  const [preferredAccount, setPreferredAccount] = useState(studentProfile?.preferredPaymentAccount || '');
  const [busy, setBusy] = useState(false);

  const handleSavePaymentDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'studentProfiles', firebaseUser.uid), {
        preferredPaymentMethod: preferredMethod,
        preferredPaymentAccount: preferredAccount.trim().slice(0, 120),
        updatedAt: new Date().toISOString(),
      });
      await refreshAuthProfile();
      pushToast('Default withdrawal preferences saved.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!firebaseUser?.email) return;
    try {
      await sendResetEmail(firebaseUser.email);
      pushToast('Password reset link sent to your email address.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not send reset email.', 'error');
    }
  };

  return (
    <div className="max-w-3xl space-y-8">
      <PageHeader title="Settings" subtitle="Manage your default payout method and account security actions." />

      <form onSubmit={handleSavePaymentDefaults} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-7 space-y-4">
        <h2 className="text-base font-bold text-[#F8FAFC]">Default Withdrawal Method</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Method</label>
            <select value={preferredMethod} onChange={(e) => setPreferredMethod(e.target.value)} className={inputClass}>
              <option value="mpesa">M-Pesa</option>
              <option value="airtel_money">Airtel Money</option>
              <option value="bank_transfer">Bank Transfer</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Account / Phone Details</label>
            <input
              value={preferredAccount}
              onChange={(e) => setPreferredAccount(e.target.value)}
              placeholder="+2547... or Bank Account"
              className={inputClass}
            />
          </div>
        </div>
        <button type="submit" disabled={busy} className={primaryBtnClass}>
          {busy ? 'Saving...' : 'Save Preferences'}
        </button>
      </form>

      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-7 space-y-4">
        <h2 className="text-base font-bold text-[#F8FAFC]">Security & Verification</h2>
        <p className="text-sm text-[#94A3B8]">
          Email status:{' '}
          <strong className={firebaseUser?.emailVerified ? 'text-[#00D98B]' : 'text-amber-400'}>
            {firebaseUser?.emailVerified ? 'Verified' : 'Not yet verified'}
          </strong>
        </p>
        <div className="flex flex-wrap gap-3">
          {!firebaseUser?.emailVerified && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await sendVerification();
                  pushToast('Verification email sent.', 'success');
                } catch {
                  pushToast('Unable to send verification email.', 'error');
                }
              }}
              className={secondaryBtnClass}
            >
              Send Verification Email
            </button>
          )}
          <button type="button" onClick={() => void handlePasswordReset()} className={secondaryBtnClass}>
            Send Password Reset Link
          </button>
        </div>
      </div>
    </div>
  );
}
