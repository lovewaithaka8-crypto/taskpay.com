import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, limit, query } from 'firebase/firestore';
import { Download, Printer, Search } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { PAYMENT_METHOD_LABELS, formatDateTime, formatMoney, formatStatusLabel } from '../../lib/constants';
import { DEFAULT_CURRENCY_SETTINGS, DEFAULT_PAYMENT_GATEWAYS } from '../../lib/paymentGateways';
import { exportRowsToCsv } from '../../lib/firestoreService';
import {
  CurrencySettingsDoc,
  ExchangeRateRecord,
  FinancialAuditLog,
  GatewayBalanceRecord,
  GatewayReconciliationRecord,
  PaymentCollection,
  PaymentGatewayConfig,
  PaymentRefundRecord,
  PayoutTransaction,
  Wallet,
  WalletTransaction,
  Withdrawal,
} from '../../lib/types';
import {
  BalancesAndReconciliationPanels,
  CollectionsPanel,
  CurrencyAndRatesPanel,
  GatewaysPanel,
} from '../../components/finance/FinanceSubPanels';
import {
  EmptyState,
  LoadingRows,
  MetricBlock,
  PageHeader,
  StatusText,
  inputClass,
  primaryBtnClass,
} from '../../components/UIPrimitives';

type FinanceTab =
  | 'overview'
  | 'gateways'
  | 'collections'
  | 'wallets'
  | 'transactions'
  | 'withdrawals'
  | 'payouts'
  | 'balances'
  | 'currency'
  | 'rates'
  | 'fees'
  | 'reconciliation'
  | 'refunds'
  | 'failed'
  | 'reports'
  | 'audit';

const FINANCE_TABS: Array<{ key: FinanceTab; label: string }> = [
  { key: 'overview', label: '1. Overview' },
  { key: 'gateways', label: '2. Gateways' },
  { key: 'collections', label: '3. Collections' },
  { key: 'wallets', label: '4. Wallets' },
  { key: 'transactions', label: '5. Ledger' },
  { key: 'withdrawals', label: '6. Withdrawals' },
  { key: 'payouts', label: '7. Payouts' },
  { key: 'balances', label: '8. Balances' },
  { key: 'currency', label: '9. Currency' },
  { key: 'rates', label: '10. FX Rates' },
  { key: 'fees', label: '11. Fees' },
  { key: 'reconciliation', label: '12. Reconciliation' },
  { key: 'refunds', label: '13. Refunds' },
  { key: 'failed', label: '14. Failed' },
  { key: 'reports', label: '15. Reports' },
  { key: 'audit', label: '16. Audit Logs' },
];

