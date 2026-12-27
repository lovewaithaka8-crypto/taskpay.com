import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { AlertTriangle, BookmarkPlus, Trash2 } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { PAYMENT_METHOD_LABELS, formatDateTime, formatMoney } from '../../lib/constants';
import {
  DEFAULT_CURRENCY_SETTINGS,
  DEFAULT_PAYMENT_GATEWAYS,
  calculateWithdrawalPreview,
  findExchangeRate,
} from '../../lib/paymentGateways';
import {
  CurrencySettingsDoc,
  ExchangeRateRecord,
  PaymentGatewayConfig,
  PaymentMethod,
  SavedPayoutMethod,
  Wallet,
  Withdrawal,
} from '../../lib/types';
import { makeId } from '../../lib/validators';
import { createNotification } from '../../lib/firestoreService';
import {
  DEFAULT_PAYSTACK_CONFIG,
  fetchPaystackStatus,
  previewWithdrawalKes,
  requestPaystackWithdrawal,
} from '../../lib/paystackClient';
import { PaystackPaymentConfig, PaystackWithdrawalRequest } from '../../lib/types';
import {
  EmptyState,
  LoadingRows,
  PageHeader,
  StatusText,
  inputClass,
  labelClass,
  primaryBtnClass,
} from '../../components/UIPrimitives';

function getAccountPlaceholder(method: PaymentMethod): string {
  switch (method) {
    case 'paypal':
      return 'PayPal email address (e.g. name@example.com)';
    case 'equity_bank':
    case 'kcb_bank':
    case 'bank_transfer':
      return 'Account Name / Branch / Account Number';
    default:
      return '+2547... — Registered Mobile Money Name';
  }
}

function getAccountLabel(method: PaymentMethod): string {
  switch (method) {
    case 'paypal':
      return 'PayPal Email Address';
    case 'equity_bank':
    case 'kcb_bank':
    case 'bank_transfer':
      return 'Account Name, Branch & Account Number';
    default:
      return 'Mobile Money Phone Number & Registered Name';
  }
}

