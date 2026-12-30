import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, query, setDoc } from 'firebase/firestore';
import { AlertTriangle, CheckCircle2, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime } from '../../lib/constants';
import {
  DEFAULT_PAYSTACK_CONFIG,
  PaystackApiError,
  adminVerifyPaymentReference,
  fetchFinanceOverview,
  fetchPaystackStatus,
  reviewPaystackWithdrawal,
} from '../../lib/paystackClient';
import {
  ActivationPaymentRecord,
  DedicatedVirtualAccountRecord,
  PaymentAuditLogRecord,
  PaystackFinanceOverview,
  PaystackIntegrationStatus,
  PaystackPaymentConfig,
  PaystackReconciliationReport,
  PaystackTransactionRecord,
  PaystackWebhookEventRecord,
  PaystackWithdrawalRequest,
  WalletDepositRecord,
  WalletLedgerEntry,
} from '../../lib/types';
import {
  PaystackDepositsPanel,
  PaystackDvaAdminPanel,
  PaystackOverviewPanel,
  PaystackReconciliationPanel,
  PaystackRefundsPanel,
  PaystackWalletAdjustPanel,
} from '../../components/finance/PaystackControlPanels';
import {
  EmptyState,
  LoadingRows,
  MetricBlock,
  PageHeader,
  StatusText,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

type TabKey =
  | 'overview'
  | 'deposits'
  | 'activations'
  | 'withdrawals'
  | 'dva'
  | 'transactions'
  | 'ledger'
  | 'wallet_adjust'
  | 'refunds'
  | 'reconciliation'
  | 'webhooks'
  | 'audit'
  | 'settings';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'deposits', label: 'Deposits' },
  { key: 'activations', label: 'Activations' },
  { key: 'withdrawals', label: 'Withdrawals' },
  { key: 'dva', label: 'Virtual Accounts (NG)' },
  { key: 'transactions', label: 'Transactions' },
  { key: 'ledger', label: 'Wallet Ledger' },
  { key: 'wallet_adjust', label: 'Wallet Adjust' },
  { key: 'refunds', label: 'Refunds' },
  { key: 'reconciliation', label: 'Reconciliation' },
  { key: 'webhooks', label: 'Webhooks' },
  { key: 'audit', label: 'Audit Logs' },
  { key: 'settings', label: 'Settings & Status' },
];

