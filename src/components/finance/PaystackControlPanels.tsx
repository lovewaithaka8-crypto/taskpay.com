import React, { useState } from 'react';
import { RefreshCw, RotateCcw, ShieldAlert } from 'lucide-react';
import { formatDateTime } from '../../lib/constants';
import {
  adminAdjustWallet,
  initiateAdminRefund,
  requeryDva,
  runPaystackReconciliation,
} from '../../lib/paystackClient';
import {
  DedicatedVirtualAccountRecord,
  PaystackFinanceOverview,
  PaystackReconciliationReport,
  PaystackTransactionRecord,
  WalletDepositRecord,
} from '../../lib/types';
import {
  EmptyState,
  MetricBlock,
  StatusText,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../UIPrimitives';

function fmt(amount: number | undefined, curr = 'KES'): string {
  return `${curr} ${Number(amount || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function PaystackOverviewPanel({
  overview,
  onRefresh,
}: {
  overview: PaystackFinanceOverview | null;
  onRefresh: () => void;
}) {
  const m = overview?.metrics;
  const mode = overview?.integration?.keyMode || 'unconfigured';
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0D1726] border border-white/[0.08] rounded-2xl p-5">
        <div>
          <p className="text-xs text-[#94A3B8]">Paystack Environment Mode</p>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-lg font-bold text-[#F8FAFC] uppercase">{mode}</span>
            {mode === 'test' && (
              <span className="text-xs text-amber-300">Test mode — no real money moves.</span>
            )}
            {mode === 'unconfigured' && (
              <span className="text-xs text-amber-300">Server credentials awaiting configuration.</span>
            )}
          </div>
        </div>
        <button type="button" onClick={onRefresh} className={secondaryBtnClass}>
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Live Metrics
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock label="Total Verified Deposits" value={fmt(m?.totalVerifiedDeposits)} accent="emerald" />
        <MetricBlock label="Total Paid Withdrawals" value={fmt(m?.totalWithdrawals)} accent="purple" />
        <MetricBlock label="Pending Withdrawals" value={String(m?.pendingWithdrawals ?? 0)} accent="blue" />
        <MetricBlock label="Successful Transfers" value={String(m?.successfulTransfers ?? 0)} accent="emerald" />
        <MetricBlock label="Failed Transactions" value={String(m?.failedTransactions ?? 0)} />
        <MetricBlock label="Refund Totals" value={fmt(m?.refundTotals)} />
        <MetricBlock label="Assigned DVAs (NGN)" value={String(m?.assignedDvas ?? 0)} accent="blue" />
        <MetricBlock label="Webhook Errors" value={String(m?.webhookFailures ?? 0)} />
      </div>

      {!overview?.persistenceConfigured && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            No sample figures are shown. Server-side aggregated metrics will populate once Firebase Admin credentials are configured in the environment.
          </p>
        </div>
      )}
    </div>
  );
}

export function PaystackDepositsPanel({ deposits }: { deposits: WalletDepositRecord[] }) {
  if (deposits.length === 0) {
    return (
      <EmptyState
        title="No wallet deposits recorded"
        description="Verified M-PESA STK Push, card checkout, and DVA inbound deposits will appear here."
      />
    );
  }
  return (
    <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
            <th className="px-5 py-3.5 font-medium">Reference</th>
            <th className="px-5 py-3.5 font-medium">Customer</th>
            <th className="px-5 py-3.5 font-medium">Channel / Country</th>
            <th className="px-5 py-3.5 font-medium">Amount</th>
            <th className="px-5 py-3.5 font-medium">Status</th>
            <th className="px-5 py-3.5 font-medium">Date</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {deposits.map((d) => (
            <tr key={d.id}>
              <td className="px-5 py-3.5 font-mono text-xs text-[#38BDF8]">{d.reference}</td>
              <td className="px-5 py-3.5 text-xs text-[#F8FAFC]">
                <p>{d.userEmail || d.userId}</p>
                {d.phone && <p className="text-[11px] text-[#64748B] font-mono">{d.phone}</p>}
              </td>
              <td className="px-5 py-3.5 text-xs text-[#CBD5E1]">
                {d.channel} · {d.country}
              </td>
              <td className="px-5 py-3.5 font-mono text-xs text-[#00D98B]">{fmt(d.amount, d.currency)}</td>
              <td className="px-5 py-3.5"><StatusText status={d.status} /></td>
              <td className="px-5 py-3.5 text-xs text-[#94A3B8]">{formatDateTime(d.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PaystackDvaAdminPanel({
  dvas,
  dvaEnabled,
  pushToast,
  onRefresh,
}: {
  dvas: DedicatedVirtualAccountRecord[];
  dvaEnabled: boolean;
  pushToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onRefresh: () => void;
}) {
  const [busyUid, setBusyUid] = useState('');

  const handleRequery = async (uid: string) => {
    setBusyUid(uid);
    try {
      const res = await requeryDva(uid);
      pushToast(res.message, 'success');
      onRefresh();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Requery failed.', 'error');
    } finally {
      setBusyUid('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-[#0D1726] border border-white/[0.08] text-xs text-[#94A3B8]">
        Dedicated Virtual Accounts (DVA) apply only to approved Nigerian (NGN) Paystack merchant accounts. Current flag:{' '}
        <span className={dvaEnabled ? 'text-[#00D98B] font-semibold' : 'text-amber-300 font-semibold'}>
          {dvaEnabled ? 'Enabled (PAYSTACK_DVA_ENABLED="true")' : 'Disabled until Paystack approves DVA'}
        </span>
      </div>
      {dvas.length === 0 ? (
        <EmptyState
          title="No Dedicated Virtual Accounts assigned"
          description="Approved Nigerian customer virtual account assignments and failures will appear here."
        />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                <th className="px-5 py-3.5 font-medium">Customer</th>
                <th className="px-5 py-3.5 font-medium">Bank / Account</th>
                <th className="px-5 py-3.5 font-medium">ID Status</th>
                <th className="px-5 py-3.5 font-medium">Assignment</th>
                <th className="px-5 py-3.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {dvas.map((a) => (
                <tr key={a.id}>
                  <td className="px-5 py-3.5 text-xs text-[#F8FAFC]">
                    <p>{a.userEmail || a.userId}</p>
                    <p className="text-[11px] font-mono text-[#64748B]">{a.customerCode}</p>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-[#CBD5E1]">
                    <p>{a.bankName || a.preferredBank || 'Pending'}</p>
                    <p className="font-mono text-[11px] text-[#00D98B]">{a.accountNumberMasked || 'Not yet assigned'}</p>
                  </td>
                  <td className="px-5 py-3.5"><StatusText status={a.identificationStatus || 'pending'} /></td>
                  <td className="px-5 py-3.5">
                    <StatusText status={a.status} />
                    {a.failureReason && <p className="text-[11px] text-rose-300 mt-1">{a.failureReason}</p>}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {a.status === 'assigned' && (
                      <button
                        type="button"
                        disabled={busyUid === a.userId}
                        onClick={() => void handleRequery(a.userId)}
                        className={secondaryBtnClass}
                      >
                        {busyUid === a.userId ? 'Checking...' : 'Requery'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function PaystackRefundsPanel({
  transactions,
  pushToast,
  onRefresh,
}: {
  transactions: PaystackTransactionRecord[];
  pushToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onRefresh: () => void;
}) {
  const [reference, setReference] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const eligible = transactions.filter((t) =>
    ['success', 'partially_refunded'].includes(String(t.status || '').toLowerCase())
  );

  const submitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await initiateAdminRefund({
        reference: reference.trim(),
        amount: amount.trim() ? Number(amount) : undefined,
        reason: reason.trim(),
      });
      pushToast(`Refund ${res.refundId} submitted (${res.currency} ${res.amount} — ${res.status}).`, 'success');
      setReference('');
      setAmount('');
      setReason('');
      onRefresh();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Refund initiation failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={submitRefund} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <RotateCcw className="w-4 h-4 text-[#38BDF8]" />
          <h3 className="text-sm font-bold text-[#F8FAFC]">Initiate Full or Partial Refund</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Transaction Reference</label>
            <input
              list="eligible-refund-refs"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="TP-DEP-... or TP-ACT-..."
              required
              className={inputClass}
            />
            <datalist id="eligible-refund-refs">
              {eligible.map((t) => (
                <option key={t.reference} value={t.reference}>
                  {t.currency} {t.amount ?? t.amountKes} — {t.userEmail || ''}
                </option>
              ))}
            </datalist>
          </div>
          <div>
            <label className={labelClass}>Partial Amount (leave blank for full)</label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Full remaining amount"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Refund Reason (Required)</label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Duplicate charge, customer dispute..."
              required
              className={inputClass}
            />
          </div>
        </div>
        <button type="submit" disabled={busy} className={primaryBtnClass}>
          {busy ? 'Submitting to Paystack...' : 'Process Verified Refund'}
        </button>
      </form>

      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
              <th className="px-5 py-3.5 font-medium">Reference</th>
              <th className="px-5 py-3.5 font-medium">Original</th>
              <th className="px-5 py-3.5 font-medium">Refunded</th>
              <th className="px-5 py-3.5 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {transactions.filter((t) => (t.refundedAmount || 0) > 0 || (t.status || '').includes('refund')).length === 0 ? (
              <tr>
                <td colSpan={4} className="px-5 py-6 text-center text-xs text-[#64748B]">
                  No refunds recorded yet.
                </td>
              </tr>
            ) : (
              transactions
                .filter((t) => (t.refundedAmount || 0) > 0 || (t.status || '').includes('refund'))
                .map((t) => (
                  <tr key={t.id}>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#38BDF8]">{t.reference}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#F8FAFC]">{fmt(t.amount ?? t.amountKes, t.currency)}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-amber-300">{fmt(t.refundedAmount, t.currency)}</td>
                    <td className="px-5 py-3.5"><StatusText status={t.refundStatus || t.status} /></td>
                  </tr>
                ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PaystackWalletAdjustPanel({
  isSuperAdmin,
  pushToast,
  onRefresh,
}: {
  isSuperAdmin: boolean;
  pushToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onRefresh: () => void;
}) {
  const [userId, setUserId] = useState('');
  const [direction, setDirection] = useState<'credit' | 'debit'>('credit');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await adminAdjustWallet({
        userId: userId.trim(),
        direction,
        amount: Number(amount),
        reason: reason.trim(),
      });
      pushToast(`Adjusted wallet ${res.userId}: new balance ${res.currency} ${res.availableBalance}.`, 'success');
      setUserId('');
      setAmount('');
      setReason('');
      onRefresh();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Wallet adjustment failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="p-5 rounded-xl bg-[#0D1726] border border-white/[0.08] text-xs text-[#94A3B8]">
        Only the Super Admin can perform direct wallet adjustments. All adjustments write immutable ledger and audit records.
      </div>
    );
  }

  return (
    <form onSubmit={handleAdjust} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
      <h3 className="text-sm font-bold text-[#F8FAFC]">Authorized Wallet Balance Adjustment</h3>
      <p className="text-xs text-[#94A3B8]">
        Every adjustment is executed inside a Firestore server transaction and permanently recorded in the ledger and audit log.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div>
          <label className={labelClass}>Customer UID</label>
          <input value={userId} onChange={(e) => setUserId(e.target.value)} required className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Direction</label>
          <select value={direction} onChange={(e) => setDirection(e.target.value as 'credit' | 'debit')} className={inputClass}>
            <option value="credit">Credit (+)</option>
            <option value="debit">Debit (-)</option>
          </select>
        </div>
        <div>
          <label className={labelClass}>Amount</label>
          <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Audit Reason</label>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reconciliation correction..." required className={inputClass} />
        </div>
      </div>
      <button type="submit" disabled={busy} className={primaryBtnClass}>
        {busy ? 'Applying...' : 'Apply Audited Adjustment'}
      </button>
    </form>
  );
}

export function PaystackReconciliationPanel({
  latest,
  pushToast,
  onReport,
}: {
  latest: PaystackReconciliationReport | null;
  pushToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onReport: (rep: PaystackReconciliationReport) => void;
}) {
  const [running, setRunning] = useState(false);

  const handleRun = async () => {
    setRunning(true);
    try {
      const rep = await runPaystackReconciliation();
      onReport(rep);
      pushToast(`Reconciliation complete: ${rep.matchedCount} matched.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to run reconciliation.', 'error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-[#F8FAFC]">Gateway Reconciliation Engine</h3>
          <p className="text-xs text-[#94A3B8] mt-1">
            Compares live Paystack transactions against Firestore financial records to detect missing records or amount/status mismatches.
          </p>
        </div>
        <button type="button" disabled={running} onClick={() => void handleRun()} className={primaryBtnClass}>
          <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} />
          {running ? 'Reconciling...' : 'Run Live Reconciliation'}
        </button>
      </div>

      {!latest ? (
        <EmptyState
          title="No reconciliation report run yet"
          description="Click Run Live Reconciliation once PAYSTACK_SECRET_KEY and Firebase Admin credentials are active."
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBlock label="Matched" value={String(latest.matchedCount)} accent="emerald" />
            <MetricBlock label="Unmatched in Firestore" value={String(latest.unmatchedInFirestore.length)} />
            <MetricBlock label="Unmatched in Paystack" value={String(latest.unmatchedInPaystack.length)} />
            <MetricBlock label="Amount Mismatches" value={String(latest.amountMismatches.length)} accent="blue" />
          </div>
          <p className="text-[11px] text-[#64748B]">
            Last run: {formatDateTime(latest.createdAt)} · Checked {latest.checkedPaystackCount} Paystack / {latest.checkedFirestoreCount} Firestore records.
          </p>
        </div>
      )}
    </div>
  );
}
