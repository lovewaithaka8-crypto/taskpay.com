import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { Copy, Check } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDate, formatMoney } from '../../lib/constants';
import { Referral } from '../../lib/types';
import { EmptyState, LoadingRows, MetricBlock, PageHeader, StatusText, secondaryBtnClass } from '../../components/UIPrimitives';

export function StudentReferrals() {
  const { firebaseUser, studentProfile } = useAuth();
  const { settings, pushToast } = usePlatform();
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    let active = true;
    async function load() {
      try {
        const snap = await getDocs(
          query(collection(db, 'referrals'), where('referrerId', '==', firebaseUser!.uid), limit(100))
        );
        if (!active) return;
        setReferrals(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Referral, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  const code = studentProfile?.referralCode || '';
  const shareLink = `${window.location.origin}/register?ref=${code}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      pushToast('Referral link copied.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      pushToast('Could not copy automatically. Copy the link manually.', 'info');
    }
  };

  if (loading) return <LoadingRows rows={4} />;

  const qualifiedCount = referrals.filter((r) => r.status === 'qualified' || r.status === 'approved').length;
  const totalEarned = referrals
    .filter((r) => r.rewardCredited)
    .reduce((sum, r) => sum + (Number(r.commissionAmount) || 0), 0);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Referral Programme"
        subtitle={`Share your unique link. Commissions (${formatMoney(settings.referralCommission, settings.currency)}) are awarded only after invited students qualify and pass admin approval — never for clicks alone.`}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricBlock label="Invited Registrations" value={referrals.length} />
        <MetricBlock label="Qualified / Approved" value={qualifiedCount} accent="blue" />
        <MetricBlock label="Referral Rewards Earned" value={formatMoney(totalEarned, settings.currency)} accent="emerald" />
      </div>

      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <div>
          <p className="text-xs font-medium text-[#94A3B8] mb-1">Your Unique Referral Code</p>
          <p className="text-2xl font-mono font-bold text-[#00D98B] tracking-wider">{code || '—'}</p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <input
            readOnly
            value={shareLink}
            className="flex-1 rounded-xl bg-[#080F1B] border border-white/[0.1] px-4 py-2.5 text-xs font-mono text-[#CBD5E1]"
          />
          <button type="button" onClick={() => void handleCopy()} className={secondaryBtnClass}>
            {copied ? <Check className="w-4 h-4 text-[#00D98B]" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy Link'}
          </button>
        </div>
      </div>

      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08]">
          <h2 className="text-base font-bold text-[#F8FAFC]">Referral History</h2>
        </div>
        {referrals.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No referred students yet"
              description="Share your referral link with classmates. Self-referrals and duplicate accounts are automatically blocked."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3 font-medium">Invited Student</th>
                  <th className="px-5 py-3 font-medium">Joined</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {referrals.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-medium text-[#F8FAFC]">{r.referredStudentName || 'Student'}</p>
                      <p className="text-[#94A3B8]">{r.referredStudentEmail}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums">{formatDate(r.createdAt)}</td>
                    <td className="px-5 py-3.5">
                      <StatusText status={r.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-[#00D98B] tabular-nums">
                      {formatMoney(r.commissionAmount, r.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
