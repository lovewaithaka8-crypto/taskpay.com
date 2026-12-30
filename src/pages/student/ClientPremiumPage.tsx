import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { CheckCircle2, Crown, CreditCard } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { formatDateTime, formatMoney, formatStatusLabel } from '../../lib/constants';
import { ClientManagementRecord } from '../../lib/clientManagementTypes';
import { createDefaultClientManagementRecord } from '../../lib/clientManagementUtils';
import { EmptyState, LoadingRows, PageHeader, StatusText, primaryBtnClass } from '../../components/UIPrimitives';

export function ClientPremiumPage() {
  const { firebaseUser, userRecord } = useAuth();
  const [mgmt, setMgmt] = useState<ClientManagementRecord | null>(null);
  const [payments, setPayments] = useState<Array<Record<string, any>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    let active = true;
    (async () => {
      try {
        const [mSnap, paySnap] = await Promise.all([
          getDoc(doc(db, 'clientManagementRecords', uid)).catch(() => null),
          getDocs(query(collection(db, 'activationPayments'), where('userId', '==', uid), limit(30))).catch(() => null),
        ]);
        if (!active) return;
        setMgmt(
          mSnap?.exists()
            ? { ...createDefaultClientManagementRecord(uid), ...(mSnap.data() as Partial<ClientManagementRecord>), clientId: uid }
            : createDefaultClientManagementRecord(uid)
        );
        setPayments(
          (paySnap?.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, any>) })) || []).sort(
            (a: Record<string, any>, b: Record<string, any>) =>
              String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
          )
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Premium Membership"
        subtitle="Inspect your current membership entitlements, activation status, waivers, and verified payment history."
        action={
          !userRecord?.workplaceActivated ? (
            <Link to="/activate-workplace" className={primaryBtnClass}>
              <Crown className="w-4 h-4" /> Activate Workplace
            </Link>
          ) : undefined
        }
      />

      {loading ? (
        <LoadingRows rows={4} />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-5">
              <p className="text-xs text-[#94A3B8]">Current Plan</p>
              <p className="text-2xl font-bold text-[#F8FAFC] capitalize mt-1">{mgmt?.planType || 'free'}</p>
              <p className="text-xs text-[#00D98B] mt-1">{formatStatusLabel(mgmt?.premiumStatus || 'inactive')}</p>
            </div>
            <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-5">
              <p className="text-xs text-[#94A3B8]">Workplace Activation</p>
              <p className="text-2xl font-bold text-[#F8FAFC] mt-1">
                {userRecord?.workplaceActivated ? 'Active' : 'Pending'}
              </p>
              <p className="text-xs text-[#94A3B8] mt-1">
                {mgmt?.activationFeeWaived ? 'Activation fee waived by admin' : userRecord?.workplaceActivatedAt ? `Activated ${formatDateTime(userRecord.workplaceActivatedAt)}` : 'Payment required if enabled by policy'}
              </p>
            </div>
            <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-5">
              <p className="text-xs text-[#94A3B8]">Expiry / Renewal</p>
              <p className="text-lg font-bold text-[#F8FAFC] mt-1">
                {mgmt?.premiumExpiresAt ? formatDateTime(mgmt.premiumExpiresAt) : 'No expiry set'}
              </p>
              <p className="text-xs text-[#94A3B8] mt-1">
                Discount: {mgmt?.discountPercent || 0}%
              </p>
            </div>
          </div>

          <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-3">
            <h2 className="font-semibold text-[#F8FAFC]">Included Entitlements</h2>
            <ul className="space-y-2 text-sm text-[#CBD5E1]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#00D98B]" /> Full task posting, proposal management, and workplace tracking
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#00D98B]" /> Verified Paystack deposit & withdrawal ledger access
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#00D98B]" /> Direct video assessment workspace and digital signature confirmation
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#00D98B]" /> Private complaints resolution & support centre access
              </li>
            </ul>
          </div>

          <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h2 className="font-semibold text-[#F8FAFC]">Membership & Activation Payments</h2>
            {payments.length === 0 ? (
              <EmptyState
                icon={<CreditCard className="w-8 h-8" />}
                title="No membership payments recorded"
                description="Verified Paystack activation or subscription receipts will appear here once completed."
              />
            ) : (
              <div className="space-y-2.5">
                {payments.map((p) => (
                  <div key={p.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#F8FAFC]">Ref: {p.reference || p.id}</p>
                      <p className="text-[#94A3B8]">{formatDateTime(p.createdAt)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[#00D98B]">{formatMoney(Number(p.amount || 0), p.currency || 'KES')}</p>
                      <StatusText status={p.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
