import React, { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime, formatMoney } from '../../lib/constants';
import { StudentProfile, Wallet } from '../../lib/types';
import { adjustWalletAtomic } from '../../lib/firestoreService';
import {
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  inputClass,
  labelClass,
  primaryBtnClass,
} from '../../components/UIPrimitives';

export function AdminWallets() {
  const { effectiveRole } = useAuth();
  const { settings, pushToast } = usePlatform();

  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [studentsMap, setStudentsMap] = useState<Record<string, StudentProfile>>({});
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState<Wallet | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [wSnap, sSnap] = await Promise.all([
        getDocs(collection(db, 'wallets')),
        getDocs(collection(db, 'studentProfiles')),
      ]);
      const map: Record<string, StudentProfile> = {};
      sSnap.docs.forEach((d) => {
        const sp = d.data() as StudentProfile;
        map[sp.uid] = sp;
      });
      setStudentsMap(map);
      setWallets(wSnap.docs.map((d) => d.data() as Wallet));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      const num = Number(amount);
      const txId = await adjustWalletAtomic({
        studentId: selected.studentId,
        amount: num,
        currency: selected.currency || settings.currency,
        reason,
        actorRole: effectiveRole,
      });
      pushToast(`Adjustment logged (${txId}).`, 'success');
      setSelected(null);
      setAmount('');
      setReason('');
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Adjustment failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Student Wallets"
        subtitle="Inspect student wallet balances and apply traceable, reason-logged administrative adjustments."
      />

      {loading ? (
        <LoadingRows rows={5} />
      ) : wallets.length === 0 ? (
        <EmptyState title="No wallets created yet" description="Wallets are created automatically when students register." />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.08]">
                  <th className="px-5 py-3.5 font-medium">Student</th>
                  <th className="px-5 py-3.5 font-medium text-right">Available</th>
                  <th className="px-5 py-3.5 font-medium text-right">Total Earned</th>
                  <th className="px-5 py-3.5 font-medium text-right">Withdrawn</th>
                  <th className="px-5 py-3.5 font-medium">Updated</th>
                  <th className="px-5 py-3.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {wallets.map((w) => {
                  const sp = studentsMap[w.studentId];
                  return (
                    <tr key={w.studentId}>
                      <td className="px-5 py-3.5 text-xs">
                        <p className="font-medium text-[#F8FAFC]">{sp?.fullName || w.studentId}</p>
                        <p className="text-[#94A3B8]">{sp?.email || '—'}</p>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-[#00D98B] tabular-nums">
                        {formatMoney(w.availableBalance, w.currency)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-[#F8FAFC] tabular-nums">
                        {formatMoney(w.totalEarned, w.currency)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-[#8B5CF6] tabular-nums">
                        {formatMoney(w.totalWithdrawn, w.currency)}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums">{formatDateTime(w.updatedAt)}</td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelected(w)}
                          className="text-xs font-medium text-[#38BDF8] hover:underline cursor-pointer"
                        >
                          Adjust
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
        title="Administrative Wallet Adjustment"
        subtitle="Use a positive number to credit or a negative number to debit. Cannot create negative balances."
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          <div>
            <label className={labelClass}>Amount ({selected?.currency || settings.currency})</label>
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 100 or -50" className={inputClass} required />
          </div>
          <div>
            <label className={labelClass}>Reason (permanently logged in ledger & audit log)</label>
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} required />
          </div>
          <button type="submit" disabled={busy} className={primaryBtnClass}>
            {busy ? 'Applying...' : 'Apply Adjustment'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
