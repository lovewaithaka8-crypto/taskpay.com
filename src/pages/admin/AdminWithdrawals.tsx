import React, { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { PAYMENT_METHOD_LABELS, formatDateTime, formatMoney } from '../../lib/constants';
import { Withdrawal, WithdrawalStatus } from '../../lib/types';
import { updateWithdrawalStatusAtomic } from '../../lib/firestoreService';
import {
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  StatusText,
  inputClass,
  labelClass,
  primaryBtnClass,
} from '../../components/UIPrimitives';

const STATUS_TABS: Array<{ key: 'all' | WithdrawalStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'approved', label: 'Approved' },
  { key: 'processing', label: 'Processing' },
  { key: 'paid', label: 'Paid' },
  { key: 'failed', label: 'Failed' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'cancelled', label: 'Cancelled' },
];

export function AdminWithdrawals() {
  const { effectiveRole, isSuperAdmin, staffProfile, hasPermission } = useAuth();
  const { pushToast } = usePlatform();

  const [items, setItems] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | WithdrawalStatus>('all');
  const [selected, setSelected] = useState<Withdrawal | null>(null);
  const [newStatus, setNewStatus] = useState<WithdrawalStatus>('under_review');
  const [paymentReference, setPaymentReference] = useState('');
  const [confirmedDestAmount, setConfirmedDestAmount] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [failedReason, setFailedReason] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const canApprove = isSuperAdmin || hasPermission('approve_withdrawals') || hasPermission('manage_withdrawals');
  const canConfirmPaid = isSuperAdmin || hasPermission('confirm_payments') || hasPermission('manage_withdrawals');
  const approvalLimit = staffProfile?.paymentApprovalLimit || 0;
  const hasLimit = !isSuperAdmin && approvalLimit > 0;

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'withdrawals'),
      (snap) => {
        setItems(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Withdrawal, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
        setLoading(false);
      },
      (err) => {
        console.warn('Withdrawals snapshot error:', err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const openManage = (w: Withdrawal) => {
    setSelected(w);
    setNewStatus(w.status);
    setPaymentReference(w.paymentReference || '');
    setConfirmedDestAmount(
      w.confirmedDestinationAmount
        ? String(w.confirmedDestinationAmount)
        : w.estimatedDestinationAmount
        ? String(w.estimatedDestinationAmount)
        : ''
    );
    setRejectionReason(w.rejectionReason || '');
    setFailedReason(w.failedReason || '');
    setAdminNotes(w.adminNotes || '');
  };

  const exceedsLimit = (amount: number) => hasLimit && amount > approvalLimit;

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;

    if ((newStatus === 'approved' || newStatus === 'paid') && exceedsLimit(selected.amount)) {
      pushToast(
        `This request (${formatMoney(selected.amount, selected.currency)}) exceeds your assigned payment approval limit (${formatMoney(approvalLimit, 'USD')}). Escalate to Super Admin.`,
        'error'
      );
      return;
    }
    if (newStatus === 'approved' && !canApprove) {
      pushToast('You do not have permission to approve withdrawals.', 'error');
      return;
    }
    if (newStatus === 'paid' && !canConfirmPaid) {
      pushToast('You do not have permission to confirm paid disbursements.', 'error');
      return;
    }

    setBusy(true);
    try {
      const parsedDest = Number(confirmedDestAmount);
      await updateWithdrawalStatusAtomic({
        withdrawal: selected,
        newStatus,
        paymentReference,
        rejectionReason,
        failedReason,
        adminNotes,
        ...(newStatus === 'paid' && Number.isFinite(parsedDest) && parsedDest > 0
          ? { confirmedDestinationAmount: parsedDest }
          : {}),
        actorRole: effectiveRole,
      });
      pushToast(`Withdrawal updated to ${newStatus.replace('_', ' ')}.`, 'success');
      setSelected(null);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update withdrawal.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const filtered =
    statusFilter === 'all' ? items : items.filter((w) => w.status === statusFilter);

  const countFor = (key: 'all' | WithdrawalStatus) =>
    key === 'all' ? items.length : items.filter((w) => w.status === key).length;

  const selectedExceedsLimit = selected ? exceedsLimit(selected.amount) : false;
  const actionBlocked =
    selected !== null &&
    (newStatus === 'approved' || newStatus === 'paid') &&
    (selectedExceedsLimit ||
      (newStatus === 'approved' && !canApprove) ||
      (newStatus === 'paid' && !canConfirmPaid));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Withdrawal Administration"
        subtitle="Withdrawals are NEVER marked Paid by approving alone. A verified payout reference is mandatory to confirm Paid status and debit the USD wallet ledger."
      />

      {!isSuperAdmin && (
        <div
          className={`rounded-2xl border px-5 py-3.5 text-xs flex items-center gap-3 ${
            hasLimit
              ? 'bg-[#38BDF8]/10 border-[#38BDF8]/25 text-[#BAE6FD]'
              : 'bg-white/[0.03] border-white/[0.08] text-[#94A3B8]'
          }`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0 text-[#38BDF8]" />
          <span>
            {hasLimit ? (
              <>
                Your assigned payment approval limit is{' '}
                <strong className="text-[#F8FAFC] font-mono">{formatMoney(approvalLimit, 'USD')}</strong> per request. Requests above this amount must be escalated to the Super Admin.
              </>
            ) : (
              <>
                No single-transaction cap is assigned to your profile. Access is governed by your granted withdrawal permissions ({canApprove ? 'Approve' : 'No Approve'} · {canConfirmPaid ? 'Confirm Paid' : 'No Confirm Paid'}).
              </>
            )}
          </span>
        </div>
      )}

      {!loading && items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_TABS.map((tab) => {
            const count = countFor(tab.key);
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#00D98B] text-[#050A12]'
                    : 'bg-[#0D1726] border border-white/[0.08] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {tab.label}
                <span className={`ml-1.5 font-mono tabular-nums ${active ? 'text-[#050A12]/70' : 'text-[#64748B]'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <LoadingRows rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={items.length === 0 ? 'No withdrawal requests yet' : 'No matching withdrawals'}
          description={
            items.length === 0
              ? 'Student payout requests will appear here for finance review and payment confirmation.'
              : 'No withdrawal requests currently have this status.'
          }
        />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.08]">
                  <th className="px-5 py-3.5 font-medium">Student</th>
                  <th className="px-5 py-3.5 font-medium">Provider / FX Destination</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium">Requested</th>
                  <th className="px-5 py-3.5 font-medium text-right">Amount</th>
                  <th className="px-5 py-3.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((w) => {
                  const hasFx =
                    w.destinationCurrency && w.destinationCurrency !== (w.currency || 'USD');
                  const over = exceedsLimit(w.amount);
                  return (
                    <tr key={w.id}>
                      <td className="px-5 py-3.5 text-xs">
                        <p className="font-medium text-[#F8FAFC]">{w.studentName || 'Student'}</p>
                        <p className="text-[#94A3B8]">{w.studentEmail}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        <p className="text-[#F8FAFC]">{PAYMENT_METHOD_LABELS[w.paymentMethod] || w.paymentMethod}</p>
                        <p className="text-[#94A3B8]">{w.accountDetails}</p>
                        {hasFx && (
                          <p className="text-[#38BDF8] font-mono mt-0.5">
                            {w.confirmedDestinationAmount
                              ? `Confirmed: ${formatMoney(w.confirmedDestinationAmount, w.destinationCurrency)}`
                              : `Est: ${formatMoney(w.estimatedDestinationAmount || 0, w.destinationCurrency)}`}
                            {w.exchangeRate ? ` (@ ${w.exchangeRate})` : ''}
                          </p>
                        )}
                        {w.paymentReference && (
                          <p className="text-[#00D98B] font-mono mt-0.5">Ref: {w.paymentReference}</p>
                        )}
                        {w.failedReason && (
                          <p className="text-rose-400 mt-0.5">Failed: {w.failedReason}</p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="space-y-1">
                          <StatusText status={w.status} />
                          {over && !['paid', 'rejected', 'cancelled', 'failed'].includes(w.status) && (
                            <span className="block text-[10px] text-amber-300 font-medium">
                              Exceeds limit
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
                        {formatDateTime(w.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-[#F8FAFC] tabular-nums whitespace-nowrap">
                        <div>{formatMoney(w.amount, w.currency)}</div>
                        <div className="text-[11px] font-normal text-[#64748B]">
                          Net {formatMoney(w.netAmount, w.currency)}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openManage(w)}
                          className="text-xs font-medium text-[#38BDF8] hover:underline cursor-pointer"
                        >
                          Manage
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Process Withdrawal Request"
        subtitle={
          selected
            ? `${selected.studentName} · ${formatMoney(selected.amount, selected.currency)} via ${PAYMENT_METHOD_LABELS[selected.paymentMethod] || selected.paymentMethod}`
            : ''
        }
        maxWidth="max-w-xl"
      >
        {selected && (
          <form onSubmit={handleUpdate} className="space-y-4">
            <div className="rounded-xl bg-[#080F1B] border border-white/[0.08] p-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[#64748B]">Requested (Accounting)</p>
                <p className="font-mono font-semibold text-[#F8FAFC] mt-0.5">
                  {formatMoney(selected.amount, selected.currency)}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Fees (Provider + FX)</p>
                <p className="font-mono text-[#CBD5E1] mt-0.5">
                  {formatMoney(selected.fee || 0, selected.currency)}
                  {selected.conversionFee ? ` (FX ${formatMoney(selected.conversionFee, selected.currency)})` : ''}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Destination Currency</p>
                <p className="font-mono text-[#38BDF8] mt-0.5">
                  {selected.destinationCurrency || selected.currency}
                  {selected.exchangeRate && selected.exchangeRate !== 1 ? ` · Rate ${selected.exchangeRate}` : ''}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Estimated Destination Payout</p>
                <p className="font-mono font-semibold text-[#00D98B] mt-0.5">
                  {formatMoney(
                    selected.estimatedDestinationAmount ?? selected.netAmount,
                    selected.destinationCurrency || selected.currency
                  )}
                </p>
              </div>
              <div className="col-span-2 pt-2 border-t border-white/[0.07]">
                <p className="text-[#64748B]">Destination Account</p>
                <p className="text-[#F8FAFC] mt-0.5 break-all">{selected.accountDetails}</p>
              </div>
            </div>

            {selectedExceedsLimit && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <span>
                  This payout ({formatMoney(selected.amount, selected.currency)}) exceeds your assigned payment approval limit of{' '}
                  <strong className="font-mono">{formatMoney(approvalLimit, 'USD')}</strong>. You can add notes or mark it Under Review, but Approval and Paid confirmation must be completed by the Super Admin.
                </span>
              </div>
            )}

            {selected.status !== 'paid' && (
              <div className="rounded-xl bg-[#080F1B] border border-white/[0.08] p-3.5 space-y-2.5 text-xs">
                <p className="text-[#94A3B8] leading-relaxed">
                  Two-step payout discipline: first <strong className="text-[#F8FAFC]">Approve for Processing</strong>, then select <strong className="text-[#00D98B]">Confirm Paid</strong> only after external disbursement succeeds with a real provider reference.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!canApprove || selectedExceedsLimit}
                    onClick={() => setNewStatus('approved')}
                    className={`px-3 py-1.5 rounded-lg font-medium border transition-colors ${
                      !canApprove || selectedExceedsLimit
                        ? 'opacity-40 cursor-not-allowed border-white/[0.06] text-[#64748B]'
                        : newStatus === 'approved'
                        ? 'bg-[#38BDF8]/15 border-[#38BDF8]/40 text-[#38BDF8] cursor-pointer'
                        : 'bg-transparent border-white/[0.1] text-[#CBD5E1] hover:border-white/25 cursor-pointer'
                    }`}
                  >
                    Step 1: Approve for Processing
                  </button>
                  <button
                    type="button"
                    disabled={!canConfirmPaid || selectedExceedsLimit}
                    onClick={() => setNewStatus('paid')}
                    className={`px-3 py-1.5 rounded-lg font-medium border transition-colors ${
                      !canConfirmPaid || selectedExceedsLimit
                        ? 'opacity-40 cursor-not-allowed border-white/[0.06] text-[#64748B]'
                        : newStatus === 'paid'
                        ? 'bg-[#00D98B]/15 border-[#00D98B]/40 text-[#00D98B] cursor-pointer'
                        : 'bg-transparent border-white/[0.1] text-[#CBD5E1] hover:border-white/25 cursor-pointer'
                    }`}
                  >
                    Step 2: Confirm Paid (Debits Wallet)
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className={labelClass}>Status</label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as WithdrawalStatus)}
                className={inputClass}
              >
                <option value="pending">Pending</option>
                <option value="under_review">Under Review</option>
                <option value="approved" disabled={!canApprove || selectedExceedsLimit}>
                  Approved (awaiting payout){!canApprove || selectedExceedsLimit ? ' — Restricted' : ''}
                </option>
                <option value="processing">Processing</option>
                <option value="paid" disabled={!canConfirmPaid || selectedExceedsLimit}>
                  Paid (requires payment reference){!canConfirmPaid || selectedExceedsLimit ? ' — Restricted' : ''}
                </option>
                <option value="failed">Failed (keeps balance available)</option>
                <option value="rejected">Rejected</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div>
              <label className={labelClass}>
                Provider Payment Reference {newStatus === 'paid' ? '(required for Paid status)' : '(optional)'}
              </label>
              <input
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="e.g. M-Pesa / PayPal / Bank confirmation code"
                className={`${inputClass} font-mono`}
                required={newStatus === 'paid'}
              />
            </div>

            {newStatus === 'paid' && selected.destinationCurrency && selected.destinationCurrency !== selected.currency && (
              <div>
                <label className={labelClass}>
                  Confirmed Destination Amount ({selected.destinationCurrency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={confirmedDestAmount}
                  onChange={(e) => setConfirmedDestAmount(e.target.value)}
                  placeholder="Exact destination amount disbursed"
                  className={`${inputClass} font-mono`}
                />
              </div>
            )}

            {newStatus === 'failed' && (
              <div>
                <label className={labelClass}>Failure Reason</label>
                <textarea
                  rows={2}
                  value={failedReason}
                  onChange={(e) => setFailedReason(e.target.value)}
                  placeholder="Provider decline, invalid recipient account, timeout, etc."
                  className={inputClass}
                  required
                />
              </div>
            )}

            {newStatus === 'rejected' && (
              <div>
                <label className={labelClass}>Reason for Rejection</label>
                <textarea
                  rows={2}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
            )}

            <div>
              <label className={labelClass}>Internal Finance Notes</label>
              <textarea
                rows={2}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                className={inputClass}
              />
            </div>

            <button type="submit" disabled={busy || actionBlocked} className={primaryBtnClass}>
              {busy
                ? 'Saving...'
                : newStatus === 'paid'
                ? 'Confirm Paid & Debit Wallet'
                : newStatus === 'failed'
                ? 'Record Failed Payout'
                : 'Update Withdrawal'}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
