import React, { useState } from 'react';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { PAYMENT_METHOD_LABELS, formatDateTime, formatMoney, formatStatusLabel } from '../../lib/constants';
import {
  DEFAULT_CURRENCY_SETTINGS,
  DEFAULT_PAYMENT_GATEWAYS,
  SUPPORTED_CURRENCY_CATALOG,
} from '../../lib/paymentGateways';
import {
  CollectionCategory,
  CurrencySettingsDoc,
  ExchangeRateRecord,
  GatewayBalanceRecord,
  GatewayEnvironment,
  GatewayIntegrationStatus,
  GatewayReconciliationRecord,
  PaymentCollection,
  PaymentGatewayConfig,
  PaymentRefundRecord,
} from '../../lib/types';
import { logFinancialAuditEvent } from '../../lib/firestoreService';
import { makeId } from '../../lib/validators';
import {
  EmptyState,
  Modal,
  StatusText,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../UIPrimitives';

export function GatewaysPanel({
  gateways,
  onReload,
}: {
  gateways: PaymentGatewayConfig[];
  onReload: () => Promise<void>;
}) {
  const { isSuperAdmin, effectiveRole } = useAuth();
  const { pushToast } = usePlatform();
  const [editing, setEditing] = useState<PaymentGatewayConfig | null>(null);
  const [busy, setBusy] = useState(false);

  const displayed = gateways.length > 0 ? gateways : DEFAULT_PAYMENT_GATEWAYS;

  const seedDefaults = async () => {
    if (!isSuperAdmin) return;
    setBusy(true);
    try {
      const now = new Date().toISOString();
      await Promise.all(
        DEFAULT_PAYMENT_GATEWAYS.map((g) =>
          setDoc(doc(db, 'paymentGateways', g.id), { ...g, updatedAt: now })
        )
      );
      await logFinancialAuditEvent({
        action: 'payment_gateways_initialized',
        entityType: 'paymentGateways',
        details: 'Initialized default 7 payment gateway configurations (sandbox / awaiting configuration)',
        actorRole: effectiveRole,
      });
      pushToast('Initialized all 7 payment gateways in Firestore (awaiting live credentials).', 'success');
      await onReload();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to initialize gateways.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !isSuperAdmin) return;
    setBusy(true);
    try {
      const now = new Date().toISOString();
      await setDoc(doc(db, 'paymentGateways', editing.id), {
        ...editing,
        updatedAt: now,
      });
      await logFinancialAuditEvent({
        action: 'payment_gateway_updated',
        entityType: 'paymentGateways',
        entityId: editing.id,
        providerId: editing.id,
        details: `collections=${editing.collectionsEnabled}, withdrawals=${editing.withdrawalsEnabled}, env=${editing.environment}, status=${editing.integrationStatus}`,
        actorRole: effectiveRole,
      });
      pushToast(`${editing.name} configuration saved.`, 'success');
      setEditing(null);
      await onReload();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save gateway.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0D1726] border border-white/[0.08] rounded-2xl p-5">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[#F8FAFC]">
            Multi-Gateway Registry (7 Providers)
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Configure collections, withdrawals, currencies, fees, limits, and environment separately for each provider. API secrets remain strictly in server-side Secret Manager / backend env variables.
          </p>
        </div>
        {isSuperAdmin && gateways.length === 0 && (
          <button type="button" disabled={busy} onClick={() => void seedDefaults()} className={primaryBtnClass}>
            <RefreshCw className="w-4 h-4" />
            Save Defaults to Firestore
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {displayed.map((g) => (
          <div
            key={g.id}
            className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#F8FAFC]">{g.name}</h3>
                <p className="text-[11px] text-[#94A3B8] mt-0.5 capitalize">
                  {g.providerType.replace('_', ' ')} · {g.environment.toUpperCase()} · {formatStatusLabel(g.integrationStatus)}
                </p>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setEditing({ ...g })}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:text-white cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Configure
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3">
                <p className="text-[#64748B]">Collections</p>
                <p className={`font-semibold mt-0.5 ${g.collectionsEnabled ? 'text-[#00D98B]' : 'text-rose-400'}`}>
                  {g.collectionsEnabled ? 'Enabled in Design' : 'Disabled'}
                </p>
                <p className="text-[11px] text-[#94A3B8] mt-0.5 font-mono">
                  {formatMoney(g.minCollectionUsd, 'USD')} – {formatMoney(g.maxCollectionUsd, 'USD')}
                </p>
              </div>
              <div className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3">
                <p className="text-[#64748B]">Withdrawals</p>
                <p className={`font-semibold mt-0.5 ${g.withdrawalsEnabled ? 'text-[#00D98B]' : 'text-amber-400'}`}>
                  {g.withdrawalsEnabled ? 'Enabled in Design' : 'Disabled / Verify'}
                </p>
                <p className="text-[11px] text-[#94A3B8] mt-0.5 font-mono">
                  {formatMoney(g.minWithdrawalUsd, 'USD')} – {formatMoney(g.maxWithdrawalUsd, 'USD')}
                </p>
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-[#CBD5E1]">
              <p><span className="text-[#64748B]">Currencies:</span> {g.supportedCurrencies.join(', ')}</p>
              <p><span className="text-[#64748B]">Settlement:</span> {g.settlementCurrencies.join(', ')}</p>
              <p><span className="text-[#64748B]">Withdrawal Fee:</span> {g.withdrawalFeePercent}% + {formatMoney(g.withdrawalFeeFixedUsd, 'USD')} · <span className="text-[#64748B]">FX Spread:</span> {g.conversionFeePercent}%</p>
              <p className="text-[#94A3B8] leading-relaxed">{g.capabilitiesNote}</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-[11px]">
              <span className="text-[#64748B] font-mono">
                Account: {formatStatusLabel(g.accountStatus)}
              </span>
              {g.apiDocumentationUrl && (
                <a
                  href={g.apiDocumentationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#38BDF8] hover:underline"
                >
                  Official API Docs <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Configure ${editing?.name || 'Gateway'}`}
        subtitle="Changes are logged in financialAuditLogs. Do NOT enter API secrets here — use backend Secret Manager."
        maxWidth="max-w-2xl"
      >
        {editing && (
          <form onSubmit={saveGateway} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer rounded-xl bg-[#080F1B] border border-white/[0.07] p-3">
                <input
                  type="checkbox"
                  checked={editing.collectionsEnabled}
                  onChange={(e) => setEditing({ ...editing, collectionsEnabled: e.target.checked })}
                  className="accent-[#00D98B]"
                />
                Collections Enabled
              </label>
              <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer rounded-xl bg-[#080F1B] border border-white/[0.07] p-3">
                <input
                  type="checkbox"
                  checked={editing.withdrawalsEnabled}
                  onChange={(e) => setEditing({ ...editing, withdrawalsEnabled: e.target.checked })}
                  className="accent-[#00D98B]"
                />
                Withdrawals Enabled
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Environment</label>
                <select
                  value={editing.environment}
                  onChange={(e) => setEditing({ ...editing, environment: e.target.value as GatewayEnvironment })}
                  className={inputClass}
                >
                  <option value="sandbox">Sandbox</option>
                  <option value="live">Live (requires verification)</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Integration Status</label>
                <select
                  value={editing.integrationStatus}
                  onChange={(e) => setEditing({ ...editing, integrationStatus: e.target.value as GatewayIntegrationStatus })}
                  className={inputClass}
                >
                  <option value="awaiting_configuration">Awaiting Configuration</option>
                  <option value="sandbox_configured">Sandbox Configured</option>
                  <option value="verification_pending">Verification Pending</option>
                  <option value="live_active">Live Active</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Account Status</label>
                <select
                  value={editing.accountStatus}
                  onChange={(e) => setEditing({ ...editing, accountStatus: e.target.value as PaymentGatewayConfig['accountStatus'] })}
                  className={inputClass}
                >
                  <option value="pending_verification">Pending Verification</option>
                  <option value="approved">Approved</option>
                  <option value="restricted">Restricted</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className={labelClass}>WD Fee %</label>
                <input type="number" step="0.01" min="0" value={editing.withdrawalFeePercent} onChange={(e) => setEditing({ ...editing, withdrawalFeePercent: Number(e.target.value) })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>WD Fixed (USD)</label>
                <input type="number" step="0.01" min="0" value={editing.withdrawalFeeFixedUsd} onChange={(e) => setEditing({ ...editing, withdrawalFeeFixedUsd: Number(e.target.value) })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>FX Spread %</label>
                <input type="number" step="0.01" min="0" value={editing.conversionFeePercent} onChange={(e) => setEditing({ ...editing, conversionFeePercent: Number(e.target.value) })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Col Fee %</label>
                <input type="number" step="0.01" min="0" value={editing.collectionFeePercent} onChange={(e) => setEditing({ ...editing, collectionFeePercent: Number(e.target.value) })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Min WD (USD)</label>
                <input type="number" step="0.01" min="0" value={editing.minWithdrawalUsd} onChange={(e) => setEditing({ ...editing, minWithdrawalUsd: Number(e.target.value) })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Max WD (USD)</label>
                <input type="number" step="0.01" min="0" value={editing.maxWithdrawalUsd} onChange={(e) => setEditing({ ...editing, maxWithdrawalUsd: Number(e.target.value) })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Min Col (USD)</label>
                <input type="number" step="0.01" min="0" value={editing.minCollectionUsd} onChange={(e) => setEditing({ ...editing, minCollectionUsd: Number(e.target.value) })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Max Col (USD)</label>
                <input type="number" step="0.01" min="0" value={editing.maxCollectionUsd} onChange={(e) => setEditing({ ...editing, maxCollectionUsd: Number(e.target.value) })} className={inputClass} />
              </div>
            </div>

            <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 px-4 py-3 text-[11px] text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Required server-side environment keys: <strong className="font-mono">{editing.requiredEnvKeys.join(', ')}</strong>. Do not activate Live mode until credentials and webhook verification pass sandbox tests.
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className={secondaryBtnClass}>Cancel</button>
              <button type="submit" disabled={busy} className={primaryBtnClass}>{busy ? 'Saving...' : 'Save Gateway'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function CurrencyAndRatesPanel({
  currencySettings,
  rates,
  onReload,
}: {
  currencySettings: CurrencySettingsDoc;
  rates: ExchangeRateRecord[];
  onReload: () => Promise<void>;
}) {
  const { isSuperAdmin, effectiveRole } = useAuth();
  const { pushToast } = usePlatform();
  const [form, setForm] = useState<CurrencySettingsDoc>(currencySettings || DEFAULT_CURRENCY_SETTINGS);
  const [quoteCurrency, setQuoteCurrency] = useState('KES');
  const [rateValue, setRateValue] = useState('');
  const [source, setSource] = useState('Central Bank / Verified Manual Rate');
  const [busy, setBusy] = useState(false);

  const saveCurrencySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'currencySettings', 'global'), {
        ...form,
        primaryCurrency: 'USD',
        currencySymbol: '$',
        updatedAt: new Date().toISOString(),
      });
      await logFinancialAuditEvent({
        action: 'currency_settings_updated',
        entityType: 'currencySettings',
        entityId: 'global',
        details: `Spread=${form.defaultConversionSpreadPercent}%, dualApprovalAbove=$${form.requireDualApprovalAboveUsd}`,
        actorRole: effectiveRole,
      });
      pushToast('USD accounting and FX settings saved.', 'success');
      await onReload();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const addExchangeRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(rateValue);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      pushToast('Enter a valid positive exchange rate.', 'error');
      return;
    }
    setBusy(true);
    try {
      const id = `USD_${quoteCurrency}_${Date.now()}`;
      const now = new Date().toISOString();
      await setDoc(doc(db, 'exchangeRates', id), {
        id,
        baseCurrency: 'USD',
        quoteCurrency,
        rate: numeric,
        source: source.trim() || 'Manual Verified Rate',
        status: 'active',
        updatedAt: now,
      });
      await logFinancialAuditEvent({
        action: 'exchange_rate_updated',
        entityType: 'exchangeRates',
        entityId: id,
        details: `1 USD = ${numeric} ${quoteCurrency} (${source})`,
        actorRole: effectiveRole,
      });
      setRateValue('');
      pushToast(`Published rate: 1 USD = ${numeric} ${quoteCurrency}.`, 'success');
      await onReload();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save exchange rate.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form onSubmit={saveCurrencySettings} className="lg:col-span-5 bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-[#F8FAFC]">Primary Accounting Currency (USD)</h2>
        <div className="rounded-xl bg-[#00D98B]/10 border border-[#00D98B]/25 p-3.5 text-xs text-[#E2E8F0]">
          Base currency is permanently locked to <strong>USD ($) — United States Dollar</strong> for wallets, rewards, reports, and platform accounting.
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="flex items-center gap-2 rounded-xl bg-[#080F1B] border border-white/[0.07] p-3 cursor-pointer">
            <input type="checkbox" checked={form.collectionsEnabled} disabled={!isSuperAdmin} onChange={(e) => setForm({ ...form, collectionsEnabled: e.target.checked })} className="accent-[#00D98B]" />
            Collections On
          </label>
          <label className="flex items-center gap-2 rounded-xl bg-[#080F1B] border border-white/[0.07] p-3 cursor-pointer">
            <input type="checkbox" checked={form.withdrawalsEnabled} disabled={!isSuperAdmin} onChange={(e) => setForm({ ...form, withdrawalsEnabled: e.target.checked })} className="accent-[#00D98B]" />
            Withdrawals On
          </label>
        </div>
        <div>
          <label className={labelClass}>Default FX Spread (%)</label>
          <input type="number" step="0.1" value={form.defaultConversionSpreadPercent} disabled={!isSuperAdmin} onChange={(e) => setForm({ ...form, defaultConversionSpreadPercent: Number(e.target.value) })} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>High-Value Payout Threshold (USD)</label>
          <input type="number" value={form.highValuePayoutThresholdUsd} disabled={!isSuperAdmin} onChange={(e) => setForm({ ...form, highValuePayoutThresholdUsd: Number(e.target.value) })} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Dual Approval Required Above (USD)</label>
          <input type="number" value={form.requireDualApprovalAboveUsd} disabled={!isSuperAdmin} onChange={(e) => setForm({ ...form, requireDualApprovalAboveUsd: Number(e.target.value) })} className={inputClass} />
        </div>
        {isSuperAdmin && (
          <button type="submit" disabled={busy} className={primaryBtnClass}>
            {busy ? 'Saving...' : 'Save Currency Settings'}
          </button>
        )}
      </form>

      <div className="lg:col-span-7 space-y-5">
        <form onSubmit={addExchangeRate} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#F8FAFC]">Publish Exchange Rate (Base: 1 USD)</h2>
          <p className="text-xs text-[#94A3B8]">
            Historical transactions keep the rate stored at transaction time. Updating rates here only affects future conversions.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Target Currency</label>
              <select value={quoteCurrency} onChange={(e) => setQuoteCurrency(e.target.value)} className={inputClass}>
                {SUPPORTED_CURRENCY_CATALOG.filter((c) => c.code !== 'USD').map((c) => (
                  <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Rate (1 USD = ?)</label>
              <input type="number" step="0.0001" value={rateValue} onChange={(e) => setRateValue(e.target.value)} placeholder="e.g. 129.50" className={inputClass} required />
            </div>
            <div>
              <label className={labelClass}>Trusted Source</label>
              <input value={source} onChange={(e) => setSource(e.target.value)} className={inputClass} required />
            </div>
          </div>
          <button type="submit" disabled={busy} className={primaryBtnClass}>
            <Plus className="w-4 h-4" />
            Save Active Rate
          </button>
        </form>

        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08]">
            <h3 className="text-sm font-bold text-[#F8FAFC]">Recorded Exchange Rates ({rates.length})</h3>
          </div>
          {rates.length === 0 ? (
            <p className="px-6 py-8 text-xs text-[#94A3B8]">
              No foreign exchange rates published yet. Students withdrawing in non-USD currencies will see a clear notice until a rate is recorded here.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-5 py-3 font-medium">Pair</th>
                    <th className="px-5 py-3 font-medium text-right">Rate</th>
                    <th className="px-5 py-3 font-medium">Source</th>
                    <th className="px-5 py-3 font-medium">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {rates.map((r) => (
                    <tr key={r.id}>
                      <td className="px-5 py-3 font-mono text-xs text-[#F8FAFC]">{r.baseCurrency}/{r.quoteCurrency}</td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-[#00D98B] tabular-nums">{r.rate}</td>
                      <td className="px-5 py-3 text-xs text-[#94A3B8]">{r.source}</td>
                      <td className="px-5 py-3 text-xs text-[#64748B] tabular-nums whitespace-nowrap">{formatDateTime(r.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CollectionsPanel({
  collections,
  gateways,
  rates,
  onReload,
}: {
  collections: PaymentCollection[];
  gateways: PaymentGatewayConfig[];
  rates: ExchangeRateRecord[];
  onReload: () => Promise<void>;
}) {
  const { firebaseUser, effectiveRole } = useAuth();
  const { pushToast } = usePlatform();
  const [openAdd, setOpenAdd] = useState(false);
  const [payerName, setPayerName] = useState('');
  const [payerEmail, setPayerEmail] = useState('');
  const [category, setCategory] = useState<CollectionCategory>('task_funding');
  const [providerId, setProviderId] = useState('mpesa');
  const [origCurrency, setOrigCurrency] = useState('KES');
  const [origAmount, setOrigAmount] = useState('');
  const [providerRef, setProviderRef] = useState('');
  const [busy, setBusy] = useState(false);

  const activeGateways = gateways.length > 0 ? gateways : DEFAULT_PAYMENT_GATEWAYS;

  const createCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const amt = Number(origAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      pushToast('Enter a valid positive collection amount.', 'error');
      return;
    }
    const matchingRate =
      origCurrency === 'USD'
        ? 1
        : rates.find((r) => r.baseCurrency === 'USD' && r.quoteCurrency === origCurrency && r.status === 'active')?.rate || 0;
    if (origCurrency !== 'USD' && matchingRate <= 0) {
      pushToast(`Publish a USD/${origCurrency} exchange rate first before recording a ${origCurrency} collection.`, 'error');
      return;
    }

    setBusy(true);
    try {
      const id = makeId('col');
      const now = new Date().toISOString();
      const usdAmount = origCurrency === 'USD' ? amt : Number((amt / matchingRate).toFixed(2));
      const gw = activeGateways.find((g) => g.id === providerId);
      const feeUsd = gw ? Number((usdAmount * (gw.collectionFeePercent / 100) + gw.collectionFeeFixedUsd).toFixed(2)) : 0;

      await setDoc(doc(db, 'paymentCollections', id), {
        id,
        reference: `COL-${id.slice(-8).toUpperCase()}`,
        idempotencyKey: `idem_${id}`,
        payerName: payerName.trim(),
        payerEmail: payerEmail.trim(),
        category,
        providerId,
        environment: gw?.environment || 'sandbox',
        originalAmount: amt,
        originalCurrency: origCurrency,
        exchangeRate: matchingRate,
        usdAmount,
        providerFeeUsd: feeUsd,
        conversionFeeUsd: 0,
        netUsdAmount: Number(Math.max(0, usdAmount - feeUsd).toFixed(2)),
        ...(providerRef.trim() ? { providerReference: providerRef.trim() } : {}),
        status: 'pending_verification',
        createdAt: now,
        updatedAt: now,
      });

      await logFinancialAuditEvent({
        action: 'payment_collection_recorded',
        entityType: 'paymentCollections',
        entityId: id,
        providerId,
        usdAmount,
        originalAmount: amt,
        originalCurrency: origCurrency,
        reference: providerRef.trim() || id,
        details: `Pending verification — ${category}`,
        actorRole: effectiveRole,
      });

      setOpenAdd(false);
      setPayerName('');
      setPayerEmail('');
      setOrigAmount('');
      setProviderRef('');
      pushToast('Collection logged as Pending Verification.', 'success');
      await onReload();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to record collection.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const verifyCollection = async (c: PaymentCollection) => {
    if (!firebaseUser) return;
    if (!c.providerReference) {
      pushToast('Cannot verify without a real provider transaction reference.', 'error');
      return;
    }
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'paymentCollections', c.id), {
        status: 'confirmed',
        verifiedBy: firebaseUser.uid,
        verifiedAt: now,
        updatedAt: now,
      });
      await setDoc(doc(db, 'paymentTransactions', `ptx_${c.id}`), {
        id: `ptx_${c.id}`,
        reference: c.reference,
        idempotencyKey: c.idempotencyKey,
        direction: 'collection',
        providerId: c.providerId,
        originalAmount: c.originalAmount,
        originalCurrency: c.originalCurrency,
        exchangeRate: c.exchangeRate,
        usdAmount: c.usdAmount,
        feeUsd: c.providerFeeUsd + c.conversionFeeUsd,
        netUsdAmount: c.netUsdAmount,
        providerReference: c.providerReference,
        status: 'confirmed',
        auditReference: c.id,
        createdAt: now,
      });
      await logFinancialAuditEvent({
        action: 'payment_collection_confirmed',
        entityType: 'paymentCollections',
        entityId: c.id,
        providerId: c.providerId,
        usdAmount: c.usdAmount,
        originalAmount: c.originalAmount,
        originalCurrency: c.originalCurrency,
        reference: c.providerReference,
        details: 'Verified with provider reference',
        actorRole: effectiveRole,
      });
      pushToast(`Collection ${c.reference} confirmed (${formatMoney(c.usdAmount, 'USD')}).`, 'success');
      await onReload();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Verification failed.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-[#94A3B8]">
          Collections never credit accounts from screenshots or redirects. Only verified provider references confirm receipt.
        </p>
        <button type="button" onClick={() => setOpenAdd(true)} className={primaryBtnClass}>
          <Plus className="w-4 h-4" />
          Log Collection Entry
        </button>
      </div>

      {collections.length === 0 ? (
        <EmptyState
          title="No payment collections recorded"
          description="Incoming deposits, task funding, or approved service charges appear here with both original and USD accounting amounts."
        />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3 font-medium">Reference / Payer</th>
                  <th className="px-5 py-3 font-medium">Provider / Category</th>
                  <th className="px-5 py-3 font-medium text-right">Original</th>
                  <th className="px-5 py-3 font-medium text-right">USD Equiv</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {collections.map((c) => (
                  <tr key={c.id}>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-mono text-[#F8FAFC]">{c.reference}</p>
                      <p className="text-[#94A3B8]">{c.payerName} · {c.payerEmail}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="text-[#CBD5E1]">{PAYMENT_METHOD_LABELS[c.providerId] || c.providerId}</p>
                      <p className="text-[#64748B]">{formatStatusLabel(c.category)}</p>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-[#CBD5E1] tabular-nums">
                      {formatMoney(c.originalAmount, c.originalCurrency)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-[#00D98B] tabular-nums">
                      {formatMoney(c.usdAmount, 'USD')}
                    </td>
                    <td className="px-5 py-3.5"><StatusText status={c.status} /></td>
                    <td className="px-5 py-3.5 text-right">
                      {c.status === 'pending_verification' && c.providerReference && (
                        <button
                          type="button"
                          onClick={() => void verifyCollection(c)}
                          className="inline-flex items-center gap-1 text-xs text-[#00D98B] hover:underline cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Confirm
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={openAdd} onClose={() => setOpenAdd(false)} title="Record Incoming Payment Collection">
        <form onSubmit={createCollection} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Payer Name</label>
              <input value={payerName} onChange={(e) => setPayerName(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className={labelClass}>Payer Email</label>
              <input type="email" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} className={inputClass} required />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as CollectionCategory)} className={inputClass}>
                <option value="task_funding">Task Funding</option>
                <option value="client_deposit">Client Deposit</option>
                <option value="service_charge">Service Charge</option>
                <option value="other">Other Approved Collection</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Provider</label>
              <select value={providerId} onChange={(e) => setProviderId(e.target.value)} className={inputClass}>
                {activeGateways.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Original Currency</label>
              <select value={origCurrency} onChange={(e) => setOrigCurrency(e.target.value)} className={inputClass}>
                {SUPPORTED_CURRENCY_CATALOG.map((c) => (
                  <option key={c.code} value={c.code}>{c.code}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Original Amount</label>
              <input type="number" step="0.01" min="0.01" value={origAmount} onChange={(e) => setOrigAmount(e.target.value)} className={inputClass} required />
            </div>
          </div>
          <div>
            <label className={labelClass}>Provider Transaction Reference</label>
            <input value={providerRef} onChange={(e) => setProviderRef(e.target.value)} placeholder="e.g. M-Pesa / PayPal / Paystack reference" className={`${inputClass} font-mono`} />
          </div>
          <button type="submit" disabled={busy} className={primaryBtnClass}>
            {busy ? 'Recording...' : 'Save Collection Entry'}
          </button>
        </form>
      </Modal>
    </div>
  );
}

export function BalancesAndReconciliationPanels({
  mode,
  balances,
  reconciliations,
  refunds,
  gateways,
  collections,
  onReload,
}: {
  mode: 'balances' | 'reconciliation' | 'refunds';
  balances: GatewayBalanceRecord[];
  reconciliations: GatewayReconciliationRecord[];
  refunds: PaymentRefundRecord[];
  gateways: PaymentGatewayConfig[];
  collections: PaymentCollection[];
  onReload: () => Promise<void>;
}) {
  const { firebaseUser, effectiveRole } = useAuth();
  const { pushToast } = usePlatform();
  const [busy, setBusy] = useState(false);

  // Balance form
  const [bProvider, setBProvider] = useState('mpesa');
  const [bCurrency, setBCurrency] = useState('USD');
  const [bAvail, setBAvail] = useState('');
  const [bUsdEquiv, setBUsdEquiv] = useState('');
  const [bNotes, setBNotes] = useState('');

  // Reconciliation form
  const [rProvider, setRProvider] = useState('mpesa');
  const [rPeriod, setRPeriod] = useState('');
  const [rProvTotal, setRProvTotal] = useState('');
  const [rLedgerTotal, setRLedgerTotal] = useState('');

  // Refund form
  const [refColId, setRefColId] = useState('');
  const [refReason, setRefReason] = useState('');

  const activeGateways = gateways.length > 0 ? gateways : DEFAULT_PAYMENT_GATEWAYS;

  if (mode === 'balances') {
    const saveBalance = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!firebaseUser) return;
      setBusy(true);
      try {
        const id = `${bProvider}_${bCurrency}`;
        const now = new Date().toISOString();
        await setDoc(doc(db, 'gatewayBalances', id), {
          id,
          providerId: bProvider,
          currency: bCurrency,
          availableBalance: Number(bAvail) || 0,
          pendingBalance: 0,
          usdEquivalent: Number(bUsdEquiv || bAvail) || 0,
          source: 'manual_statement',
          statementDate: now.slice(0, 10),
          notes: bNotes.trim(),
          recordedBy: firebaseUser.uid,
          updatedAt: now,
        });
        await logFinancialAuditEvent({
          action: 'gateway_balance_recorded',
          entityType: 'gatewayBalances',
          entityId: id,
          providerId: bProvider,
          usdAmount: Number(bUsdEquiv || bAvail) || 0,
          details: 'Manual statement balance recorded (no fabricated API figure)',
          actorRole: effectiveRole,
        });
        setBAvail('');
        setBUsdEquiv('');
        setBNotes('');
        pushToast('Verified statement balance recorded.', 'success');
        await onReload();
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Unable to save balance.', 'error');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-5">
        <form onSubmit={saveBalance} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#F8FAFC]">Record Verified Gateway Statement Balance</h2>
          <p className="text-xs text-[#94A3B8]">
            Automated gateway balance sync requires live backend credentials. Until connected, only record real balances taken directly from provider merchant statements.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select value={bProvider} onChange={(e) => setBProvider(e.target.value)} className={inputClass}>
              {activeGateways.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
            <select value={bCurrency} onChange={(e) => setBCurrency(e.target.value)} className={inputClass}>
              {SUPPORTED_CURRENCY_CATALOG.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
            </select>
            <input type="number" step="0.01" value={bAvail} onChange={(e) => setBAvail(e.target.value)} placeholder="Statement Balance" className={inputClass} required />
            <input type="number" step="0.01" value={bUsdEquiv} onChange={(e) => setBUsdEquiv(e.target.value)} placeholder="USD Equivalent" className={inputClass} required />
          </div>
          <input value={bNotes} onChange={(e) => setBNotes(e.target.value)} placeholder="Statement reference / date note" className={inputClass} />
          <button type="submit" disabled={busy} className={primaryBtnClass}>Record Statement Balance</button>
        </form>

        {balances.length === 0 ? (
          <EmptyState title="No verified gateway balances recorded" description="Live balances are never fabricated. Connect merchant APIs or log statement balances above." />
        ) : (
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3 font-medium">Provider</th>
                  <th className="px-5 py-3 font-medium">Source</th>
                  <th className="px-5 py-3 font-medium text-right">Original</th>
                  <th className="px-5 py-3 font-medium text-right">USD Equiv</th>
                  <th className="px-5 py-3 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {balances.map((b) => (
                  <tr key={b.id}>
                    <td className="px-5 py-3 text-xs font-medium text-[#F8FAFC]">{PAYMENT_METHOD_LABELS[b.providerId] || b.providerId}</td>
                    <td className="px-5 py-3 text-xs text-[#94A3B8]">{formatStatusLabel(b.source)}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-[#CBD5E1]">{formatMoney(b.availableBalance, b.currency)}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-[#00D98B]">{formatMoney(b.usdEquivalent, 'USD')}</td>
                    <td className="px-5 py-3 text-xs text-[#64748B]">{formatDateTime(b.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'reconciliation') {
    const saveRec = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!firebaseUser) return;
      const pTotal = Number(rProvTotal) || 0;
      const lTotal = Number(rLedgerTotal) || 0;
      const variance = Number((pTotal - lTotal).toFixed(2));
      const id = makeId('rec');
      setBusy(true);
      try {
        await setDoc(doc(db, 'gatewayReconciliation', id), {
          id,
          providerId: rProvider,
          periodLabel: rPeriod.trim() || new Date().toISOString().slice(0, 10),
          currency: 'USD',
          providerTotal: pTotal,
          ledgerTotalUsd: lTotal,
          varianceUsd: variance,
          status: variance === 0 ? 'matched' : 'variance_detected',
          reconciledBy: firebaseUser.uid,
          createdAt: new Date().toISOString(),
        });
        await logFinancialAuditEvent({
          action: 'gateway_reconciliation_logged',
          entityType: 'gatewayReconciliation',
          entityId: id,
          providerId: rProvider,
          usdAmount: variance,
          details: `Period=${rPeriod}, variance=$${variance}`,
          actorRole: effectiveRole,
        });
        setRPeriod('');
        setRProvTotal('');
        setRLedgerTotal('');
        pushToast(variance === 0 ? 'Reconciliation matched cleanly.' : `Variance detected: ${formatMoney(variance, 'USD')}.`, variance === 0 ? 'success' : 'info');
        await onReload();
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Unable to save reconciliation.', 'error');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-5">
        <form onSubmit={saveRec} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#F8FAFC]">Log Provider vs USD Ledger Reconciliation</h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select value={rProvider} onChange={(e) => setRProvider(e.target.value)} className={inputClass}>
              {activeGateways.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
            <input value={rPeriod} onChange={(e) => setRPeriod(e.target.value)} placeholder="Period (e.g. 2026-12)" className={inputClass} required />
            <input type="number" step="0.01" value={rProvTotal} onChange={(e) => setRProvTotal(e.target.value)} placeholder="Provider Total (USD)" className={inputClass} required />
            <input type="number" step="0.01" value={rLedgerTotal} onChange={(e) => setRLedgerTotal(e.target.value)} placeholder="Ledger Total (USD)" className={inputClass} required />
          </div>
          <button type="submit" disabled={busy} className={primaryBtnClass}>Run Reconciliation Check</button>
        </form>

        {reconciliations.length === 0 ? (
          <EmptyState title="No reconciliation logs yet" description="Compare provider settlement reports against the USD ledger to surface variances." />
        ) : (
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3 font-medium">Provider / Period</th>
                  <th className="px-5 py-3 font-medium text-right">Provider Total</th>
                  <th className="px-5 py-3 font-medium text-right">Ledger Total</th>
                  <th className="px-5 py-3 font-medium text-right">Variance</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {reconciliations.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-3 text-xs text-[#F8FAFC]">{PAYMENT_METHOD_LABELS[r.providerId] || r.providerId} · {r.periodLabel}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-[#CBD5E1]">{formatMoney(r.providerTotal, 'USD')}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-[#CBD5E1]">{formatMoney(r.ledgerTotalUsd, 'USD')}</td>
                    <td className={`px-5 py-3 text-right font-mono text-xs font-semibold ${r.varianceUsd === 0 ? 'text-[#00D98B]' : 'text-amber-400'}`}>
                      {formatMoney(r.varianceUsd, 'USD')}
                    </td>
                    <td className="px-5 py-3"><StatusText status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // refunds
  const submitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const col = collections.find((c) => c.id === refColId);
    if (!col) {
      pushToast('Select a confirmed collection to refund.', 'error');
      return;
    }
    setBusy(true);
    try {
      const id = makeId('rf');
      await setDoc(doc(db, 'paymentRefunds', id), {
        id,
        collectionId: col.id,
        reference: col.reference,
        providerId: col.providerId,
        originalAmount: col.originalAmount,
        originalCurrency: col.originalCurrency,
        usdAmount: col.usdAmount,
        reason: refReason.trim(),
        status: 'requested',
        requestedBy: firebaseUser.uid,
        createdAt: new Date().toISOString(),
      });
      await logFinancialAuditEvent({
        action: 'payment_refund_requested',
        entityType: 'paymentRefunds',
        entityId: id,
        providerId: col.providerId,
        usdAmount: col.usdAmount,
        reference: col.reference,
        details: refReason.trim(),
        actorRole: effectiveRole,
      });
      setRefColId('');
      setRefReason('');
      pushToast('Refund request logged.', 'success');
      await onReload();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to log refund.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={submitRefund} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-[#F8FAFC]">Initiate Refund Request</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select value={refColId} onChange={(e) => setRefColId(e.target.value)} className={inputClass} required>
            <option value="">Select confirmed collection...</option>
            {collections.filter((c) => c.status === 'confirmed').map((c) => (
              <option key={c.id} value={c.id}>
                {c.reference} — {formatMoney(c.usdAmount, 'USD')} ({c.payerName})
              </option>
            ))}
          </select>
          <input value={refReason} onChange={(e) => setRefReason(e.target.value)} placeholder="Refund justification" className={inputClass} required />
        </div>
        <button type="submit" disabled={busy} className={primaryBtnClass}>Create Refund Request</button>
      </form>

      {refunds.length === 0 ? (
        <EmptyState title="No refund records" description="Refund requests and provider refund confirmations appear here." />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                <th className="px-5 py-3 font-medium">Reference / Provider</th>
                <th className="px-5 py-3 font-medium">Reason</th>
                <th className="px-5 py-3 font-medium text-right">USD Amount</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {refunds.map((rf) => (
                <tr key={rf.id}>
                  <td className="px-5 py-3 text-xs text-[#F8FAFC] font-mono">{rf.reference} · {rf.providerId}</td>
                  <td className="px-5 py-3 text-xs text-[#CBD5E1]">{rf.reason}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs text-[#00D98B]">{formatMoney(rf.usdAmount, 'USD')}</td>
                  <td className="px-5 py-3"><StatusText status={rf.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
