import React, { useEffect, useState } from 'react';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { Lock } from 'lucide-react';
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

  const [taskUpdates, setTaskUpdates] = useState(true);
  const [platformUpdates, setPlatformUpdates] = useState(true);
  const [marketingAnnouncements, setMarketingAnnouncements] = useState(false);
  const [savingEmailPrefs, setSavingEmailPrefs] = useState(false);

  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;
    getDoc(doc(db, 'emailPreferences', firebaseUser.uid))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const d = snap.data();
        setTaskUpdates(d['taskUpdates'] !== false);
        setPlatformUpdates(d['platformUpdates'] !== false);
        setMarketingAnnouncements(d['marketingAnnouncements'] === true);
      })
      .catch(() => {
        // Use safe defaults when not yet created
      });
    return () => {
      active = false;
    };
  }, [firebaseUser]);

  const handleSaveEmailPrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSavingEmailPrefs(true);
    try {
      await setDoc(doc(db, 'emailPreferences', firebaseUser.uid), {
        userId: firebaseUser.uid,
        transactionalEmails: true,
        securityAlerts: true,
        paymentNotifications: true,
        taskUpdates,
        platformUpdates,
        marketingAnnouncements,
        updatedAt: new Date().toISOString(),
      });
      pushToast('Email notification preferences saved.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save email preferences.', 'error');
    } finally {
      setSavingEmailPrefs(false);
    }
  };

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
      <PageHeader title="Settings" subtitle="Manage your default payout method, email preferences, and account security actions." />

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

      <form onSubmit={handleSaveEmailPrefs} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-7 space-y-5">
        <div>
          <h2 className="text-base font-bold text-[#F8FAFC]">Email Notifications</h2>
          <p className="text-xs text-[#94A3B8] mt-1">
            Control optional updates while keeping essential transactional, payment, and security alerts active.
          </p>
        </div>

        <div className="space-y-3 border-b border-white/[0.07] pb-4 text-xs">
          {[
            'Transactional Emails (submissions, approvals, rejections, task completion)',
            'Payment & Wallet Notifications (activations, withdrawals, verified earnings)',
            'Security & Account Alerts (new logins, password changes, suspensions)',
          ].map((label) => (
            <div key={label} className="flex items-center justify-between gap-3 text-[#CBD5E1]">
              <span>{label}</span>
              <span className="inline-flex items-center gap-1 text-[#00D98B] font-semibold shrink-0">
                <Lock className="w-3.5 h-3.5" /> Required
              </span>
            </div>
          ))}
        </div>

        <div className="space-y-3 text-sm">
          <label className="flex items-center justify-between gap-3 text-[#CBD5E1] cursor-pointer">
            <span>Task availability, proposal updates & deadline reminders</span>
            <input
              type="checkbox"
              checked={taskUpdates}
              onChange={(e) => setTaskUpdates(e.target.checked)}
              className="w-4 h-4 accent-[#00D98B]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-[#CBD5E1] cursor-pointer">
            <span>Platform & profile update summaries</span>
            <input
              type="checkbox"
              checked={platformUpdates}
              onChange={(e) => setPlatformUpdates(e.target.checked)}
              className="w-4 h-4 accent-[#00D98B]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-[#CBD5E1] cursor-pointer">
            <span>Optional announcements & news</span>
            <input
              type="checkbox"
              checked={marketingAnnouncements}
              onChange={(e) => setMarketingAnnouncements(e.target.checked)}
              className="w-4 h-4 accent-[#00D98B]"
            />
          </label>
        </div>

        <button type="submit" disabled={savingEmailPrefs} className={primaryBtnClass}>
          {savingEmailPrefs ? 'Saving...' : 'Save Email Preferences'}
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