function kes(amount: number | undefined): string {
  return `KSh ${Number(amount || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function AdminPaystack() {
  const { isSuperAdmin, userRecord } = useAuth();
  const { pushToast } = usePlatform();

  const [tab, setTab] = useState<TabKey>('overview');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [busyRef, setBusyRef] = useState('');

  const [overview, setOverview] = useState<PaystackFinanceOverview | null>(null);
  const [deposits, setDeposits] = useState<WalletDepositRecord[]>([]);
  const [dvas, setDvas] = useState<DedicatedVirtualAccountRecord[]>([]);
  const [reconciliationReport, setReconciliationReport] = useState<PaystackReconciliationReport | null>(null);

  const [activations, setActivations] = useState<ActivationPaymentRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<PaystackWithdrawalRequest[]>([]);
  const [transactions, setTransactions] = useState<PaystackTransactionRecord[]>([]);
  const [ledger, setLedger] = useState<WalletLedgerEntry[]>([]);
  const [webhooks, setWebhooks] = useState<PaystackWebhookEventRecord[]>([]);
  const [audits, setAudits] = useState<PaymentAuditLogRecord[]>([]);

  const [config, setConfig] = useState<PaystackPaymentConfig>(DEFAULT_PAYSTACK_CONFIG);
  const [integration, setIntegration] = useState<PaystackIntegrationStatus | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [resStatus, resOverview, ...fsResults] = await Promise.allSettled([
      fetchPaystackStatus(),
      fetchFinanceOverview(),
      getDocs(query(collection(db, 'activationPayments'), limit(200))),
      getDocs(query(collection(db, 'withdrawalRequests'), limit(200))),
      getDocs(query(collection(db, 'transactions'), limit(200))),
      getDocs(query(collection(db, 'walletLedger'), limit(200))),
      getDocs(query(collection(db, 'paymentWebhookEvents'), limit(150))),
      getDocs(query(collection(db, 'paymentAuditLogs'), limit(200))),
      getDoc(doc(db, 'platformSettings', 'payments')),
      getDocs(query(collection(db, 'walletDeposits'), limit(200))),
      getDocs(query(collection(db, 'dedicatedVirtualAccounts'), limit(200))),
    ]);

    if (resStatus.status === 'fulfilled') {
      setConfig(resStatus.value.config);
      if (resStatus.value.integration) setIntegration(resStatus.value.integration);
    }

    if (resOverview.status === 'fulfilled') {
      setOverview(resOverview.value);
      if (resOverview.value.integration) setIntegration(resOverview.value.integration);
    }

    const byDate = <T extends { createdAt?: string }>(items: T[]) =>
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    if (fsResults[0].status === 'fulfilled') {
      setActivations(byDate(fsResults[0].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivationPaymentRecord, 'id'>) }))));
    }
    if (fsResults[1].status === 'fulfilled') {
      setWithdrawals(byDate(fsResults[1].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaystackWithdrawalRequest, 'id'>) }))));
    }
    if (fsResults[2].status === 'fulfilled') {
      setTransactions(byDate(fsResults[2].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaystackTransactionRecord, 'id'>) }))));
    }
    if (fsResults[3].status === 'fulfilled') {
      setLedger(byDate(fsResults[3].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WalletLedgerEntry, 'id'>) }))));
    }
    if (fsResults[4].status === 'fulfilled') {
      setWebhooks(byDate(fsResults[4].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaystackWebhookEventRecord, 'id'>) }))));
    }
    if (fsResults[5].status === 'fulfilled') {
      setAudits(byDate(fsResults[5].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentAuditLogRecord, 'id'>) }))));
    }
    const cfgRes = fsResults[6];
    if (cfgRes.status === 'fulfilled' && cfgRes.value.exists()) {
      setConfig((prev) => ({ ...prev, ...(cfgRes.value.data() as Partial<PaystackPaymentConfig>) }));
    }
    if (fsResults[7].status === 'fulfilled') {
      setDeposits(byDate(fsResults[7].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WalletDepositRecord, 'id'>) }))));
    }
    if (fsResults[8].status === 'fulfilled') {
      setDvas(byDate(fsResults[8].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DedicatedVirtualAccountRecord, 'id'>) }))));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const metrics = useMemo(() => {
    const successful = activations.filter((a) => a.status === 'success');
    const pending = activations.filter((a) => a.status === 'pending');
    const failed = activations.filter((a) => ['failed', 'cancelled', 'failed_verification'].includes(a.status));
    const totalCollectedKes = successful.reduce((sum, a) => sum + Number(a.amountKes || 0), 0);
    const pendingWithdrawals = withdrawals.filter((w) => w.status === 'pending_approval');
    return {
      totalActivations: activations.length,
      successful: successful.length,
      pending: pending.length,
      failed: failed.length,
      totalCollectedKes,
      pendingWithdrawals: pendingWithdrawals.length,
    };
  }, [activations, withdrawals]);

  const q = search.trim().toLowerCase();
  const matches = (fields: Array<string | undefined>) =>
    !q || fields.some((f) => (f || '').toLowerCase().includes(q));

  const filteredDeposits = deposits.filter((d) =>
    matches([d.reference, d.userEmail, d.phone, d.country, d.currency, d.channel, d.status])
  );
  const filteredDvas = dvas.filter((d) =>
    matches([d.userId, d.userEmail, d.customerCode, d.bankName, d.accountNumberMasked, d.status])
  );
  const filteredActivations = activations.filter((a) =>
    matches([a.reference, a.userEmail, a.userName, a.phone, a.status, a.userId])
  );
  const filteredWithdrawals = withdrawals.filter((w) =>
    matches([w.reference, w.userEmail, w.userName, w.destinationAccount, w.status, w.transferCode])
  );
  const filteredTxs = transactions.filter((t) =>
    matches([t.reference, t.userEmail, t.phone, t.type, t.status])
  );
  const filteredLedger = ledger.filter((l) => matches([l.reference, l.userId, l.type, l.description]));
  const filteredWebhooks = webhooks.filter((w) => matches([w.id, w.eventType, w.reference, w.status]));
  const filteredAudits = audits.filter((a) => matches([a.reference, a.actorEmail, a.action, a.details]));

  const handleManualVerify = async (reference: string) => {
    setBusyRef(reference);
    try {
      const res = await adminVerifyPaymentReference(reference);
      pushToast(
        res.verified
          ? `Verified ${reference} — workplace unlocked.`
          : `Verification returned status: ${res.status}`,
        res.verified ? 'success' : 'info'
      );
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Manual verification failed.', 'error');
    } finally {
      setBusyRef('');
    }
  };

  const handleWithdrawalAction = async (
    reference: string,
    action: 'approve' | 'reject' | 'initiate_transfer'
  ) => {
    setBusyRef(reference);
    try {
      const res = await reviewPaystackWithdrawal({
        reference,
        action,
        reason: action === 'reject' ? 'Rejected by Super Admin during review.' : undefined,
      });
      pushToast(
        action === 'initiate_transfer'
          ? `Paystack transfer initiated (${res.transferCode}).`
          : `Withdrawal ${reference} updated to ${res.status}.`,
        'success'
      );
      await loadAll();
    } catch (err) {
      if (err instanceof PaystackApiError) {
        pushToast(err.message, 'error');
      } else {
        pushToast(err instanceof Error ? err.message : 'Action failed.', 'error');
      }
    } finally {
      setBusyRef('');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      pushToast('Only the Super Admin can update Paystack payment settings.', 'error');
      return;
    }
    setSavingConfig(true);
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'platformSettings', 'payments'),
        {
          activationFeeKes: Math.max(1, Number(config.activationFeeKes) || 50),
          withdrawalChargePercent: Math.min(90, Math.max(0, Number(config.withdrawalChargePercent) || 25)),
          activationRequired: Boolean(config.activationRequired),
          paystackTransfersApproved: Boolean(config.paystackTransfersApproved),
          minWithdrawalKes: Math.max(1, Number(config.minWithdrawalKes) || 100),
          maxWithdrawalKes: Math.max(1, Number(config.maxWithdrawalKes) || 150000),
          currency: 'KES',
          updatedAt: now,
          updatedBy: userRecord?.email || userRecord?.uid || 'super_admin',
        },
        { merge: true }
      );
      pushToast('Paystack payment configuration saved.', 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  if (loading) return <LoadingRows rows={6} />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Paystack Payment System"
        subtitle={`KSh ${config.activationFeeKes} one-time workplace activation · ${config.withdrawalChargePercent}% withdrawal charge · Server-verified Paystack integration`}
        action={
          <button type="button" onClick={() => void loadAll()} className={secondaryBtnClass}>
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        }
      />

      {integration && !integration.readyForLiveCollections && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-4 text-xs text-amber-100 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-200">Paystack live credentials pending configuration</p>
            <p className="leading-relaxed">
              No payments or transfers are simulated. Set the missing environment variables on Vercel / server before live testing:{' '}
              <span className="font-mono text-white">{integration.missingEnvVars.join(', ')}</span>
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <MetricBlock label="Total Activations" value={metrics.totalActivations} />
        <MetricBlock label="Successful" value={metrics.successful} accent="emerald" />
        <MetricBlock label="Pending" value={metrics.pending} accent="purple" />
        <MetricBlock label="Failed / Cancelled" value={metrics.failed} accent="default" />
        <MetricBlock label="KES Collected" value={kes(metrics.totalCollectedKes)} accent="emerald" />
        <MetricBlock label="Pending Withdrawals" value={metrics.pendingWithdrawals} accent="blue" />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === t.key
                ? 'bg-[#00D98B]/15 text-[#00D98B] border border-[#00D98B]/30'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04] border border-transparent'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {!['overview', 'wallet_adjust', 'refunds', 'reconciliation', 'settings'].includes(tab) && (
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by user, phone, reference, or status..."
            className={`${inputClass} pl-10 text-xs`}
          />
        </div>
      )}

      {tab === 'overview' && (
        <PaystackOverviewPanel overview={overview} onRefresh={() => void loadAll()} />
      )}

      {tab === 'deposits' && <PaystackDepositsPanel deposits={filteredDeposits} />}

      {tab === 'dva' && (
        <PaystackDvaAdminPanel
          dvas={filteredDvas}
          dvaEnabled={Boolean(integration?.paystackDvaEnabledEnv)}
          pushToast={pushToast}
          onRefresh={() => void loadAll()}
        />
      )}

      {tab === 'wallet_adjust' && (
        <PaystackWalletAdjustPanel
          isSuperAdmin={isSuperAdmin}
          pushToast={pushToast}
          onRefresh={() => void loadAll()}
        />
      )}

      {tab === 'refunds' && (
        <PaystackRefundsPanel
          transactions={transactions}
          pushToast={pushToast}
          onRefresh={() => void loadAll()}
        />
      )}

      {tab === 'reconciliation' && (
        <PaystackReconciliationPanel
          latest={reconciliationReport}
          pushToast={pushToast}
          onReport={(rep) => setReconciliationReport(rep)}
        />
      )}

      {tab === 'activations' && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          {filteredActivations.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No activation payments recorded"
                description="Real Paystack activation checkout records will appear here once students initiate payment."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Student</th>
                    <th className="px-4 py-3 font-medium">Phone</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Created</th>
                    <th className="px-4 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredActivations.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-mono text-[#F8FAFC]">{a.reference}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#F8FAFC]">{a.userName || 'Student'}</p>
                        <p className="text-[#94A3B8]">{a.userEmail}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[#CBD5E1]">{a.phone}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#00D98B]">{kes(a.amountKes)}</td>
                      <td className="px-4 py-3"><StatusText status={a.status} /></td>
                      <td className="px-4 py-3 text-[#94A3B8] whitespace-nowrap">{formatDateTime(a.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        {a.status !== 'success' && (
                          <button
                            type="button"
                            disabled={busyRef === a.reference}
                            onClick={() => void handleManualVerify(a.reference)}
                            className="text-xs font-semibold text-[#38BDF8] hover:underline cursor-pointer"
                          >
                            {busyRef === a.reference ? 'Verifying...' : 'Verify Server-Side'}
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
      )}

      {tab === 'withdrawals' && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          {filteredWithdrawals.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No Paystack withdrawal requests"
                description="KES withdrawal requests with the 25% charge breakdown appear here for Super Admin review."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Student / Channel</th>
                    <th className="px-4 py-3 font-medium">Requested</th>
                    <th className="px-4 py-3 font-medium">Charge</th>
                    <th className="px-4 py-3 font-medium">Payable</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredWithdrawals.map((w) => (
                    <tr key={w.id}>
                      <td className="px-4 py-3 font-mono text-[#F8FAFC]">{w.reference}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#F8FAFC]">{w.userName || w.userEmail}</p>
                        <p className="text-[#94A3B8] font-mono">
                          {w.payoutChannel.toUpperCase()} · {w.destinationAccount}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#F8FAFC]">{kes(w.requestedAmountKes)}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-amber-300">
                        -{kes(w.chargeAmountKes)} ({w.chargePercent}%)
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums font-bold text-[#00D98B]">{kes(w.payableAmountKes)}</td>
                      <td className="px-4 py-3"><StatusText status={w.status} /></td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        {isSuperAdmin && w.status === 'pending_approval' && (
                          <>
                            <button
                              type="button"
                              disabled={busyRef === w.reference}
                              onClick={() => void handleWithdrawalAction(w.reference, 'approve')}
                              className="text-[#00D98B] hover:underline font-semibold cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyRef === w.reference}
                              onClick={() => void handleWithdrawalAction(w.reference, 'reject')}
                              className="text-rose-400 hover:underline font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {isSuperAdmin && w.status === 'approved' && (
                          <>
                            <button
                              type="button"
                              disabled={busyRef === w.reference}
                              onClick={() => void handleWithdrawalAction(w.reference, 'initiate_transfer')}
                              className="text-[#38BDF8] hover:underline font-semibold cursor-pointer"
                            >
                              Initiate Transfer
                            </button>
                            <button
                              type="button"
                              disabled={busyRef === w.reference}
                              onClick={() => void handleWithdrawalAction(w.reference, 'reject')}
                              className="text-rose-400 hover:underline font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'transactions' && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          {filteredTxs.length === 0 ? (
            <div className="p-6"><EmptyState title="No Paystack transactions yet" description="Activation and withdrawal transactions are logged here server-side." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Charge</th>
                    <th className="px-4 py-3 font-medium">Net</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredTxs.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3 font-mono text-[#F8FAFC]">{t.reference}</td>
                      <td className="px-4 py-3 text-[#CBD5E1]">{t.type}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{kes(t.amountKes)}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-amber-300">{kes(t.chargeKes)}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#00D98B]">{kes(t.netKes)}</td>
                      <td className="px-4 py-3"><StatusText status={t.status} /></td>
                      <td className="px-4 py-3 text-[#94A3B8] whitespace-nowrap">{formatDateTime(t.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'ledger' && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          {filteredLedger.length === 0 ? (
            <div className="p-6"><EmptyState title="Wallet ledger is empty" description="Atomic server-written ledger entries for activations, reserves, payouts, and refunds appear here." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Description</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredLedger.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3 font-mono text-[#F8FAFC]">{l.reference}</td>
                      <td className="px-4 py-3 text-[#38BDF8]">{l.type}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{kes(l.amountKes)}</td>
                      <td className="px-4 py-3 text-[#CBD5E1]">{l.description}</td>
                      <td className="px-4 py-3 text-[#94A3B8] whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'webhooks' && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          {filteredWebhooks.length === 0 ? (
            <div className="p-6"><EmptyState title="No webhook events received yet" description="Configure your Paystack webhook URL to https://taskpaycom.vercel.app/api/webhooks/paystack." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-4 py-3 font-medium">Event ID</th>
                    <th className="px-4 py-3 font-medium">Event Type</th>
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Signature</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Received</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredWebhooks.map((e) => (
                    <tr key={e.id}>
                      <td className="px-4 py-3 font-mono text-[#94A3B8]">{e.id}</td>
                      <td className="px-4 py-3 font-mono text-[#F8FAFC]">{e.eventType}</td>
                      <td className="px-4 py-3 font-mono text-[#CBD5E1]">{e.reference || '—'}</td>
                      <td className="px-4 py-3 text-[#00D98B]">{e.signatureVerified ? 'HMAC-SHA512 OK' : 'Invalid'}</td>
                      <td className="px-4 py-3"><StatusText status={e.status} /></td>
                      <td className="px-4 py-3 text-[#94A3B8] whitespace-nowrap">{formatDateTime(e.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          {filteredAudits.length === 0 ? (
            <div className="p-6"><EmptyState title="No payment audit logs yet" description="Every activation attempt, verification, withdrawal decision, and refund is recorded here." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-4 py-3 font-medium">Action</th>
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Actor</th>
                    <th className="px-4 py-3 font-medium">Details</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredAudits.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-mono text-[#38BDF8]">{a.action}</td>
                      <td className="px-4 py-3 font-mono text-[#F8FAFC]">{a.reference || '—'}</td>
                      <td className="px-4 py-3 text-[#CBD5E1]">{a.actorEmail || a.actorId}</td>
                      <td className="px-4 py-3 text-[#94A3B8] max-w-md">{a.details}</td>
                      <td className="px-4 py-3 text-[#94A3B8] whitespace-nowrap">{formatDateTime(a.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSaveConfig} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#F8FAFC]">Activation &amp; Fee Settings</h2>
            <p className="text-xs text-[#94A3B8]">
              Changes saved to <span className="font-mono">platformSettings/payments</span> are enforced server-side on every checkout and withdrawal.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Activation Fee (KES)</label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={config.activationFeeKes}
                  onChange={(e) => setConfig((c) => ({ ...c, activationFeeKes: Number(e.target.value) }))}
                  className={`${inputClass} font-mono`}
                  disabled={!isSuperAdmin}
                />
              </div>
              <div>
                <label className={labelClass}>Withdrawal Charge (%)</label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  step={0.5}
                  value={config.withdrawalChargePercent}
                  onChange={(e) => setConfig((c) => ({ ...c, withdrawalChargePercent: Number(e.target.value) }))}
                  className={`${inputClass} font-mono`}
                  disabled={!isSuperAdmin}
                />
              </div>
              <div>
                <label className={labelClass}>Min Withdrawal (KES)</label>
                <input
                  type="number"
                  min={1}
                  value={config.minWithdrawalKes}
                  onChange={(e) => setConfig((c) => ({ ...c, minWithdrawalKes: Number(e.target.value) }))}
                  className={`${inputClass} font-mono`}
                  disabled={!isSuperAdmin}
                />
              </div>
              <div>
                <label className={labelClass}>Max Withdrawal (KES)</label>
                <input
                  type="number"
                  min={1}
                  value={config.maxWithdrawalKes}
                  onChange={(e) => setConfig((c) => ({ ...c, maxWithdrawalKes: Number(e.target.value) }))}
                  className={`${inputClass} font-mono`}
                  disabled={!isSuperAdmin}
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={config.activationRequired}
                onChange={(e) => setConfig((c) => ({ ...c, activationRequired: e.target.checked }))}
                disabled={!isSuperAdmin}
                className="accent-[#00D98B]"
              />
              Require one-time KSh {config.activationFeeKes} activation payment before accessing the student workplace
            </label>

            <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={config.paystackTransfersApproved}
                onChange={(e) => setConfig((c) => ({ ...c, paystackTransfersApproved: e.target.checked }))}
                disabled={!isSuperAdmin}
                className="accent-[#00D98B]"
              />
              Paystack Transfers approved for live automated payouts (also requires <span className="font-mono">PAYSTACK_TRANSFERS_ENABLED=&quot;true&quot;</span>)
            </label>

            {isSuperAdmin ? (
              <button type="submit" disabled={savingConfig} className={primaryBtnClass}>
                {savingConfig ? 'Saving...' : 'Save Payment Settings'}
              </button>
            ) : (
              <p className="text-xs text-amber-300">Only the Super Admin can modify payment settings.</p>
            )}
          </form>

          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#00D98B]" />
              <h2 className="text-base font-bold text-[#F8FAFC]">Integration &amp; Environment Status</h2>
            </div>
            {integration ? (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between py-2 border-b border-white/[0.06]">
                  <span className="font-mono text-[#CBD5E1]">Key Mode</span>
                  <span className={`font-semibold uppercase ${integration.keyMode === 'live' ? 'text-[#00D98B]' : 'text-amber-300'}`}>
                    {integration.keyMode || 'unconfigured'}
                  </span>
                </div>
                {[
                  ['PAYSTACK_SECRET_KEY', integration.paystackSecretConfigured],
                  ['PAYSTACK_PUBLIC_KEY', integration.paystackPublicConfigured],
                  ['PAYSTACK_WEBHOOK_SECRET', integration.paystackWebhookSecretConfigured],
                  ['PAYSTACK_TRANSFERS_ENABLED="true"', integration.paystackTransfersEnabledEnv],
                  ['PAYSTACK_DVA_ENABLED="true" (NG only)', Boolean(integration.paystackDvaEnabledEnv)],
                  ['PAYSTACK_AIRTEL_ENABLED="true" (KE)', Boolean(integration.paystackAirtelEnabledEnv)],
                  ['FIREBASE_PROJECT_ID', integration.firebaseProjectIdConfigured],
                  ['Firebase Admin Firestore (client email + private key)', integration.firebaseAdminFirestoreConfigured],
                  ['APP_BASE_URL', integration.appBaseUrlConfigured],
                ].map(([label, ok]) => (
                  <div
                    key={String(label)}
                    className="flex items-center justify-between py-2 border-b border-white/[0.06]"
                  >
                    <span className="font-mono text-[#CBD5E1]">{label}</span>
                    {ok ? (
                      <span className="inline-flex items-center gap-1 text-[#00D98B] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Configured
                      </span>
                    ) : (
                      <span className="text-amber-300 font-semibold">Missing</span>
                    )}
                  </div>
                ))}
                <div className="pt-3 text-[11px] text-[#94A3B8] space-y-1">
                  <p>
                    Webhook URL: <span className="font-mono text-[#F8FAFC]">{integration.appBaseUrl}/api/webhooks/paystack</span>
                  </p>
                  <p>
                    Callback URL: <span className="font-mono text-[#F8FAFC]">{integration.appBaseUrl}/payment-success</span>
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#94A3B8]">
                Environment readiness checklist is visible to authorized finance and administrator accounts once Admin credentials are configured.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
