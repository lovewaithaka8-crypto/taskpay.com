import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  FileText,
  ShieldCheck,
  Users,
  Wallet as WalletIcon,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { formatMoney } from '../../lib/constants';
import { Wallet, Withdrawal } from '../../lib/types';
import { LoadingRows, MetricBlock, PageHeader } from '../../components/UIPrimitives';

export function FinanceOfficerDashboard() {
  const { staffProfile, isSuperAdmin, hasPermission } = useAuth();
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      const [wRes, wdRes] = await Promise.allSettled([
        getDocs(collection(db, 'wallets')),
        getDocs(collection(db, 'withdrawals')),
      ]);
      if (!active) return;
      if (wRes.status === 'fulfilled') setWallets(wRes.value.docs.map((d) => d.data() as Wallet));
      if (wdRes.status === 'fulfilled') {
        setWithdrawals(
          wdRes.value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Withdrawal, 'id'>) }))
        );
      }
      setLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingRows rows={5} />;

  const limitUsd = staffProfile?.paymentApprovalLimit;
  const totalWalletUsd = wallets.reduce((s, w) => s + (w.availableBalance || 0), 0);
  const pendingWds = withdrawals.filter((w) => w.status === 'pending' || w.status === 'under_review');
  const approvedWds = withdrawals.filter((w) => w.status === 'approved' || w.status === 'processing');
  const paidWds = withdrawals.filter((w) => w.status === 'paid');
  const failedWds = withdrawals.filter((w) => w.status === 'failed');

  const pendingTotal = pendingWds.reduce((s, w) => s + (w.amount || 0), 0);
  const paidTotal = paidWds.reduce((s, w) => s + (w.amount || 0), 0);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Finance Officer Workplace"
        subtitle="Review USD wallet liabilities, manage multi-gateway withdrawals within your assigned approval limit, and reconcile payouts."
      />

      {/* Assigned Payment Approval Limit Banner */}
      <div className="rounded-2xl bg-[#0D1726] border border-[#00D98B]/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#00D98B]/12 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#00D98B]" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#00D98B]">
              Authorized Payment Approval Limit
            </p>
            <p className="text-lg font-mono font-bold text-[#F8FAFC] mt-0.5 tabular-nums">
              {isSuperAdmin || !limitUsd || limitUsd <= 0
                ? 'Unrestricted (Super Admin Control)'
                : `${formatMoney(limitUsd, 'USD')} per single withdrawal`}
            </p>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Requests exceeding your limit require escalation to a Super Administrator and are enforced automatically by Firestore security rules.
            </p>
          </div>
        </div>
        <Link
          to="/staff/finance/ledger"
          className="inline-flex items-center gap-2 rounded-xl bg-[#00D98B] px-4 py-2.5 text-xs font-semibold text-[#050A12] hover:bg-[#00c47d] whitespace-nowrap shrink-0"
        >
          Open Finance Control Centre
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock
          label="Total Wallet Liabilities"
          value={formatMoney(totalWalletUsd, 'USD')}
          hint={`${wallets.length} student wallets`}
          accent="emerald"
        />
        <MetricBlock
          label="Pending Review Queue"
          value={pendingWds.length}
          hint={`${formatMoney(pendingTotal, 'USD')} total requested`}
          accent="blue"
        />
        <MetricBlock
          label="Approved / Processing"
          value={approvedWds.length}
          hint="Awaiting confirmed payout ref"
          accent="purple"
        />
        <MetricBlock
          label="Confirmed Paid"
          value={formatMoney(paidTotal, 'USD')}
          hint={`${paidWds.length} paid · ${failedWds.length} failed`}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Link
          to="/staff/finance/ledger"
          className="group bg-[#0D1726] border border-white/[0.08] hover:border-[#00D98B]/35 rounded-2xl p-5 space-y-2 transition-colors"
        >
          <BarChart3 className="w-5 h-5 text-[#00D98B]" />
          <h3 className="text-sm font-bold text-[#F8FAFC] group-hover:text-[#00D98B]">
            Full USD Finance Centre
          </h3>
          <p className="text-xs text-[#94A3B8]">
            Gateways, collections, payouts, FX rates, reconciliation, refunds, and audit logs.
          </p>
        </Link>

        {hasPermission('manage_withdrawals') && (
          <Link
            to="/staff/withdrawals"
            className="group bg-[#0D1726] border border-white/[0.08] hover:border-[#38BDF8]/35 rounded-2xl p-5 space-y-2 transition-colors"
          >
            <ArrowLeftRight className="w-5 h-5 text-[#38BDF8]" />
            <h3 className="text-sm font-bold text-[#F8FAFC] group-hover:text-[#38BDF8]">
              Withdrawal Queue
            </h3>
            <p className="text-xs text-[#94A3B8]">
              Approve eligible payouts and confirm payment references within your limit.
            </p>
          </Link>
        )}

        {(hasPermission('manage_wallets') || hasPermission('view_wallets')) && (
          <Link
            to="/staff/wallets"
            className="group bg-[#0D1726] border border-white/[0.08] hover:border-[#8B5CF6]/35 rounded-2xl p-5 space-y-2 transition-colors"
          >
            <WalletIcon className="w-5 h-5 text-[#8B5CF6]" />
            <h3 className="text-sm font-bold text-[#F8FAFC] group-hover:text-[#8B5CF6]">
              Student Wallets
            </h3>
            <p className="text-xs text-[#94A3B8]">
              Inspect USD wallet balances and apply reason-logged adjustments where permitted.
            </p>
          </Link>
        )}

        {hasPermission('manage_referrals') && (
          <Link
            to="/staff/referrals"
            className="group bg-[#0D1726] border border-white/[0.08] hover:border-[#00D98B]/35 rounded-2xl p-5 space-y-2 transition-colors"
          >
            <Users className="w-5 h-5 text-[#00D98B]" />
            <h3 className="text-sm font-bold text-[#F8FAFC] group-hover:text-[#00D98B]">
              Referral Commissions
            </h3>
            <p className="text-xs text-[#94A3B8]">
              Verify qualifying referrals and credit USD commissions.
            </p>
          </Link>
        )}

        {hasPermission('export_reports') && (
          <Link
            to="/staff/reports"
            className="group bg-[#0D1726] border border-white/[0.08] hover:border-[#38BDF8]/35 rounded-2xl p-5 space-y-2 transition-colors"
          >
            <FileText className="w-5 h-5 text-[#38BDF8]" />
            <h3 className="text-sm font-bold text-[#F8FAFC] group-hover:text-[#38BDF8]">
              Financial Reports & CSV
            </h3>
            <p className="text-xs text-[#94A3B8]">
              Export printable summaries and CSV transaction ledgers.
            </p>
          </Link>
        )}
      </div>
    </div>
  );
}
