import React, { useEffect, useState } from 'react';
import { collection, doc, getDocs, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDate, formatMoney } from '../../lib/constants';
import { Referral } from '../../lib/types';
import { approveReferralRewardAtomic } from '../../lib/firestoreService';
import { EmptyState, LoadingRows, PageHeader, StatusText, dangerBtnClass, primaryBtnClass } from '../../components/UIPrimitives';

export function AdminReferrals() {
  const { effectiveRole } = useAuth();
  const { pushToast } = usePlatform();
  const [items, setItems] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    try {
      const snap = await getDocs(collection(db, 'referrals'));
      setItems(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Referral, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleApprove = async (r: Referral) => {
    setBusyId(r.id);
    try {
      const res = await approveReferralRewardAtomic({ referral: r, actorRole: effectiveRole });
      pushToast(
        res.alreadyCredited ? 'Already credited.' : 'Referral reward credited to referrer wallet.',
        res.alreadyCredited ? 'info' : 'success'
      );
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Approval failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (r: Referral) => {
    setBusyId(r.id);
    try {
      await updateDoc(doc(db, 'referrals', r.id), {
        status: 'rejected',
        updatedAt: new Date().toISOString(),
      });
      pushToast('Referral rejected.', 'info');
      await load();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Referral Management"
        subtitle="Review invited student registrations and approve commissions only for verified, qualified referrals."
      />

      {loading ? (
        <LoadingRows rows={4} />
      ) : items.length === 0 ? (
        <EmptyState title="No referrals recorded yet" description="Qualified referral registrations will appear here." />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.08]">
                  <th className="px-5 py-3.5 font-medium">Invited Student</th>
                  <th className="px-5 py-3.5 font-medium">Code</th>
                  <th className="px-5 py-3.5 font-medium">Joined</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium text-right">Commission</th>
                  <th className="px-5 py-3.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {items.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-medium text-[#F8FAFC]">{r.referredStudentName || 'Student'}</p>
                      <p className="text-[#94A3B8]">{r.referredStudentEmail}</p>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#38BDF8]">{r.referralCode}</td>
                    <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums">{formatDate(r.createdAt)}</td>
                    <td className="px-5 py-3.5"><StatusText status={r.status} /></td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-[#00D98B] tabular-nums">
                      {formatMoney(r.commissionAmount, r.currency)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {!r.rewardCredited && r.status !== 'rejected' ? (
                        <div className="inline-flex gap-2">
                          <button type="button" disabled={busyId === r.id} onClick={() => void handleApprove(r)} className={`${primaryBtnClass} py-1.5 px-3 text-xs`}>
                            Approve & Pay
                          </button>
                          <button type="button" disabled={busyId === r.id} onClick={() => void handleReject(r)} className={`${dangerBtnClass} py-1.5 px-3 text-xs`}>
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-[#64748B]">Done</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
