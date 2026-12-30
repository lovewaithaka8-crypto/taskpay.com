import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Save, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime } from '../../lib/constants';
import {
  CommercialAccessGrant,
  CommercialAuditLogRecord,
  CommercialSettings,
  PremiumEnforcementStage,
  PremiumSubscriptionRecord,
  RegistrationMode,
  RegistrationStatus,
  WithdrawalFeeType,
  createCommercialAccessGrant,
  fetchAdminCommercialControl,
  manageCustomerPremium,
  previewCommercialWithdrawalFee,
  revokeCommercialAccessGrant,
  saveAdminCommercialSettings,
} from '../../lib/commercialClient';
import {
  EmptyState,
  LoadingRows,
  PageHeader,
  StatusText,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

type TabKey =
  | 'registration'
  | 'activation'
  | 'premium'
  | 'enforcement'
  | 'withdrawals'
  | 'free_access'
  | 'subscriptions'
  | 'payments'
  | 'audit';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'registration', label: 'Registration Control' },
  { key: 'activation', label: 'Activation Fee Settings' },
  { key: 'premium', label: 'Premium Management' },
  { key: 'enforcement', label: 'Payment Enforcement' },
  { key: 'withdrawals', label: 'Withdrawal Fee Settings' },
  { key: 'free_access', label: 'Free Access Management' },
  { key: 'subscriptions', label: 'Subscriptions' },
  { key: 'payments', label: 'Payment History' },
  { key: 'audit', label: 'Audit Logs' },
];

const ENFORCEMENT_OPTIONS: Array<{ value: PremiumEnforcementStage; label: string }> = [
  { value: 'during_registration', label: 'During registration' },
  { value: 'after_registration', label: 'Immediately after registration' },
  { value: 'before_workspace', label: 'Before entering workspace' },
  { value: 'before_posting_tasks', label: 'Before posting tasks' },
  { value: 'before_submitting_proposals', label: 'Before submitting proposals' },
  { value: 'before_premium_features', label: 'Before accessing premium features' },
  { value: 'after_free_period', label: 'After specified free-use period' },
  { value: 'manual', label: 'Manually selected stage' },
];

