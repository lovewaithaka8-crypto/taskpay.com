import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import {
  PaystackApiError,
  fetchMyDva,
  fetchPaymentChannels,
  initializeUnifiedDeposit,
  requeryDva,
  requestMyDva,
  verifyUnifiedDeposit,
} from '../../lib/paystackClient';
import {
  DedicatedVirtualAccountRecord,
  PaystackChannelsResponse,
  PaystackCountryChannel,
} from '../../lib/types';
import { StatusText, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from '../UIPrimitives';

interface PendingStkState {
  reference: string;
  phone: string;
  amount: number;
  currency: string;
  instructions: string;
  expiresAt?: string;
  status: string;
}

export function UnifiedDepositPanel({ onVerified }: { onVerified?: () => void }) {
  const { userRecord } = useAuth();
  const { pushToast } = usePlatform();

  const [country, setCountry] = useState<'KE' | 'NG' | 'GH' | 'ZA'>('KE');
  const [channelsData, setChannelsData] = useState<PaystackChannelsResponse | null>(null);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [selectedChannel, setSelectedChannel] = useState<PaystackCountryChannel['id']>('mpesa_stk');

  const [amount, setAmount] = useState('500');
  const [phone, setPhone] = useState(userRecord?.phone || '');
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingStk, setPendingStk] = useState<PendingStkState | null>(null);

  // DVA state (Nigeria / NGN approved only)
  const [dva, setDva] = useState<DedicatedVirtualAccountRecord | null>(null);
  const [dvaEnabled, setDvaEnabled] = useState(false);
  const [dvaLoading, setDvaLoading] = useState(false);
  const [dvaFirstName, setDvaFirstName] = useState(userRecord?.fullName?.split(' ')[0] || '');
  const [dvaLastName, setDvaLastName] = useState(userRecord?.fullName?.split(' ').slice(1).join(' ') || '');
  const [dvaPhone, setDvaPhone] = useState('');
  const [dvaConsent, setDvaConsent] = useState(false);
  const [dvaBusy, setDvaBusy] = useState(false);

  const loadChannels = useCallback(async (code: 'KE' | 'NG' | 'GH' | 'ZA') => {
    setLoadingChannels(true);
    setErrorMsg('');
    try {
      const data = await fetchPaymentChannels(code);
      setChannelsData(data);
      const firstAvailable = data.channels.find((c) => c.available);
      setSelectedChannel(firstAvailable ? firstAvailable.id : data.channels[0]?.id || 'card');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load payment channels.');
    } finally {
      setLoadingChannels(false);
    }
  }, []);

  const loadDva = useCallback(async () => {
    setDvaLoading(true);
    try {
      const res = await fetchMyDva();
      setDvaEnabled(res.dvaEnabled);
      setDva(res.account);
    } catch {
      // Quietly keep unavailable state
    } finally {
      setDvaLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadChannels(country);
  }, [country, loadChannels]);

  useEffect(() => {
    if (country === 'NG') {
      void loadDva();
    }
  }, [country, loadDva]);

  // Verify redirect callback reference if present in URL query
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const depRef = params.get('depositRef') || params.get('reference');
    if (!depRef || !depRef.startsWith('TP-DEP-')) return;
    let active = true;
    setVerifying(true);
    verifyUnifiedDeposit(depRef)
      .then((res) => {
        if (!active) return;
        if (res.verified) {
          pushToast(`Deposit ${res.reference} verified (${res.currency} ${res.amount}).`, 'success');
          onVerified?.();
        } else {
          pushToast(res.message || `Deposit status: ${res.status}`, 'info');
        }
      })
      .catch((err) => {
        if (!active) return;
        pushToast(err instanceof Error ? err.message : 'Unable to verify deposit.', 'error');
      })
      .finally(() => {
        if (active) setVerifying(false);
      });
    return () => {
      active = false;
    };
  }, [onVerified, pushToast]);

  const activeChannel = channelsData?.channels.find((c) => c.id === selectedChannel);

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!activeChannel?.available) {
      setErrorMsg(activeChannel?.reason || 'Selected payment channel is not currently enabled.');
      return;
    }
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorMsg('Enter a valid deposit amount.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await initializeUnifiedDeposit({
        country,
        channel: selectedChannel,
        amount: numericAmount,
        phone: selectedChannel === 'mpesa_stk' ? phone : undefined,
      });

      if (res.flow === 'mpesa_stk') {
        setPendingStk({
          reference: res.reference,
          phone: res.phone || phone,
          amount: res.amount,
          currency: res.currency,
          instructions: res.instructions || 'Enter your M-PESA PIN on your phone to authorize.',
          expiresAt: res.expiresAt,
          status: res.status || 'pending',
        });
        pushToast('M-PESA STK Push initiated. Check your phone.', 'info');
      } else if (res.authorizationUrl && res.authorizationUrl.startsWith('https://')) {
        pushToast('Redirecting to secure Paystack Checkout...', 'info');
        window.location.assign(res.authorizationUrl);
      } else {
        setErrorMsg('Checkout URL was not returned by Paystack.');
      }
    } catch (err) {
      if (err instanceof PaystackApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to initiate deposit.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyStk = async () => {
    if (!pendingStk) return;
    setVerifying(true);
    setErrorMsg('');
    try {
      const res = await verifyUnifiedDeposit(pendingStk.reference);
      if (res.verified) {
        setPendingStk((prev) => (prev ? { ...prev, status: 'success' } : null));
        pushToast(`Confirmed ${res.currency} ${res.amount} deposit!`, 'success');
        onVerified?.();
      } else {
        setPendingStk((prev) => (prev ? { ...prev, status: res.status } : null));
        pushToast(res.message || `Payment status: ${res.status}`, 'info');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify payment status.');
    } finally {
      setVerifying(false);
    }
  };

  const handleRequestDva = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dvaConsent) {
      setErrorMsg('Please confirm consent before submitting your details to Paystack.');
      return;
    }
    setDvaBusy(true);
    setErrorMsg('');
    try {
      const res = await requestMyDva({
        country: 'NG',
        firstName: dvaFirstName.trim(),
        lastName: dvaLastName.trim(),
        phone: dvaPhone.trim(),
        consentAccepted: true,
      });
      pushToast(res.message || 'Virtual account request submitted.', 'success');
      await loadDva();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to request virtual account.');
    } finally {
      setDvaBusy(false);
    }
  };

  const handleRequeryDva = async () => {
    setDvaBusy(true);
    setErrorMsg('');
    try {
      const res = await requeryDva();
      pushToast(res.message, 'success');
      await loadDva();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to requery account.');
    } finally {
      setDvaBusy(false);
    }
  };

  const copyText = (text: string, label: string) => {
    void navigator.clipboard?.writeText(text);
    pushToast(`${label} copied.`, 'success');
  };

  return (
    <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00D98B]" />
            <h2 className="text-base font-bold text-[#F8FAFC]">Fund Wallet via Paystack</h2>
            {channelsData?.keyMode && (
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-white/[0.06] text-[#94A3B8]">
                {channelsData.keyMode === 'unconfigured' ? 'Setup Pending' : `${channelsData.keyMode} mode`}
              </span>
            )}
          </div>
          <p className="text-xs text-[#94A3B8] mt-1">
            Only payment channels confirmed supported for your country and merchant account are active.
          </p>
        </div>

        <div className="w-full sm:w-48">
          <label className="sr-only">Country</label>
          <select
            value={country}
            onChange={(e) => {
              setCountry(e.target.value as 'KE' | 'NG' | 'GH' | 'ZA');
              setPendingStk(null);
            }}
            className={`${inputClass} py-2 text-xs`}
          >
            <option value="KE">Kenya (KES)</option>
            <option value="NG">Nigeria (NGN)</option>
            <option value="GH">Ghana (GHS)</option>
            <option value="ZA">South Africa (ZAR)</option>
          </select>
        </div>
      </div>

      {channelsData?.keyMode === 'unconfigured' && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            Paystack server credentials are not configured in this environment yet. Deposit channels stay locked so no payment is ever simulated.
          </p>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{errorMsg}</p>
        </div>
      )}

      {loadingChannels ? (
        <div className="flex items-center gap-2 text-xs text-[#94A3B8] py-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading merchant payment channels...
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(channelsData?.channels || []).map((ch) => {
            const isSelected = selectedChannel === ch.id;
            const Icon =
              ch.id === 'mpesa_stk' || ch.id === 'airtel_money'
                ? Smartphone
                : ch.id === 'dedicated_virtual_account' || ch.id === 'bank_transfer'
                ? Building2
                : CreditCard;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  setSelectedChannel(ch.id);
                  setErrorMsg('');
                }}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  isSelected
                    ? ch.available
                      ? 'bg-[#00D98B]/10 border-[#00D98B]/50'
                      : 'bg-white/[0.04] border-white/20'
                    : 'bg-[#050A12]/60 border-white/[0.07] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <Icon className={`w-4 h-4 ${ch.available ? 'text-[#00D98B]' : 'text-[#64748B]'}`} />
                  <span
                    className={`text-[10px] font-medium ${
                      ch.available ? 'text-[#00D98B]' : 'text-[#64748B]'
                    }`}
                  >
                    {ch.available ? 'Enabled' : 'Unavailable'}
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#F8FAFC]">{ch.label}</p>
                <p className="text-[11px] text-[#94A3B8] mt-1 leading-relaxed">
                  {ch.available ? ch.description : ch.reason || ch.description}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Pending M-PESA STK Push Tracker */}
      {pendingStk && (
        <div className="p-5 rounded-xl bg-[#050A12] border border-[#38BDF8]/30 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#F8FAFC]">M-PESA STK Push Prompt</h3>
            <StatusText status={pendingStk.status} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <p className="text-[#64748B]">Amount</p>
              <p className="font-mono font-semibold text-[#F8FAFC] mt-0.5">
                {pendingStk.currency} {pendingStk.amount.toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Phone</p>
              <p className="font-mono text-[#F8FAFC] mt-0.5">{pendingStk.phone}</p>
            </div>
            <div>
              <p className="text-[#64748B]">Reference</p>
              <p className="font-mono text-[#38BDF8] mt-0.5">{pendingStk.reference}</p>
            </div>
          </div>
          <p className="text-xs text-[#CBD5E1]">{pendingStk.instructions}</p>
          {pendingStk.expiresAt && pendingStk.status === 'pending' && (
            <p className="text-[11px] text-[#64748B]">
              Authorization window expires around {new Date(pendingStk.expiresAt).toLocaleTimeString()}.
            </p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {pendingStk.status === 'success' ? (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00D98B]">
                <CheckCircle2 className="w-4 h-4" /> Confirmed & Credited
              </div>
            ) : (
              <button
                type="button"
                disabled={verifying}
                onClick={() => void handleVerifyStk()}
                className={primaryBtnClass}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} />
                {verifying ? 'Checking Paystack...' : 'Verify Payment Status'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Dedicated Virtual Account workflow (strictly NG / NGN) */}
      {selectedChannel === 'dedicated_virtual_account' && country === 'NG' ? (
        <div className="p-5 rounded-xl bg-[#050A12] border border-white/[0.08] space-y-4">
          <h3 className="text-sm font-bold text-[#F8FAFC]">Dedicated Virtual Account (Nigeria / NGN)</h3>
          {dvaLoading ? (
            <p className="text-xs text-[#94A3B8]">Loading virtual account status...</p>
          ) : dva?.status === 'assigned' && dva.accountNumber ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <p className="text-[#64748B]">Bank</p>
                  <p className="font-semibold text-[#F8FAFC] mt-0.5">{dva.bankName}</p>
                </div>
                <div>
                  <p className="text-[#64748B]">Account Number</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono font-bold text-[#00D98B]">{dva.accountNumber}</span>
                    <button
                      type="button"
                      onClick={() => copyText(dva.accountNumber!, 'Account number')}
                      className="text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div>
                  <p className="text-[#64748B]">Account Name</p>
                  <p className="text-[#F8FAFC] mt-0.5">{dva.accountName}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={dvaBusy}
                onClick={() => void handleRequeryDva()}
                className={secondaryBtnClass}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${dvaBusy ? 'animate-spin' : ''}`} />
                Requery Transfers (10-min cooldown)
              </button>
            </div>
          ) : !dvaEnabled ? (
            <p className="text-xs text-[#94A3B8]">
              Dedicated Virtual Accounts require Paystack merchant approval and <span className="font-mono">PAYSTACK_DVA_ENABLED="true"</span>.
            </p>
          ) : (
            <form onSubmit={handleRequestDva} className="space-y-4">
              {dva?.status && (
                <div className="flex items-center gap-2 text-xs text-[#CBD5E1]">
                  <span>Current status:</span>
                  <StatusText status={dva.status} />
                  {dva.failureReason && <span className="text-rose-300">({dva.failureReason})</span>}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={labelClass}>First Name</label>
                  <input value={dvaFirstName} onChange={(e) => setDvaFirstName(e.target.value)} required className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Last Name</label>
                  <input value={dvaLastName} onChange={(e) => setDvaLastName(e.target.value)} required className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Nigerian Phone (+234...)</label>
                  <input value={dvaPhone} onChange={(e) => setDvaPhone(e.target.value)} placeholder="+2348012345678" required className={inputClass} />
                </div>
              </div>
              <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={dvaConsent}
                  onChange={(e) => setDvaConsent(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I consent to TASKPAY sharing my name, email, and phone number with Paystack to assign a Dedicated Virtual Account.
                </span>
              </label>
              <button type="submit" disabled={dvaBusy} className={primaryBtnClass}>
                {dvaBusy ? 'Submitting Request...' : 'Request Virtual Account'}
              </button>
            </form>
          )}
        </div>
      ) : selectedChannel === 'dedicated_virtual_account' ? (
        <div className="p-4 rounded-xl bg-[#050A12] border border-white/[0.08] text-xs text-[#94A3B8]">
          Paystack Dedicated Virtual Accounts are only available for approved Nigerian (NGN) bank accounts. Please choose M-PESA STK Push or Card Checkout for {channelsData?.countryName || country}.
        </div>
      ) : (
        <form onSubmit={handleDepositSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className={labelClass}>
              Amount ({channelsData?.currency || 'KES'})
            </label>
            <input
              type="number"
              min={channelsData?.minDeposit || 10}
              max={channelsData?.maxDeposit || 250000}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              className={inputClass}
            />
          </div>
          {selectedChannel === 'mpesa_stk' && (
            <div>
              <label className={labelClass}>M-PESA Phone (+254...)</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+254712345678"
                required
                className={inputClass}
              />
            </div>
          )}
          <div>
            <button
              type="submit"
              disabled={submitting || !activeChannel?.available}
              className={`${primaryBtnClass} w-full`}
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Processing...
                </>
              ) : selectedChannel === 'mpesa_stk' ? (
                'Send M-PESA STK Push'
              ) : (
                `Continue to Paystack (${channelsData?.currency || 'KES'})`
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
