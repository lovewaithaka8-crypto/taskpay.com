import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Search } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime, formatMoney, formatStatusLabel } from '../../lib/constants';
import { Wallet, WalletTransaction } from '../../lib/types';
import { EmptyState, LoadingRows, MetricBlock, PageHeader, StatusText, inputClass } from '../../components/UIPrimitives';
import { UnifiedDepositPanel } from '../../components/payments/UnifiedDepositPanel';

export function StudentWallet() {
  const { firebaseUser } = useAuth();
  const { settings } = usePlatform();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [filterType, setFilterType] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showDeposit, setShowDeposit] = useState(() =>
    typeof window !== 'undefined' && window.location.search.includes('depositRef=')
  );

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    const uid = firebaseUser.uid;
    const unsubWallet = onSnapshot(doc(db, 'wallets', uid), (snap) => {
      setWallet(snap.exists() ? (snap.data() as Wallet) : null);
    });
    const unsubTxs = onSnapshot(
      query(collection(db, 'walletTransactions'), where('studentId', '==', uid), limit(200)),
      (snap) => {
        setTransactions(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as WalletTransaction) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return () => {
      unsubWallet();
      unsubTxs();
    };
  }, [firebaseUser?.uid]);

  if (loading) return <LoadingRows rows={5} />;

  const currency = wallet?.currency || settings.currency || 'USD';
  const sumByType = (t: WalletTransaction['type']) =>
    transactions
      .filter((tx) => tx.type === t && tx.status === 'completed' && tx.amount > 0)
      .reduce((acc, tx) => acc + (Number(tx.usdAmount ?? tx.amount) || 0), 0);

  const assignmentEarnings = wallet?.totalAssignmentEarnings ?? sumByType('assignment_reward');
  const videoEarnings = wallet?.totalVideoEarnings ?? sumByType('video_reward');
  const referralEarnings = wallet?.totalReferralEarnings ?? sumByType('referral_reward');

  const q = search.trim().toLowerCase();
  const visible = transactions.filter((t) => {
    const matchType = filterType === 'all' || t.type === filterType;
    const matchQ =
      !q ||
      t.transactionId.toLowerCase().includes(q) ||
      (t.reference || '').toLowerCase().includes(q) ||
      (t.providerReference || '').toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q);
    return matchType && matchQ;
  });

  const filterTypes = [
    'all',
    'assignment_reward',
    'video_reward',
    'referral_reward',
    'withdrawal',
    'payout_failed_release',
    'collection_deposit',
    'refund',
    'conversion_fee',
    'admin_adjustment',
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="My Wallet"
        subtitle={`Primary accounting currency: ${currency} (${currency === 'USD' ? '$' : currency}). Balances update live from an immutable, auditable ledger.`}
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowDeposit((v) => !v)}
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#38BDF8] text-[#050A12] text-sm font-semibold hover:bg-[#0ea5e9] cursor-pointer"
            >
              {showDeposit ? 'Hide Deposit Form' : 'Fund Wallet'}
            </button>
            <Link
              to="/dashboard/withdrawals"
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold hover:bg-[#00c47d]"
            >
              Withdraw Funds
            </Link>
          </div>
        }
      />

      {showDeposit && <UnifiedDepositPanel />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock
          label="Available Balance"
          value={formatMoney(wallet?.availableBalance || 0, currency)}
          hint={wallet?.reservedBalance ? `${formatMoney(wallet.reservedBalance, currency)} reserved` : 'Ready to withdraw'}
          accent="emerald"
        />
        <MetricBlock label="Pending Earnings" value={formatMoney(wallet?.pendingBalance || 0, currency)} accent="blue" />
        <MetricBlock label="Lifetime Earnings" value={formatMoney(wallet?.totalEarned || 0, currency)} />
        <MetricBlock label="Total Withdrawn" value={formatMoney(wallet?.totalWithdrawn || 0, currency)} accent="purple" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0D1726]/90 border border-white/[0.07] rounded-2xl p-5">
          <p className="text-xs text-[#94A3B8]">Assignment Earnings</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#00D98B] mt-1.5">
            {formatMoney(assignmentEarnings, 'USD')}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">Approved digital tasks & research assistance</p>
        </div>
        <div className="bg-[#0D1726]/90 border border-white/[0.07] rounded-2xl p-5">
          <p className="text-xs text-[#94A3B8]">Video Earnings</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#38BDF8] mt-1.5">
            {formatMoney(videoEarnings, 'USD')}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">Verified sponsored & educational videos</p>
        </div>
        <div className="bg-[#0D1726]/90 border border-white/[0.07] rounded-2xl p-5">
          <p className="text-xs text-[#94A3B8]">Referral Earnings</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#C4B5FD] mt-1.5">
            {formatMoney(referralEarnings, 'USD')}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">Approved qualifying referral commissions</p>
        </div>
      </div>

      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#F8FAFC]">Transaction Ledger</h2>
            <div className="relative sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, ref, or note..."
                className={`${inputClass} pl-8 py-2 text-xs`}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {filterTypes.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setFilterType(type)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  filterType === type
                    ? 'bg-[#00D98B]/15 text-[#00D98B]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
                }`}
              >
                {type === 'all' ? 'All' : formatStatusLabel(type)}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No transactions recorded"
              description="Approved assignment rewards, video rewards, referrals, and confirmed withdrawals will appear here with unique transaction IDs."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3.5 font-medium">Transaction ID</th>
                  <th className="px-5 py-3.5 font-medium">Type</th>
                  <th className="px-5 py-3.5 font-medium">Description</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium">Date</th>
                  <th className="px-5 py-3.5 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {visible.map((tx) => {
                  const hasFx =
                    (tx.originalCurrency && tx.originalCurrency !== tx.currency) ||
                    (typeof tx.usdAmount === 'number' && tx.currency !== 'USD');
                  return (
                    <tr key={tx.transactionId}>
                      <td className="px-5 py-3.5 font-mono text-[11px] text-[#94A3B8] whitespace-nowrap">
                        {tx.transactionId}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#CBD5E1] whitespace-nowrap">
                        {formatStatusLabel(tx.type)}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#F8FAFC]">
                        <p>{tx.description}</p>
                        <p className="text-[11px] text-[#64748B] font-mono">
                          Ref: {tx.reference}
                          {tx.providerReference ? ` · Provider: ${tx.providerReference}` : ''}
                        </p>
                        {hasFx && (
                          <p className="text-[11px] text-[#38BDF8] font-mono mt-0.5">
                            Original: {formatMoney(tx.originalAmount ?? tx.amount, tx.originalCurrency || tx.currency)}
                            {tx.exchangeRate ? ` · Rate: ${tx.exchangeRate}` : ''}
                            {typeof tx.usdAmount === 'number' ? ` · USD Eq: ${formatMoney(tx.usdAmount, 'USD')}` : ''}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusText status={tx.status} />
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
                        {formatDateTime(tx.createdAt)}
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                          tx.amount >= 0 ? 'text-[#00D98B]' : 'text-rose-400'
                        }`}
                      >
                        {tx.amount >= 0 ? '+' : ''}
                        {formatMoney(tx.amount, tx.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