export function StudentWithdrawals() {
  const { firebaseUser, userRecord, studentProfile, refreshAuthProfile } = useAuth();
  const { settings, pushToast } = usePlatform();

  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [gateways, setGateways] = useState<PaymentGatewayConfig[]>(DEFAULT_PAYMENT_GATEWAYS);
  const [rates, setRates] = useState<ExchangeRateRecord[]>([]);
  const [currencySettings, setCurrencySettings] = useState<CurrencySettingsDoc>(DEFAULT_CURRENCY_SETTINGS);
  const [loading, setLoading] = useState(true);

  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    (studentProfile?.preferredPaymentMethod as PaymentMethod) || 'mpesa'
  );
  const [destinationCurrency, setDestinationCurrency] = useState('KES');
  const [accountDetails, setAccountDetails] = useState(studentProfile?.preferredPaymentAccount || '');
  const [saveMethod, setSaveMethod] = useState(false);
  const [methodLabel, setMethodLabel] = useState('');
  const [busy, setBusy] = useState(false);

  const [psConfig, setPsConfig] = useState<PaystackPaymentConfig>(DEFAULT_PAYSTACK_CONFIG);
  const [psRequests, setPsRequests] = useState<PaystackWithdrawalRequest[]>([]);
  const [psAmount, setPsAmount] = useState('1000');
  const [psChannel, setPsChannel] = useState<'mpesa' | 'bank'>('mpesa');
  const [psAccountName, setPsAccountName] = useState(userRecord?.fullName || '');
  const [psAccountNumber, setPsAccountNumber] = useState(userRecord?.phone || '');
  const [psBankCode, setPsBankCode] = useState('');
  const [psBusy, setPsBusy] = useState(false);

  useEffect(() => {
    fetchPaystackStatus().then((r) => setPsConfig(r.config)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    return onSnapshot(
      query(collection(db, 'withdrawalRequests'), where('userId', '==', firebaseUser.uid), limit(50)),
      (snap) => {
        setPsRequests(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<PaystackWithdrawalRequest, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
      },
      () => {}
    );
  }, [firebaseUser?.uid]);

  const psPreview = previewWithdrawalKes(Number(psAmount) || 0, psConfig.withdrawalChargePercent);

  const handlePsWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setPsBusy(true);
    try {
      const res = await requestPaystackWithdrawal({
        amountKes: Number(psAmount),
        payoutChannel: psChannel,
        accountName: psAccountName.trim() || userRecord?.fullName || '',
        accountNumber: psAccountNumber.trim(),
        bankCode: psChannel === 'bank' ? psBankCode.trim() : undefined,
      });
      pushToast(
        `Submitted ${res.reference}: KSh ${res.requestedAmount} requested, KSh ${res.chargeAmount} charge (${res.chargePercent}%), KSh ${res.payableAmount} payable.`,
        'success'
      );
      setPsAmount('');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to submit Paystack withdrawal request.', 'error');
    } finally {
      setPsBusy(false);
    }
  };

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    const uid = firebaseUser.uid;
    const unsubWallet = onSnapshot(doc(db, 'wallets', uid), (snap) => {
      setWallet(snap.exists() ? (snap.data() as Wallet) : null);
    });
    const unsubList = onSnapshot(
      query(collection(db, 'withdrawals'), where('studentId', '==', uid), limit(100)),
      (snap) => {
        setWithdrawals(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Withdrawal, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    const unsubGateways = onSnapshot(
      collection(db, 'paymentGateways'),
      (snap) => {
        if (!snap.empty) {
          setGateways(
            snap.docs.map((d) => ({ ...(d.data() as PaymentGatewayConfig), id: d.id }))
          );
        } else {
          setGateways(DEFAULT_PAYMENT_GATEWAYS);
        }
      },
      () => setGateways(DEFAULT_PAYMENT_GATEWAYS)
    );
    const unsubRates = onSnapshot(
      collection(db, 'exchangeRates'),
      (snap) => {
        setRates(
          snap.docs.map((d) => ({ ...(d.data() as ExchangeRateRecord), id: d.id }))
        );
      },
      () => {}
    );
    const unsubCurrency = onSnapshot(
      doc(db, 'currencySettings', 'global'),
      (snap) => {
        if (snap.exists()) {
          setCurrencySettings(snap.data() as CurrencySettingsDoc);
        }
      },
      () => {}
    );

    return () => {
      unsubWallet();
      unsubList();
      unsubGateways();
      unsubRates();
      unsubCurrency();
    };
  }, [firebaseUser?.uid]);

  const withdrawalGateways = useMemo(
    () => gateways.filter((g) => g.withdrawalsEnabled && g.integrationStatus !== 'disabled'),
    [gateways]
  );

  const selectedGateway = useMemo(
    () => withdrawalGateways.find((g) => g.id === paymentMethod) || withdrawalGateways[0],
    [withdrawalGateways, paymentMethod]
  );

  useEffect(() => {
    if (!selectedGateway) return;
    if (selectedGateway.id !== paymentMethod) {
      setPaymentMethod(selectedGateway.id as PaymentMethod);
    }
    if (!selectedGateway.supportedCurrencies.includes(destinationCurrency)) {
      setDestinationCurrency(selectedGateway.supportedCurrencies[0] || 'USD');
    }
  }, [selectedGateway, paymentMethod, destinationCurrency]);

  const savedMethods = studentProfile?.savedPayoutMethods || [];

  const accountingCurrency = 'USD';
  const walletCurrency = wallet?.currency || settings.currency || 'USD';
  const available = wallet?.availableBalance || 0;
  const pendingReserved = withdrawals
    .filter((w) => ['pending', 'under_review', 'approved', 'processing'].includes(w.status))
    .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
  const withdrawableNow = Math.max(0, available - pendingReserved);

  const numericAmount = Number(amount) || 0;
  const activeRate = findExchangeRate(rates, destinationCurrency);
  const preview = calculateWithdrawalPreview({
    usdAmount: numericAmount,
    gateway: selectedGateway,
    destinationCurrency,
    rateRecord: activeRate,
    globalWithdrawalFeeUsd: settings.withdrawalFee || 0,
    globalSpreadPercent: currencySettings.defaultConversionSpreadPercent || 0,
  });

  const minAllowed = Math.max(settings.minWithdrawalAmount || 0, selectedGateway?.minWithdrawalUsd || 0);
  const maxAllowed = Math.min(
    settings.maxWithdrawalAmount || 1000000,
    selectedGateway?.maxWithdrawalUsd || 1000000
  );
  const missingFxRate = preview.hasConversion && !activeRate;

  const applySavedMethod = (m: SavedPayoutMethod) => {
    setPaymentMethod(m.providerId);
    setDestinationCurrency(m.destinationCurrency);
    setAccountDetails(m.accountDetails);
  };

  const removeSavedMethod = async (id: string) => {
    if (!firebaseUser) return;
    try {
      const next = savedMethods.filter((m) => m.id !== id);
      await updateDoc(doc(db, 'studentProfiles', firebaseUser.uid), {
        savedPayoutMethods: next,
        updatedAt: new Date().toISOString(),
      });
      await refreshAuthProfile();
      pushToast('Saved payout method removed.', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not remove payout method.', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !userRecord || !selectedGateway) return;
    if (!currencySettings.withdrawalsEnabled) {
      pushToast('Withdrawals are temporarily paused by administration.', 'error');
      return;
    }
    if (userRecord.accountStatus !== 'active') {
      pushToast('Only active, approved accounts can submit withdrawals.', 'error');
      return;
    }
    if (numericAmount < minAllowed) {
      pushToast(`Minimum withdrawal for ${selectedGateway.name} is ${formatMoney(minAllowed, accountingCurrency)}.`, 'error');
      return;
    }
    if (numericAmount > maxAllowed) {
      pushToast(`Maximum withdrawal for ${selectedGateway.name} is ${formatMoney(maxAllowed, accountingCurrency)}.`, 'error');
      return;
    }
    if (numericAmount > withdrawableNow) {
      pushToast(
        pendingReserved > 0
          ? `Amount exceeds your unreserved balance (${formatMoney(withdrawableNow, accountingCurrency)} available after ${formatMoney(pendingReserved, accountingCurrency)} in pending requests).`
          : 'Requested amount exceeds your available wallet balance.',
        'error'
      );
      return;
    }
    if (!accountDetails.trim()) {
      pushToast('Enter your destination payment details.', 'error');
      return;
    }
    if (missingFxRate) {
      pushToast(
        `No active USD → ${destinationCurrency} exchange rate is configured yet. Select USD or wait for finance to publish the verified rate.`,
        'error'
      );
      return;
    }

    setBusy(true);
    try {
      const id = makeId('wd');
      const now = new Date().toISOString();

      await setDoc(doc(db, 'withdrawals', id), {
        studentId: firebaseUser.uid,
        studentName: userRecord.fullName.slice(0, 120),
        studentEmail: userRecord.email.slice(0, 200),
        amount: numericAmount,
        fee: preview.totalFeeUsd,
        netAmount: preview.netUsdAmount,
        currency: accountingCurrency,
        paymentMethod: selectedGateway.id as PaymentMethod,
        providerId: selectedGateway.id,
        destinationCurrency,
        exchangeRate: preview.exchangeRate,
        providerFee: preview.providerFeeUsd,
        conversionFee: preview.conversionFeeUsd,
        estimatedDestinationAmount: preview.estimatedDestinationAmount,
        accountDetails: accountDetails.trim().slice(0, 200),
        fundsReserved: true,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });

      if (saveMethod && savedMethods.length < 20) {
        const cleanDetails = accountDetails.trim().slice(0, 180);
        const alreadySaved = savedMethods.some(
          (m) => m.providerId === selectedGateway.id && m.accountDetails === cleanDetails
        );
        if (!alreadySaved) {
          const nextMethods: SavedPayoutMethod[] = [
            ...savedMethods,
            {
              id: makeId('pm'),
              providerId: selectedGateway.id as PaymentMethod,
              label: (methodLabel.trim() || `${selectedGateway.name} (${destinationCurrency})`).slice(0, 60),
              destinationCurrency,
              accountDetails: cleanDetails,
              verified: false,
              createdAt: now,
            },
          ];
          await updateDoc(doc(db, 'studentProfiles', firebaseUser.uid), {
            savedPayoutMethods: nextMethods,
            preferredPaymentMethod: selectedGateway.id,
            preferredPaymentAccount: cleanDetails,
            updatedAt: now,
          });
          await refreshAuthProfile();
        }
      }

      await createNotification({
        userId: firebaseUser.uid,
        title: 'Withdrawal Requested',
        message: `Your request for ${formatMoney(numericAmount, 'USD')} via ${selectedGateway.name} (${destinationCurrency}) is pending finance review.`,
        category: 'withdrawal',
      });

      setAmount('');
      setSaveMethod(false);
      setMethodLabel('');
      pushToast('Withdrawal request submitted for finance review.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to submit withdrawal request.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (w: Withdrawal) => {
    try {
      await updateDoc(doc(db, 'withdrawals', w.id), {
        status: 'cancelled',
        updatedAt: new Date().toISOString(),
      });
      pushToast('Withdrawal request cancelled.', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to cancel request.', 'error');
    }
  };

  if (loading) return <LoadingRows rows={5} />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Withdrawals"
        subtitle={`Available: ${formatMoney(available, walletCurrency)}${pendingReserved > 0 ? ` · Reserved in pending requests: ${formatMoney(pendingReserved, accountingCurrency)} · Requestable now: ${formatMoney(withdrawableNow, accountingCurrency)}` : ''} · Min: ${formatMoney(minAllowed, accountingCurrency)} · ${settings.withdrawalProcessingTime}`}
      />

      {walletCurrency !== 'USD' && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 px-5 py-3.5 text-xs text-amber-100 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Your legacy wallet ledger currency is <strong>{walletCurrency}</strong>. New multi-gateway withdrawals use <strong>USD ($)</strong>; KES Paystack payouts are available below.
          </span>
        </div>
      )}

      {/* Paystack KES Withdrawal (25% Transaction Charge) */}
      <div className="bg-[#0D1726] border border-[#00D98B]/20 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#F8FAFC]">Paystack Withdrawal (KES)</h2>
            <p className="text-xs text-[#94A3B8]">
              A {psConfig.withdrawalChargePercent}% withdrawal transaction charge is deducted from the requested amount. Super Admin approval is required before disbursement.
            </p>
          </div>
          <span className="text-xs font-mono text-[#00D98B] bg-[#00D98B]/10 border border-[#00D98B]/25 rounded-lg px-3 py-1 self-start sm:self-auto">
            {psConfig.withdrawalChargePercent}% Charge
          </span>
        </div>

        <form onSubmit={handlePsWithdrawal} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelClass}>Withdrawal Amount (KES)</label>
              <input
                type="number"
                min={psConfig.minWithdrawalKes}
                max={psConfig.maxWithdrawalKes}
                step="1"
                value={psAmount}
                onChange={(e) => setPsAmount(e.target.value)}
                placeholder="e.g. 1000"
                className={`${inputClass} font-mono tabular-nums`}
                required
              />
            </div>
            <div>
              <label className={labelClass}>Payout Channel</label>
              <select
                value={psChannel}
                onChange={(e) => setPsChannel(e.target.value as 'mpesa' | 'bank')}
                className={inputClass}
              >
                <option value="mpesa">M-Pesa (Kenya)</option>
                <option value="bank">Bank Account (Kenya)</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>
                {psChannel === 'mpesa' ? 'M-Pesa Phone Number' : 'Bank Account Number'}
              </label>
              <input
                value={psAccountNumber}
                onChange={(e) => setPsAccountNumber(e.target.value)}
                placeholder={psChannel === 'mpesa' ? '0712345678 or +254712345678' : 'Account Number'}
                className={`${inputClass} font-mono`}
                required
              />
            </div>
            <div>
              <label className={labelClass}>Account Holder Name</label>
              <input
                value={psAccountName}
                onChange={(e) => setPsAccountName(e.target.value)}
                placeholder="Registered full name"
                className={inputClass}
                required
              />
            </div>
            {psChannel === 'bank' && (
              <div className="sm:col-span-2">
                <label className={labelClass}>Paystack Kenya Bank Code</label>
                <input
                  value={psBankCode}
                  onChange={(e) => setPsBankCode(e.target.value)}
                  placeholder="Enter bank code (e.g. 011 for Equity Bank)"
                  className={`${inputClass} font-mono`}
                  required
                />
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-xl bg-[#080F1B] border border-white/[0.08] p-4 flex flex-col justify-between gap-4">
            <div className="space-y-2 text-xs">
              <p className="font-semibold text-[#F8FAFC]">Payout Charge Breakdown</p>
              <div className="flex justify-between text-[#94A3B8]">
                <span>Requested Amount</span>
                <span className="font-mono tabular-nums text-[#F8FAFC]">
                  KSh {psPreview.requestedAmountKes.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-[#94A3B8]">
                <span>Withdrawal Charge ({psPreview.chargePercent}%)</span>
                <span className="font-mono tabular-nums text-amber-300">
                  -KSh {psPreview.chargeAmountKes.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-white/[0.07] text-sm font-bold">
                <span className="text-[#CBD5E1]">Final Payable Amount</span>
                <span className="font-mono tabular-nums text-[#00D98B]">
                  KSh {psPreview.payableAmountKes.toFixed(2)}
                </span>
              </div>
            </div>
            <button type="submit" disabled={psBusy} className={`${primaryBtnClass} w-full`}>
              {psBusy ? 'Submitting...' : 'Request KES Withdrawal'}
            </button>
          </div>
        </form>

        {psRequests.length > 0 && (
          <div className="pt-4 border-t border-white/[0.07] overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[#64748B] border-b border-white/[0.06]">
                  <th className="py-2 pr-3 font-medium">Reference</th>
                  <th className="py-2 pr-3 font-medium">Channel</th>
                  <th className="py-2 pr-3 font-medium">Requested</th>
                  <th className="py-2 pr-3 font-medium">Charge</th>
                  <th className="py-2 pr-3 font-medium">Payable</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {psRequests.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3 font-mono text-[#F8FAFC]">{r.reference}</td>
                    <td className="py-2.5 pr-3 text-[#CBD5E1] font-mono">
                      {r.payoutChannel.toUpperCase()} · {r.destinationAccount}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">KSh {r.requestedAmountKes.toFixed(2)}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-amber-300">-KSh {r.chargeAmountKes.toFixed(2)}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-[#00D98B]">KSh {r.payableAmountKes.toFixed(2)}</td>
                    <td className="py-2.5"><StatusText status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-5">
          {savedMethods.length > 0 && (
            <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-5 space-y-3">
              <p className="text-xs font-semibold text-[#F8FAFC]">Saved Payout Methods</p>
              <div className="space-y-2">
                {savedMethods.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#080F1B] border border-white/[0.07] px-3.5 py-2.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => applySavedMethod(m)}
                      className="text-left min-w-0 flex-1 cursor-pointer hover:text-[#00D98B]"
                    >
                      <p className="font-medium text-[#F8FAFC] truncate">{m.label}</p>
                      <p className="text-[#94A3B8] truncate">
                        {PAYMENT_METHOD_LABELS[m.providerId] || m.providerId} · {m.destinationCurrency} · {m.accountDetails}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeSavedMethod(m.id)}
                      className="text-[#64748B] hover:text-rose-400 p-1 cursor-pointer"
                      aria-label="Remove saved method"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6">
            <h2 className="text-base font-bold text-[#F8FAFC] mb-1">Request Withdrawal (USD)</h2>
            <p className="text-xs text-[#94A3B8] mb-5">
              All accounting is maintained in USD ($). Requests are marked Paid only after finance confirms an actual payout reference.
            </p>

            {withdrawalGateways.length === 0 ? (
              <EmptyState
                title="No withdrawal providers enabled"
                description="Administration has not enabled any payout providers yet. Please check back later."
              />
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className={labelClass}>Withdrawal Amount (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={minAllowed}
                    max={maxAllowed}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder={`Min ${minAllowed.toFixed(2)} USD`}
                    className={`${inputClass} font-mono tabular-nums`}
                    required
                  />
                  <p className="text-[11px] text-[#64748B] mt-1">
                    Provider range: {formatMoney(minAllowed, 'USD')} – {formatMoney(maxAllowed, 'USD')}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Payment Provider</label>
                    <select
                      value={selectedGateway?.id || paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className={inputClass}
                    >
                      {withdrawalGateways.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Destination Currency</label>
                    <select
                      value={destinationCurrency}
                      onChange={(e) => setDestinationCurrency(e.target.value)}
                      className={inputClass}
                    >
                      {(selectedGateway?.supportedCurrencies || ['USD']).map((cur) => (
                        <option key={cur} value={cur}>
                          {cur}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedGateway && selectedGateway.integrationStatus !== 'live_active' && (
                  <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 leading-relaxed">
                    {selectedGateway.name} is currently processed via finance-verified disbursement ({selectedGateway.environment} mode). No automatic debit occurs until confirmed.
                  </p>
                )}

                <div>
                  <label className={labelClass}>
                    {getAccountLabel(selectedGateway?.id as PaymentMethod || paymentMethod)}
                  </label>
                  <input
                    value={accountDetails}
                    onChange={(e) => setAccountDetails(e.target.value)}
                    placeholder={getAccountPlaceholder(selectedGateway?.id as PaymentMethod || paymentMethod)}
                    className={inputClass}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveMethod}
                      onChange={(e) => setSaveMethod(e.target.checked)}
                      className="accent-[#00D98B]"
                    />
                    <BookmarkPlus className="w-3.5 h-3.5 text-[#38BDF8]" />
                    Save this payout method for future withdrawals
                  </label>
                  {saveMethod && (
                    <input
                      value={methodLabel}
                      onChange={(e) => setMethodLabel(e.target.value)}
                      placeholder="Label (e.g. Personal M-Pesa)"
                      className={`${inputClass} py-2 text-xs`}
                    />
                  )}
                </div>

                <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-4 space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#94A3B8]">
                    <span>Requested amount (USD)</span>
                    <span className="font-mono tabular-nums text-[#F8FAFC]">{formatMoney(preview.usdAmount, 'USD')}</span>
                  </div>
                  <div className="flex justify-between text-[#94A3B8]">
                    <span>Provider fee (USD)</span>
                    <span className="font-mono tabular-nums text-[#F8FAFC]">-{formatMoney(preview.providerFeeUsd, 'USD')}</span>
                  </div>
                  {preview.hasConversion && (
                    <>
                      <div className="flex justify-between text-[#94A3B8]">
                        <span>Conversion charge (USD)</span>
                        <span className="font-mono tabular-nums text-[#F8FAFC]">-{formatMoney(preview.conversionFeeUsd, 'USD')}</span>
                      </div>
                      <div className="flex justify-between text-[#94A3B8]">
                        <span>Exchange rate (USD → {destinationCurrency})</span>
                        <span className={`font-mono tabular-nums ${missingFxRate ? 'text-rose-400' : 'text-[#38BDF8]'}`}>
                          {missingFxRate ? 'Not configured' : `1 USD = ${preview.exchangeRate} ${destinationCurrency}`}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between pt-1.5 border-t border-white/[0.07] text-[#CBD5E1]">
                    <span>Net USD accounting value</span>
                    <span className="font-mono tabular-nums font-semibold text-[#F8FAFC]">
                      {formatMoney(preview.netUsdAmount, 'USD')}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold text-sm pt-1">
                    <span className="text-[#CBD5E1]">Estimated received ({destinationCurrency})</span>
                    <span className="font-mono tabular-nums text-[#00D98B]">
                      {missingFxRate
                        ? 'Rate required'
                        : formatMoney(preview.estimatedDestinationAmount, destinationCurrency)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] pt-1">Rate source: {preview.rateSource}</p>
                </div>

                {missingFxRate && (
                  <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
                    No active exchange rate is published for USD → {destinationCurrency}. Choose USD or wait until finance publishes a verified rate.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy || missingFxRate || !currencySettings.withdrawalsEnabled}
                  className={`${primaryBtnClass} w-full`}
                >
                  {busy ? 'Submitting...' : 'Submit Withdrawal Request'}
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08]">
            <h2 className="text-base font-bold text-[#F8FAFC]">Withdrawal History</h2>
          </div>
          {withdrawals.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No withdrawal requests yet"
                description="Submitted payout requests will appear here with FX breakdowns, status updates, and confirmed payment references."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-5 py-3 font-medium">Provider / Details</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium">Date</th>
                    <th className="px-5 py-3 font-medium text-right">Amount</th>
                    <th className="px-5 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {withdrawals.map((w) => {
                    const hasFx =
                      w.destinationCurrency &&
                      w.destinationCurrency !== (w.currency || 'USD');
                    return (
                      <tr key={w.id}>
                        <td className="px-5 py-3.5 text-xs">
                          <p className="font-medium text-[#F8FAFC]">
                            {PAYMENT_METHOD_LABELS[w.paymentMethod] || w.paymentMethod}
                          </p>
                          <p className="text-[#94A3B8]">{w.accountDetails}</p>
                          {hasFx && (
                            <p className="text-[#38BDF8] font-mono mt-0.5">
                              {w.confirmedDestinationAmount
                                ? `Paid: ${formatMoney(w.confirmedDestinationAmount, w.destinationCurrency)}`
                                : `Est: ${formatMoney(w.estimatedDestinationAmount || 0, w.destinationCurrency)}`}
                              {w.exchangeRate ? ` (@ ${w.exchangeRate})` : ''}
                            </p>
                          )}
                          {w.paymentReference && (
                            <p className="text-[#00D98B] font-mono mt-0.5">Ref: {w.paymentReference}</p>
                          )}
                          {w.rejectionReason && (
                            <p className="text-rose-400 mt-0.5">Rejected: {w.rejectionReason}</p>
                          )}
                          {w.failedReason && (
                            <p className="text-rose-400 mt-0.5">Failed: {w.failedReason}</p>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <StatusText status={w.status} />
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
                          {formatDateTime(w.createdAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-[#F8FAFC] tabular-nums whitespace-nowrap">
                          <div>{formatMoney(w.amount, w.currency)}</div>
                          {w.fee > 0 && (
                            <div className="text-[11px] font-normal text-[#64748B]">
                              Net {formatMoney(w.netAmount, w.currency)}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {w.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => void handleCancel(w)}
                              className="text-xs text-rose-400 hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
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
    </div>
  );
}
