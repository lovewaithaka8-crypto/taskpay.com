import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { Copy, LifeBuoy, MessageSquare, Share2, ShieldCheck } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDate, formatMoney, formatStatusLabel, getStatusColorClass } from '../../lib/constants';
import { Referral, UserRecord } from '../../lib/types';
import { EmptyState, MetricBlock, PageHeader, primaryBtnClass, secondaryBtnClass } from '../../components/UIPrimitives';

export function AgentPortal() {
  const { firebaseUser, userRecord, studentProfile } = useAuth();
  const { settings, pushToast } = usePlatform();
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [assignedClients, setAssignedClients] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const referralCode = studentProfile?.referralCode || '';
  const referralLink = referralCode
    ? `${window.location.origin}/register?ref=${encodeURIComponent(referralCode)}`
    : '';

  const loadAgentData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [refSnap, clientSnap] = await Promise.all([
        getDocs(query(collection(db, 'referrals'), where('referrerId', '==', firebaseUser.uid))),
        getDocs(query(collection(db, 'users'), where('assignedAgentId', '==', firebaseUser.uid))),
      ]);
      setReferrals(
        refSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Referral, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setAssignedClients(clientSnap.docs.map((d) => d.data() as UserRecord));
    } catch {
      // Empty states display gracefully
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadAgentData();
  }, [loadAgentData]);

  const copyValue = async (value: string, label: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      pushToast(`${label} copied to clipboard.`, 'success');
    } catch {
      pushToast(`Unable to copy ${label}.`, 'error');
    }
  };

  const pendingRefs = referrals.filter((r) => r.status === 'pending');
  const qualifiedRefs = referrals.filter((r) => r.status === 'qualified');
  const approvedRefs = referrals.filter((r) => r.status === 'approved');
  const earnedCommissions = approvedRefs
    .filter((r) => r.rewardCredited)
    .reduce((sum, r) => sum + (r.commissionAmount || 0), 0);
  const pendingCommissions = referrals
    .filter((r) => !r.rewardCredited && r.status !== 'rejected')
    .reduce((sum, r) => sum + (r.commissionAmount || 0), 0);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Agent Workplace"
        subtitle="Manage client referrals, onboarding assistance, assigned clients, and verified commission statements."
        action={
          <div className="flex flex-wrap gap-3">
            <Link to="/connect" className={primaryBtnClass}>
              <MessageSquare className="w-4 h-4" />
              TASKPAY CONNECT
            </Link>
            <Link to="/dashboard/support" className={secondaryBtnClass}>
              <LifeBuoy className="w-4 h-4" />
              Support Request
            </Link>
          </div>
        }
      />

      {/* Profile & Referral Link Card */}
      <section className="glass-panel rounded-2xl p-6 sm:p-7 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#94A3B8]">Verified Agent Profile</p>
            <h2 className="text-lg font-bold text-[#F8FAFC] mt-0.5">{userRecord?.fullName || 'Agent'}</h2>
            <p className="text-xs text-[#94A3B8] mt-1">{userRecord?.email}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void copyValue(referralCode, 'Referral code')}
              disabled={!referralCode}
              className={secondaryBtnClass}
            >
              <Copy className="w-4 h-4" /> Code: {referralCode || 'Pending'}
            </button>
            <button
              type="button"
              onClick={() => void copyValue(referralLink, 'Referral link')}
              disabled={!referralLink}
              className={primaryBtnClass}
            >
              <Share2 className="w-4 h-4" /> Copy Referral Link
            </button>
          </div>
        </div>
        {referralLink && (
          <div className="rounded-xl bg-[#070E1A] border border-white/[0.08] px-4 py-2.5 text-xs text-[#CBD5E1] break-all font-mono">
            {referralLink}
          </div>
        )}
        <p className="flex items-start gap-2 text-xs text-[#94A3B8]">
          <ShieldCheck className="w-4 h-4 text-[#00D98B] shrink-0 mt-0.5" />
          <span>
            Fraud protection active: self-referrals, duplicate referral claims, and unverified signups are automatically excluded. Commissions require eligibility qualification and administrative approval.
          </span>
        </p>
      </section>

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock label="Total Referrals" value={referrals.length} hint={`${pendingRefs.length} pending`} accent="default" />
        <MetricBlock label="Qualified / Approved" value={qualifiedRefs.length + approvedRefs.length} hint={`${approvedRefs.length} approved`} accent="blue" />
        <MetricBlock label="Earned Commissions" value={formatMoney(earnedCommissions, settings.currency)} accent="emerald" />
        <MetricBlock label="Pending Commissions" value={formatMoney(pendingCommissions, settings.currency)} accent="purple" />
      </div>

      {/* Assigned Clients */}
      <section className="space-y-4">
        <h2 className="tp-card-title text-[#F8FAFC]">Assigned Clients</h2>
        {loading ? (
          <p className="text-sm text-[#94A3B8]">Loading assigned clients...</p>
        ) : assignedClients.length === 0 ? (
          <EmptyState
            title="No assigned clients yet"
            description="Clients assigned to your agent profile by the Super Administrator appear here for onboarding assistance."
          />
        ) : (
          <div className="glass-panel rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/[0.08] text-xs text-[#94A3B8]">
                <tr>
                  <th className="px-5 py-3">Client</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {assignedClients.map((c) => (
                  <tr key={c.uid}>
                    <td className="px-5 py-3 font-medium text-[#F8FAFC]">{c.fullName}</td>
                    <td className="px-5 py-3 text-[#94A3B8]">{c.email}</td>
                    <td className="px-5 py-3 text-[#CBD5E1] capitalize">{c.role}</td>
                    <td className={`px-5 py-3 text-xs font-semibold ${getStatusColorClass(c.accountStatus)}`}>
                      {formatStatusLabel(c.accountStatus)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Referral & Commission Statements */}
      <section className="space-y-4">
        <h2 className="tp-card-title text-[#F8FAFC]">Referral Activity & Commission Statements</h2>
        {referrals.length === 0 ? (
          <EmptyState
            title="No referrals recorded yet"
            description="Share your referral link with prospective clients or students. Qualified signups and payouts are tracked transparently here."
          />
        ) : (
          <div className="glass-panel rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/[0.08] text-xs text-[#94A3B8]">
                <tr>
                  <th className="px-5 py-3">Referred User</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Commission</th>
                  <th className="px-5 py-3">Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {referrals.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-3 text-[#F8FAFC]">{r.referredStudentName || r.referredStudentEmail || r.referredStudentId}</td>
                    <td className="px-5 py-3 text-[#94A3B8]">{formatDate(r.createdAt)}</td>
                    <td className={`px-5 py-3 text-xs font-semibold ${getStatusColorClass(r.status)}`}>
                      {formatStatusLabel(r.status)}
                    </td>
                    <td className="px-5 py-3 num-currency text-[#00D98B]">
                      {formatMoney(r.commissionAmount, r.currency)}
                    </td>
                    <td className="px-5 py-3 text-xs text-[#94A3B8]">{r.rewardCredited ? 'Yes' : 'Pending'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