export function AdminCommercialControl() {
  const { isSuperAdmin } = useAuth();
  const { pushToast } = usePlatform();

  const [tab, setTab] = useState<TabKey>('registration');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [settings, setSettings] = useState<CommercialSettings | null>(null);
  const [subscriptions, setSubscriptions] = useState<PremiumSubscriptionRecord[]>([]);
  const [grants, setGrants] = useState<CommercialAccessGrant[]>([]);
  const [auditLogs, setAuditLogs] = useState<CommercialAuditLogRecord[]>([]);
  const [transactions, setTransactions] = useState<Array<Record<string, unknown>>>([]);
  const [saveReason, setSaveReason] = useState('');

  // Fee preview simulator (real server endpoint)
  const [previewAmt, setPreviewAmt] = useState('1000');
  const [previewCurr, setPreviewCurr] = useState('KES');
  const [previewResult, setPreviewResult] = useState<{
    requestedAmount: number;
    appliedFee: number;
    payableAmount: number;
    effectivePercent: number;
    isZeroFee: boolean;
  } | null>(null);

  // Grant form
  const [grantType, setGrantType] = useState<'free_registration' | 'free_premium' | 'temporary_premium'>('free_premium');
  const [grantScope, setGrantScope] = useState<'individual' | 'all_customers'>('individual');
  const [grantEmail, setGrantEmail] = useState('');
  const [grantExpiry, setGrantExpiry] = useState('');
  const [grantReason, setGrantReason] = useState('');
  const [grantBusy, setGrantBusy] = useState(false);

  // Manual subscription form
  const [subEmail, setSubEmail] = useState('');
  const [subAction, setSubAction] = useState<'activate' | 'extend' | 'expire'>('activate');
  const [subDays, setSubDays] = useState('30');
  const [subReason, setSubReason] = useState('');
  const [subBusy, setSubBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminCommercialControl();
      setSettings(data.settings);
      setSubscriptions(data.subscriptions);
      setGrants(data.grants);
      setAuditLogs(data.auditLogs);
      setTransactions(data.transactions);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to load Commercial Control.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    if (!isSuperAdmin) {
      pushToast('Only the Super Admin can update global commercial settings.', 'error');
      return;
    }
    if (saveReason.trim().length < 3) {
      pushToast('Enter a brief audit reason before saving changes.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await saveAdminCommercialSettings(settings, saveReason.trim());
      setSettings(res.settings);
      setSaveReason('');
      pushToast(`Saved commercial controls (${res.changesCount} field(s) logged).`, 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save commercial settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewFee = async () => {
    try {
      const res = await previewCommercialWithdrawalFee(Number(previewAmt), previewCurr);
      setPreviewResult(res);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Preview failed.', 'error');
    }
  };

  const handleCreateGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    setGrantBusy(true);
    try {
      await createCommercialAccessGrant({
        grantType,
        scope: grantScope,
        targetEmail: grantScope === 'individual' ? grantEmail.trim() : undefined,
        expiresAt: grantExpiry ? new Date(grantExpiry).toISOString() : null,
        reason: grantReason.trim(),
      });
      pushToast('Free access grant recorded (no fake payment transaction created).', 'success');
      setGrantEmail('');
      setGrantExpiry('');
      setGrantReason('');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to grant access.', 'error');
    } finally {
      setGrantBusy(false);
    }
  };

  const handleRevokeGrant = async (grantId: string) => {
    try {
      await revokeCommercialAccessGrant(grantId, 'Revoked by Super Admin in Commercial Control.');
      pushToast('Access grant revoked.', 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to revoke grant.', 'error');
    }
  };

  const handleManageSub = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubBusy(true);
    try {
      await manageCustomerPremium({
        email: subEmail.trim(),
        action: subAction,
        days: Number(subDays) || 30,
        reason: subReason.trim(),
      });
      pushToast(`Subscription ${subAction} completed.`, 'success');
      setSubEmail('');
      setSubReason('');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update subscription.', 'error');
    } finally {
      setSubBusy(false);
    }
  };

  if (loading || !settings) return <LoadingRows rows={6} />;

  const update = <K extends keyof CommercialSettings>(key: K, value: CommercialSettings[K]) =>
    setSettings((prev) => (prev ? { ...prev, [key]: value } : prev));

  return (
    <div className="space-y-8">
      <PageHeader
        title="TASKPAY COMMERCIAL CONTROL"
        subtitle="Manage public registration, activation fees, premium pricing, payment enforcement, withdrawal fees (mandatory by default, reducible to zero), and free access exemptions."
        action={
          <button type="button" onClick={() => void loadAll()} className={secondaryBtnClass}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        }
      />

      <div className="flex flex-wrap gap-1.5 border-b border-white/[0.08] pb-3">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === t.key
                ? 'bg-[#00D98B]/15 text-[#00D98B]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Policy Settings Tabs (share single audited save footer) */}
      {['registration', 'activation', 'premium', 'enforcement', 'withdrawals'].includes(tab) && (
        <form onSubmit={handleSave} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-6">
          {tab === 'registration' && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#F8FAFC]">Registration Control</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Registration Access</label>
                  <select
                    value={settings.registrationStatus}
                    onChange={(e) => update('registrationStatus', e.target.value as RegistrationStatus)}
                    className={inputClass}
                  >
                    <option value="open">Open Public Registration</option>
                    <option value="invitation_only">Invitation-Only Registration</option>
                    <option value="suspended">Temporarily Suspended</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Registration Pricing Mode</label>
                  <select
                    value={settings.registrationMode}
                    onChange={(e) => update('registrationMode', e.target.value as RegistrationMode)}
                    className={inputClass}
                  >
                    <option value="paid">Paid Registration (Activation Fee)</option>
                    <option value="free">Free Registration</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelClass}>Suspension / Closed Notice Message</label>
                <input
                  value={settings.registrationSuspensionMessage}
                  onChange={(e) => update('registrationSuspensionMessage', e.target.value)}
                  className={inputClass}
                />
              </div>
              <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.globalFreeRegistration}
                  onChange={(e) => update('globalFreeRegistration', e.target.checked)}
                />
                Override: Enable temporary Global Free Registration for all new users
              </label>
            </div>
          )}

          {tab === 'activation' && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#F8FAFC]">Activation Fee Settings</h2>
              <p className="text-xs text-[#94A3B8]">
                Synced directly to TASKPAY Paystack checkout initialization (<span className="font-mono">platformSettings/payments</span>).
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>One-Time Activation Fee (KES)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={settings.activationFeeKes}
                    onChange={(e) => update('activationFeeKes', Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Currency</label>
                  <input value="KES" disabled className={`${inputClass} opacity-60`} />
                </div>
              </div>
            </div>
          )}

          {tab === 'premium' && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#F8FAFC]">Premium Management</h2>
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.premiumEnabled}
                    onChange={(e) => update('premiumEnabled', e.target.checked)}
                  />
                  Enable Premium Subscription System
                </label>
                <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.premiumIsFree}
                    onChange={(e) => update('premiumIsFree', e.target.checked)}
                  />
                  Make Premium Free for Everyone
                </label>
                <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.premiumAutoRenewEnabled}
                    onChange={(e) => update('premiumAutoRenewEnabled', e.target.checked)}
                  />
                  Enable Renewal Prompts
                </label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className={labelClass}>Premium Price</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={settings.premiumPriceKes}
                    onChange={(e) => update('premiumPriceKes', Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Currency</label>
                  <select
                    value={settings.premiumCurrency}
                    onChange={(e) => update('premiumCurrency', e.target.value as 'KES' | 'NGN' | 'GHS' | 'ZAR')}
                    className={inputClass}
                  >
                    <option value="KES">KES</option>
                    <option value="NGN">NGN</option>
                    <option value="GHS">GHS</option>
                    <option value="ZAR">ZAR</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Duration (Days)</label>
                  <input
                    type="number"
                    min="1"
                    max="3650"
                    value={settings.premiumDurationDays}
                    onChange={(e) => update('premiumDurationDays', Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/[0.06]">
                <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.globalFreePremium}
                    onChange={(e) => update('globalFreePremium', e.target.checked)}
                  />
                  Global Promotional Free Premium Access
                </label>
                <div>
                  <label className={labelClass}>Promo Expiry Date (Optional)</label>
                  <input
                    type="datetime-local"
                    value={settings.globalFreePremiumExpiresAt ? settings.globalFreePremiumExpiresAt.slice(0, 16) : ''}
                    onChange={(e) => update('globalFreePremiumExpiresAt', e.target.value ? new Date(e.target.value).toISOString() : null)}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'enforcement' && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-[#F8FAFC]">Payment Enforcement Stage</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>When must customers pay?</label>
                  <select
                    value={settings.enforcementStage}
                    onChange={(e) => update('enforcementStage', e.target.value as PremiumEnforcementStage)}
                    className={inputClass}
                  >
                    {ENFORCEMENT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Free-Use Period (Days)</label>
                  <input
                    type="number"
                    min="0"
                    max="365"
                    value={settings.freePeriodDays}
                    onChange={(e) => update('freePeriodDays', Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <label className={labelClass}>Manual Stage Policy Note</label>
                <input
                  value={settings.manualEnforcementNote}
                  onChange={(e) => update('manualEnforcementNote', e.target.value)}
                  placeholder="Optional note when using manual enforcement stage..."
                  className={inputClass}
                />
              </div>
            </div>
          )}

          {tab === 'withdrawals' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#F8FAFC]">Withdrawal Fee Settings</h2>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Mandatory by default (25%). Reduce to any rate or click Waive Fees to set strictly to 0.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    update('withdrawalPercentageFee', 0);
                    update('withdrawalFixedFee', 0);
                    update('withdrawalMinFee', 0);
                    if (settings.currencyFees['KES']) {
                      update('currencyFees', {
                        ...settings.currencyFees,
                        KES: { ...settings.currencyFees['KES'], percentageFee: 0, fixedFee: 0, minFee: 0 },
                      });
                    }
                  }}
                  className={secondaryBtnClass}
                >
                  Set Fee to 0% (Waive)
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className={labelClass}>Fee Type</label>
                  <select
                    value={settings.withdrawalFeeType}
                    onChange={(e) => update('withdrawalFeeType', e.target.value as WithdrawalFeeType)}
                    className={inputClass}
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Amount</option>
                    <option value="combined">Percentage + Fixed</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Percentage Fee (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="90"
                    step="0.1"
                    value={settings.withdrawalPercentageFee}
                    onChange={(e) => update('withdrawalPercentageFee', Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Fixed Fee</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={settings.withdrawalFixedFee}
                    onChange={(e) => update('withdrawalFixedFee', Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Min / Max Fee Cap (0 = none)</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min="0"
                      value={settings.withdrawalMinFee}
                      onChange={(e) => update('withdrawalMinFee', Number(e.target.value))}
                      className={inputClass}
                      placeholder="Min"
                    />
                    <input
                      type="number"
                      min="0"
                      value={settings.withdrawalMaxFee}
                      onChange={(e) => update('withdrawalMaxFee', Number(e.target.value))}
                      className={inputClass}
                      placeholder="Max"
                    />
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Minimum Withdrawal</label>
                  <input
                    type="number"
                    min="1"
                    value={settings.minWithdrawalAmount}
                    onChange={(e) => update('minWithdrawalAmount', Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Maximum Withdrawal</label>
                  <input
                    type="number"
                    min="1"
                    value={settings.maxWithdrawalAmount}
                    onChange={(e) => update('maxWithdrawalAmount', Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#050A12] border border-white/[0.08] space-y-3">
                <p className="text-xs font-semibold text-[#F8FAFC]">Live Server Fee Preview</p>
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className={labelClass}>Amount</label>
                    <input type="number" value={previewAmt} onChange={(e) => setPreviewAmt(e.target.value)} className={`${inputClass} w-36`} />
                  </div>
                  <div>
                    <label className={labelClass}>Currency</label>
                    <select value={previewCurr} onChange={(e) => setPreviewCurr(e.target.value)} className={`${inputClass} w-28`}>
                      <option value="KES">KES</option>
                      <option value="NGN">NGN</option>
                      <option value="USD">USD</option>
                    </select>
                  </div>
                  <button type="button" onClick={() => void handlePreviewFee()} className={secondaryBtnClass}>
                    Calculate Saved Rule
                  </button>
                  {previewResult && (
                    <p className="text-xs font-mono text-[#CBD5E1]">
                      Fee: <span className="text-amber-300">{previewCurr} {previewResult.appliedFee}</span> ({previewResult.effectivePercent}%) · Payable:{' '}
                      <span className="text-[#00D98B]">{previewCurr} {previewResult.payableAmount}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-white/[0.08] flex flex-col md:flex-row md:items-end gap-4">
            <div className="flex-1">
              <label className={labelClass}>Audit Reason (Required for every change)</label>
              <input
                value={saveReason}
                onChange={(e) => setSaveReason(e.target.value)}
                placeholder="Explain why you are updating this commercial setting..."
                required
                className={inputClass}
              />
            </div>
            <button type="submit" disabled={saving || !isSuperAdmin} className={primaryBtnClass}>
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : isSuperAdmin ? 'Save & Log Change' : 'Super Admin Only'}
            </button>
          </div>
        </form>
      )}

      {tab === 'free_access' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateGrant} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#00D98B]" />
              <h2 className="text-base font-bold text-[#F8FAFC]">Grant Free Access or Exemption</h2>
            </div>
            <p className="text-xs text-[#94A3B8]">Grants never generate fake Paystack transactions or payment receipts.</p>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className={labelClass}>Grant Type</label>
                <select value={grantType} onChange={(e) => setGrantType(e.target.value as typeof grantType)} className={inputClass}>
                  <option value="free_registration">Free Registration</option>
                  <option value="free_premium">Free Premium</option>
                  <option value="temporary_premium">Temporary Premium</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Scope</label>
                <select value={grantScope} onChange={(e) => setGrantScope(e.target.value as typeof grantScope)} className={inputClass}>
                  <option value="individual">Individual Customer</option>
                  <option value="all_customers">All Customers (Promo)</option>
                </select>
              </div>
              {grantScope === 'individual' && (
                <div>
                  <label className={labelClass}>Customer Email</label>
                  <input value={grantEmail} onChange={(e) => setGrantEmail(e.target.value)} required className={inputClass} />
                </div>
              )}
              <div>
                <label className={labelClass}>Expiry Date (Optional)</label>
                <input type="datetime-local" value={grantExpiry} onChange={(e) => setGrantExpiry(e.target.value)} className={inputClass} />
              </div>
            </div>
            <div>
              <label className={labelClass}>Reason (Required)</label>
              <input value={grantReason} onChange={(e) => setGrantReason(e.target.value)} required className={inputClass} />
            </div>
            <button type="submit" disabled={grantBusy || !isSuperAdmin} className={primaryBtnClass}>
              {grantBusy ? 'Granting...' : 'Grant Free Access'}
            </button>
          </form>

          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-x-auto">
            {grants.length === 0 ? (
              <div className="p-6"><EmptyState title="No active free access grants" description="Customer exemptions and promos will appear here." /></div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-5 py-3.5 font-medium">Type</th>
                    <th className="px-5 py-3.5 font-medium">Target</th>
                    <th className="px-5 py-3.5 font-medium">Expiry</th>
                    <th className="px-5 py-3.5 font-medium">Status</th>
                    <th className="px-5 py-3.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {grants.map((g) => (
                    <tr key={g.id}>
                      <td className="px-5 py-3.5 text-xs text-[#F8FAFC]">{g.grantType}</td>
                      <td className="px-5 py-3.5 text-xs text-[#CBD5E1]">{g.scope === 'all_customers' ? 'All Customers' : g.targetEmail || g.targetUserId}</td>
                      <td className="px-5 py-3.5 text-xs text-[#94A3B8]">{g.expiresAt ? formatDateTime(g.expiresAt) : 'No expiry'}</td>
                      <td className="px-5 py-3.5"><StatusText status={g.status} /></td>
                      <td className="px-5 py-3.5 text-right">
                        {g.status === 'active' && isSuperAdmin && (
                          <button type="button" onClick={() => void handleRevokeGrant(g.id)} className={secondaryBtnClass}>
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'subscriptions' && (
        <div className="space-y-6">
          <form onSubmit={handleManageSub} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#F8FAFC]">Manual Premium Activation & Extension</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className={labelClass}>Customer Email</label>
                <input value={subEmail} onChange={(e) => setSubEmail(e.target.value)} required className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Action</label>
                <select value={subAction} onChange={(e) => setSubAction(e.target.value as typeof subAction)} className={inputClass}>
                  <option value="activate">Activate</option>
                  <option value="extend">Extend (+days)</option>
                  <option value="expire">Expire Now</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Days</label>
                <input type="number" min="1" value={subDays} onChange={(e) => setSubDays(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Audit Reason</label>
                <input value={subReason} onChange={(e) => setSubReason(e.target.value)} required className={inputClass} />
              </div>
            </div>
            <button type="submit" disabled={subBusy || !isSuperAdmin} className={primaryBtnClass}>
              {subBusy ? 'Updating...' : 'Apply Subscription Update'}
            </button>
          </form>

          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-x-auto">
            {subscriptions.length === 0 ? (
              <div className="p-6"><EmptyState title="No subscription records" description="Verified paid or manually granted subscriptions will appear here." /></div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-5 py-3.5 font-medium">Customer</th>
                    <th className="px-5 py-3.5 font-medium">Source</th>
                    <th className="px-5 py-3.5 font-medium">Verified Payment</th>
                    <th className="px-5 py-3.5 font-medium">Expires</th>
                    <th className="px-5 py-3.5 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {subscriptions.map((s) => (
                    <tr key={s.id}>
                      <td className="px-5 py-3.5 text-xs text-[#F8FAFC]">{s.userEmail || s.userId}</td>
                      <td className="px-5 py-3.5 text-xs text-[#CBD5E1]">{s.source}</td>
                      <td className="px-5 py-3.5 text-xs">{s.paymentVerified ? <span className="text-[#00D98B]">Yes</span> : <span className="text-[#94A3B8]">No (grant)</span>}</td>
                      <td className="px-5 py-3.5 text-xs text-[#94A3B8]">{s.expiresAt ? formatDateTime(s.expiresAt) : '—'}</td>
                      <td className="px-5 py-3.5"><StatusText status={s.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-x-auto">
          {transactions.length === 0 ? (
            <div className="p-6"><EmptyState title="No payment history yet" description="Verified Paystack activations, deposits, premiums, and withdrawals will appear here." /></div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3.5 font-medium">Reference</th>
                  <th className="px-5 py-3.5 font-medium">Type</th>
                  <th className="px-5 py-3.5 font-medium">User</th>
                  <th className="px-5 py-3.5 font-medium">Amount</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {transactions.map((t, i) => (
                  <tr key={String(t['id'] || i)}>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#38BDF8]">{String(t['reference'] || t['id'])}</td>
                    <td className="px-5 py-3.5 text-xs text-[#CBD5E1]">{String(t['type'] || '')}</td>
                    <td className="px-5 py-3.5 text-xs text-[#F8FAFC]">{String(t['userEmail'] || t['userId'] || '')}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#00D98B]">{String(t['currency'] || 'KES')} {Number(t['amount'] ?? t['amountKes'] ?? 0).toLocaleString()}</td>
                    <td className="px-5 py-3.5"><StatusText status={String(t['status'] || 'pending')} /></td>
                    <td className="px-5 py-3.5 text-xs text-[#94A3B8]">{formatDateTime(String(t['createdAt'] || ''))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-x-auto">
          {auditLogs.length === 0 ? (
            <div className="p-6"><EmptyState title="No commercial changes logged yet" description="Every admin update records previous value, new value, admin ID, reason, and timestamp." /></div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                  <th className="px-5 py-3.5 font-medium">Timestamp</th>
                  <th className="px-5 py-3.5 font-medium">Administrator</th>
                  <th className="px-5 py-3.5 font-medium">Action / Reason</th>
                  <th className="px-5 py-3.5 font-medium">Changes (Previous → New)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-5 py-3.5 text-xs text-[#94A3B8] whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
                    <td className="px-5 py-3.5 text-xs text-[#F8FAFC]">
                      <p>{log.actorEmail}</p>
                      <p className="font-mono text-[10px] text-[#64748B]">{log.actorId}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#CBD5E1]">
                      <p className="font-semibold text-[#F8FAFC]">{log.action}</p>
                      <p className="text-[#94A3B8]">{log.reason}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-mono space-y-1">
                      {(log.changes || []).map((c, idx) => (
                        <div key={idx} className="text-[#CBD5E1]">
                          <span className="text-[#38BDF8]">{c.field}</span>:{' '}
                          <span className="text-rose-300">{JSON.stringify(c.previousValue)}</span> →{' '}
                          <span className="text-[#00D98B]">{JSON.stringify(c.newValue)}</span>
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