export function AdminFinance() {
  const { isAdmin } = useAuth();
  const { pushToast } = usePlatform();

  const [tab, setTab] = useState<FinanceTab>('overview');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [txs, setTxs] = useState<WalletTransaction[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [gateways, setGateways] = useState<PaymentGatewayConfig[]>([]);
  const [collections, setCollections] = useState<PaymentCollection[]>([]);
  const [payouts, setPayouts] = useState<PayoutTransaction[]>([]);
  const [rates, setRates] = useState<ExchangeRateRecord[]>([]);
  const [balances, setBalances] = useState<GatewayBalanceRecord[]>([]);
  const [reconciliations, setReconciliations] = useState<GatewayReconciliationRecord[]>([]);
  const [refunds, setRefunds] = useState<PaymentRefundRecord[]>([]);
  const [finAudits, setFinAudits] = useState<FinancialAuditLog[]>([]);
  const [currencySettings, setCurrencySettings] = useState<CurrencySettingsDoc>(DEFAULT_CURRENCY_SETTINGS);

  const loadAll = useCallback(async () => {
    const results = await Promise.allSettled([
      getDocs(collection(db, 'walletTransactions')),
      getDocs(collection(db, 'wallets')),
      getDocs(collection(db, 'withdrawals')),
      getDocs(collection(db, 'paymentGateways')),
      getDocs(collection(db, 'paymentCollections')),
      getDocs(collection(db, 'payoutTransactions')),
      getDocs(collection(db, 'exchangeRates')),
      getDocs(collection(db, 'gatewayBalances')),
      getDocs(collection(db, 'gatewayReconciliation')),
      getDocs(collection(db, 'paymentRefunds')),
      getDocs(query(collection(db, 'financialAuditLogs'), limit(150))),
      getDoc(doc(db, 'currencySettings', 'global')),
    ]);

    if (results[0].status === 'fulfilled') {
      setTxs(results[0].value.docs.map((d) => ({ id: d.id, ...(d.data() as WalletTransaction) })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
    }
    if (results[1].status === 'fulfilled') setWallets(results[1].value.docs.map((d) => d.data() as Wallet));
    if (results[2].status === 'fulfilled') {
      setWithdrawals(results[2].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Withdrawal, 'id'>) })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
    }
    if (results[3].status === 'fulfilled') setGateways(results[3].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentGatewayConfig, 'id'>) })));
    if (results[4].status === 'fulfilled') {
      setCollections(results[4].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentCollection, 'id'>) })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
    }
    if (results[5].status === 'fulfilled') {
      setPayouts(results[5].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PayoutTransaction, 'id'>) })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
    }
    if (results[6].status === 'fulfilled') {
      setRates(results[6].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExchangeRateRecord, 'id'>) })).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')));
    }
    if (results[7].status === 'fulfilled') setBalances(results[7].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GatewayBalanceRecord, 'id'>) })));
    if (results[8].status === 'fulfilled') {
      setReconciliations(results[8].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GatewayReconciliationRecord, 'id'>) })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
    }
    if (results[9].status === 'fulfilled') {
      setRefunds(results[9].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRefundRecord, 'id'>) })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
    }
    if (results[10].status === 'fulfilled') {
      setFinAudits(results[10].value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinancialAuditLog, 'id'>) })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
    }
    if (results[11].status === 'fulfilled' && results[11].value.exists()) {
      setCurrencySettings({ ...DEFAULT_CURRENCY_SETTINGS, ...(results[11].value.data() as Partial<CurrencySettingsDoc>) });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (loading) return <LoadingRows rows={6} />;

  const sumUsdType = (type: string) =>
    txs
      .filter((t) => t.type === type && t.status === 'completed')
      .reduce((s, t) => s + (typeof t.usdAmount === 'number' ? t.usdAmount : t.currency === 'USD' ? t.amount : 0), 0);

  const totalLiabilitiesUsd = wallets
    .filter((w) => (w.currency || 'USD') === 'USD')
    .reduce((s, w) => s + (w.availableBalance || 0), 0);
  const confirmedCollectionsUsd = collections
    .filter((c) => c.status === 'confirmed')
    .reduce((s, c) => s + (c.usdAmount || 0), 0);
  const totalPaidOutUsd = withdrawals
    .filter((w) => w.status === 'paid' && (w.currency || 'USD') === 'USD')
    .reduce((s, w) => s + (w.amount || 0), 0);
  const failedWithdrawals = withdrawals.filter((w) => w.status === 'failed');
  const failedPayouts = payouts.filter((p) => p.status === 'failed');
  const activeGateways = gateways.length > 0 ? gateways : DEFAULT_PAYMENT_GATEWAYS;

  const q = search.trim().toLowerCase();
  const filteredTxs = txs.filter((t) =>
    !q ||
    (t.transactionId || '').toLowerCase().includes(q) ||
    (t.reference || '').toLowerCase().includes(q) ||
    (t.description || '').toLowerCase().includes(q)
  );

  const exportLedgerCsv = () => {
    exportRowsToCsv(
      `taskpay-usd-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      filteredTxs.map((t) => ({
        transactionId: t.transactionId,
        studentId: t.studentId,
        type: t.type,
        amount: t.amount,
        currency: t.currency,
        usdAmount: t.usdAmount ?? '',
        originalAmount: t.originalAmount ?? '',
        originalCurrency: t.originalCurrency ?? '',
        exchangeRate: t.exchangeRate ?? '',
        provider: t.provider ?? '',
        reference: t.reference || '',
        status: t.status,
        createdAt: t.createdAt,
      }))
    );
    pushToast(`Exported ${filteredTxs.length} ledger rows to CSV.`, 'success');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="USD Finance Control Centre"
        subtitle="Primary accounting currency: USD ($). Manage 7 payment gateways, collections, FX rates, USD wallets, payouts, reconciliation, refunds, and financial audit logs."
        action={
          <div className="flex flex-wrap gap-2 no-print">
            <Link
              to="/admin/paystack"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#38BDF8]/15 border border-[#38BDF8]/30 text-[#38BDF8] hover:bg-[#38BDF8]/25"
            >
              Paystack Payments
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#0D1726] border border-white/[0.1] text-[#CBD5E1] hover:text-white cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={exportLedgerCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#00D98B] text-[#050A12] hover:bg-[#00c47d] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        }
      />

      {/* 16-Module Navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-white/[0.08] pb-3 no-print">
        {FINANCE_TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === item.key
                ? 'bg-[#00D98B] text-[#050A12]'
                : 'bg-[#0D1726] border border-white/[0.07] text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBlock label="Confirmed Collections (USD)" value={formatMoney(confirmedCollectionsUsd, 'USD')} accent="emerald" />
            <MetricBlock label="Student Wallet Liabilities" value={formatMoney(totalLiabilitiesUsd, 'USD')} accent="blue" />
            <MetricBlock label="Confirmed Payouts Paid" value={formatMoney(totalPaidOutUsd, 'USD')} accent="purple" />
            <MetricBlock label="Failed Payouts / WDs" value={failedWithdrawals.length + failedPayouts.length} hint="Needs review / retry" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricBlock label="Assignment Rewards (USD)" value={formatMoney(sumUsdType('assignment_reward'), 'USD')} accent="emerald" />
            <MetricBlock label="Video Rewards (USD)" value={formatMoney(sumUsdType('video_reward'), 'USD')} accent="blue" />
            <MetricBlock label="Referral Commissions (USD)" value={formatMoney(sumUsdType('referral_reward'), 'USD')} accent="purple" />
          </div>

          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-3 text-xs">
            <h2 className="text-base font-bold text-[#F8FAFC]">Gateway Readiness Summary (7 Providers)</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-4 py-2.5 font-medium">Provider</th>
                    <th className="px-4 py-2.5 font-medium">Collections</th>
                    <th className="px-4 py-2.5 font-medium">Withdrawals</th>
                    <th className="px-4 py-2.5 font-medium">Currencies</th>
                    <th className="px-4 py-2.5 font-medium">Env / Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {activeGateways.map((g) => (
                    <tr key={g.id}>
                      <td className="px-4 py-3 text-xs font-medium text-[#F8FAFC]">{g.name}</td>
                      <td className={`px-4 py-3 text-xs ${g.collectionsEnabled ? 'text-[#00D98B]' : 'text-[#64748B]'}`}>{g.collectionsEnabled ? 'Enabled' : 'Disabled'}</td>
                      <td className={`px-4 py-3 text-xs ${g.withdrawalsEnabled ? 'text-[#00D98B]' : 'text-amber-400'}`}>{g.withdrawalsEnabled ? 'Enabled' : 'Verify'}</td>
                      <td className="px-4 py-3 text-xs text-[#94A3B8]">{g.supportedCurrencies.join(', ')}</td>
                      <td className="px-4 py-3 text-xs text-[#38BDF8]">{g.environment.toUpperCase()} · {formatStatusLabel(g.integrationStatus)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'gateways' && <GatewaysPanel gateways={gateways} onReload={loadAll} />}
      {tab === 'collections' && <CollectionsPanel collections={collections} gateways={gateways} rates={rates} onReload={loadAll} />}
      {(tab === 'currency' || tab === 'rates') && (
        <CurrencyAndRatesPanel currencySettings={currencySettings} rates={rates} onReload={loadAll} />
      )}
      {(tab === 'balances' || tab === 'reconciliation' || tab === 'refunds') && (
        <BalancesAndReconciliationPanels
          mode={tab}
          balances={balances}
          reconciliations={reconciliations}
          refunds={refunds}
          gateways={gateways}
          collections={collections}
          onReload={loadAll}
        />
      )}

      {tab === 'wallets' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-xs text-[#94A3B8]">Showing {wallets.length} student wallets.</p>
            <Link to={isAdmin ? '/admin/wallets' : '/staff/wallets'} className="text-xs font-semibold text-[#00D98B] hover:underline">
              Open Wallet Adjustment Console →
            </Link>
          </div>
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3 font-medium">Student ID</th>
                  <th className="px-5 py-3 font-medium text-right">Available</th>
                  <th className="px-5 py-3 font-medium text-right">Total Earned</th>
                  <th className="px-5 py-3 font-medium text-right">Withdrawn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {wallets.map((w) => (
                  <tr key={w.studentId}>
                    <td className="px-5 py-3 font-mono text-xs text-[#CBD5E1]">{w.studentId}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-[#00D98B]">{formatMoney(w.availableBalance, w.currency || 'USD')}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-[#F8FAFC]">{formatMoney(w.totalEarned, w.currency || 'USD')}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-[#8B5CF6]">{formatMoney(w.totalWithdrawn, w.currency || 'USD')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'transactions' && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#F8FAFC]">Complete Ledger ({filteredTxs.length})</h2>
            <div className="relative sm:w-72">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ID or ref..." className={`${inputClass} pl-9 py-1.5 text-xs`} />
            </div>
          </div>
          {filteredTxs.length === 0 ? (
            <div className="p-6"><EmptyState title="No ledger transactions" description="Approved rewards and payouts appear here permanently." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-5 py-3 font-medium">Transaction ID</th>
                    <th className="px-5 py-3 font-medium">Type</th>
                    <th className="px-5 py-3 font-medium">Original / FX</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium text-right">Accounting Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredTxs.slice(0, 150).map((t) => (
                    <tr key={t.transactionId}>
                      <td className="px-5 py-3 font-mono text-[11px] text-[#94A3B8]">{t.transactionId}</td>
                      <td className="px-5 py-3 text-xs text-[#CBD5E1]">{formatStatusLabel(t.type)}</td>
                      <td className="px-5 py-3 text-xs text-[#94A3B8] font-mono">
                        {t.originalCurrency && t.originalAmount !== undefined
                          ? `${formatMoney(t.originalAmount, t.originalCurrency)}${t.exchangeRate && t.exchangeRate !== 1 ? ` @ ${t.exchangeRate}` : ''}`
                          : formatMoney(t.amount, t.currency)}
                      </td>
                      <td className="px-5 py-3"><StatusText status={t.status} /></td>
                      <td className={`px-5 py-3 text-right font-mono text-xs font-semibold ${t.amount >= 0 ? 'text-[#00D98B]' : 'text-rose-400'}`}>
                        {t.amount >= 0 ? '+' : ''}{formatMoney(t.amount, t.currency)}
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
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-xs text-[#94A3B8]">{withdrawals.length} withdrawal requests recorded.</p>
            <Link to={isAdmin ? '/admin/withdrawals' : '/staff/withdrawals'} className="text-xs font-semibold text-[#00D98B] hover:underline">
              Open Withdrawal Processing Queue →
            </Link>
          </div>
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3 font-medium">Student / Provider</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Amount</th>
                  <th className="px-5 py-3 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {withdrawals.slice(0, 100).map((w) => (
                  <tr key={w.id}>
                    <td className="px-5 py-3 text-xs text-[#F8FAFC]">{w.studentName || w.studentId} · <span className="text-[#94A3B8]">{PAYMENT_METHOD_LABELS[w.paymentMethod] || w.paymentMethod}</span></td>
                    <td className="px-5 py-3"><StatusText status={w.status} /></td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-[#00D98B]">{formatMoney(w.amount, w.currency)}</td>
                    <td className="px-5 py-3 text-xs text-[#64748B]">{formatDateTime(w.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'payouts' && (
        payouts.length === 0 ? (
          <EmptyState title="No payout execution records yet" description="Separate payoutTransaction records are created automatically when withdrawals are confirmed Paid or marked Failed." />
        ) : (
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3 font-medium">Payout ID / Provider</th>
                  <th className="px-5 py-3 font-medium">Destination</th>
                  <th className="px-5 py-3 font-medium">USD</th>
                  <th className="px-5 py-3 font-medium">Ref</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3 text-xs font-mono text-[#F8FAFC]">{p.id}<span className="block text-[#94A3B8]">{p.providerId}</span></td>
                    <td className="px-5 py-3 text-xs text-[#CBD5E1]">{p.destinationAccount} ({p.destinationCurrency})</td>
                    <td className="px-5 py-3 text-xs font-mono text-[#00D98B]">{formatMoney(p.usdAmount, 'USD')}</td>
                    <td className="px-5 py-3 text-xs font-mono text-[#94A3B8]">{p.providerReference || '—'}</td>
                    <td className="px-5 py-3"><StatusText status={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === 'fees' && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                <th className="px-5 py-3 font-medium">Provider</th>
                <th className="px-5 py-3 font-medium text-right">Collection Fee</th>
                <th className="px-5 py-3 font-medium text-right">Withdrawal Fee</th>
                <th className="px-5 py-3 font-medium text-right">FX Spread</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {activeGateways.map((g) => (
                <tr key={g.id}>
                  <td className="px-5 py-3 text-xs font-medium text-[#F8FAFC]">{g.name}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs text-[#CBD5E1]">{g.collectionFeePercent}% + {formatMoney(g.collectionFeeFixedUsd, 'USD')}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs text-[#00D98B]">{g.withdrawalFeePercent}% + {formatMoney(g.withdrawalFeeFixedUsd, 'USD')}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs text-[#38BDF8]">{g.conversionFeePercent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'failed' && (
        failedWithdrawals.length === 0 && failedPayouts.length === 0 ? (
          <EmptyState title="No failed transactions" description="Failed payouts and withdrawal failures appear here with failure reasons for controlled retry or fund release." />
        ) : (
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl divide-y divide-white/[0.06] text-xs">
            {failedWithdrawals.map((w) => (
              <div key={w.id} className="px-6 py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-[#F8FAFC]">{w.studentName || w.studentId} — {PAYMENT_METHOD_LABELS[w.paymentMethod] || w.paymentMethod}</p>
                  <p className="text-rose-400 mt-0.5">{w.failedReason || w.rejectionReason || 'Payout failed'}</p>
                </div>
                <span className="font-mono font-bold text-[#F8FAFC]">{formatMoney(w.amount, w.currency)}</span>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'reports' && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4 text-xs">
          <h2 className="text-base font-bold text-[#F8FAFC]">Exportable USD Financial Reports</h2>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={exportLedgerCsv} className={primaryBtnClass}>
              <Download className="w-4 h-4" />
              Export Ledger CSV
            </button>
            <button
              type="button"
              onClick={() => exportRowsToCsv(`taskpay-withdrawals-${new Date().toISOString().slice(0, 10)}.csv`, withdrawals as unknown as Record<string, unknown>[])}
              className="px-4 py-2.5 rounded-xl bg-[#080F1B] border border-white/[0.1] text-[#F8FAFC] font-semibold cursor-pointer"
            >
              Export Withdrawals CSV
            </button>
            <button
              type="button"
              onClick={() => exportRowsToCsv(`taskpay-collections-${new Date().toISOString().slice(0, 10)}.csv`, collections as unknown as Record<string, unknown>[])}
              className="px-4 py-2.5 rounded-xl bg-[#080F1B] border border-white/[0.1] text-[#F8FAFC] font-semibold cursor-pointer"
            >
              Export Collections CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2.5 rounded-xl bg-[#080F1B] border border-white/[0.1] text-[#38BDF8] font-semibold cursor-pointer"
            >
              Printable Summary
            </button>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        finAudits.length === 0 ? (
          <EmptyState title="No financial audit logs yet" description="Every gateway update, FX rate edit, collection confirmation, payout approval, and adjustment is recorded permanently here." />
        ) : (
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3 font-medium">Action</th>
                  <th className="px-5 py-3 font-medium">Actor / Role</th>
                  <th className="px-5 py-3 font-medium">Provider / Ref</th>
                  <th className="px-5 py-3 font-medium">Details</th>
                  <th className="px-5 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {finAudits.map((log) => (
                  <tr key={log.id}>
                    <td className="px-5 py-3 text-xs font-medium text-[#F8FAFC]">{log.action.replace(/_/g, ' ')}</td>
                    <td className="px-5 py-3 text-xs text-[#94A3B8]">{log.actorEmail || log.actorId} · {log.actorRole}</td>
                    <td className="px-5 py-3 text-xs font-mono text-[#38BDF8]">{log.providerId ? `${log.providerId} · ` : ''}{log.reference || log.entityId || '—'}</td>
                    <td className="px-5 py-3 text-xs text-[#CBD5E1] max-w-xs truncate">{log.details || '—'}</td>
                    <td className="px-5 py-3 text-xs text-[#64748B] whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}
