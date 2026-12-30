import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { Award, FileText, Printer, Receipt } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { formatDateTime, formatMoney, formatStatusLabel } from '../../lib/constants';
import { EmptyState, LoadingRows, PageHeader, StatusText, secondaryBtnClass } from '../../components/UIPrimitives';

export function ClientDocumentsPage() {
  const { firebaseUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<Array<Record<string, any>>>([]);
  const [withdrawals, setWithdrawals] = useState<Array<Record<string, any>>>([]);
  const [activations, setActivations] = useState<Array<Record<string, any>>>([]);
  const [completions, setCompletions] = useState<Array<Record<string, any>>>([]);

  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    let active = true;
    (async () => {
      try {
        const [txSnap, wdSnap, actSnap, vaSnap] = await Promise.all([
          getDocs(query(collection(db, 'walletTransactions'), where('userId', '==', uid), limit(80))).catch(() => null),
          getDocs(query(collection(db, 'withdrawals'), where('userId', '==', uid), limit(50))).catch(() => null),
          getDocs(query(collection(db, 'activationPayments'), where('userId', '==', uid), limit(30))).catch(() => null),
          getDocs(query(collection(db, 'videoAssessmentSubmissions'), where('clientId', '==', uid), limit(50))).catch(() => null),
        ]);
        if (!active) return;
        const sortDesc = (a: Record<string, any>, b: Record<string, any>) =>
          String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
        setTransactions((txSnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []).sort(sortDesc));
        setWithdrawals((wdSnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []).sort(sortDesc));
        setActivations((actSnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []).sort(sortDesc));
        setCompletions(
          (vaSnap?.docs.map((d) => ({ id: d.id, ...d.data() })) || []).filter((s: any) =>
            ['approved', 'awaiting_signature', 'completed', 'paid'].includes(String(s.status || ''))
          )
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  const hasAny =
    transactions.length > 0 || withdrawals.length > 0 || activations.length > 0 || completions.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents & Receipts"
        subtitle="Printable receipts, wallet statements, and assessment completion records generated strictly from your verified account records."
        action={
          hasAny ? (
            <button type="button" onClick={() => window.print()} className={`${secondaryBtnClass} no-print`}>
              <Printer className="w-4 h-4" /> Print Statement
            </button>
          ) : undefined
        }
      />

      {loading ? (
        <LoadingRows rows={5} />
      ) : !hasAny ? (
        <EmptyState
          icon={<FileText className="w-8 h-8" />}
          title="No documents available yet"
          description="Receipts, payout confirmations, and assessment completion certificates appear automatically once transactions or assessments are completed."
        />
      ) : (
        <div className="space-y-6">
          {activations.length > 0 && (
            <section className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-3">
              <h2 className="font-semibold text-[#F8FAFC] flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#00D98B]" /> Activation & Membership Receipts
              </h2>
              <div className="space-y-2">
                {activations.map((a) => (
                  <div key={a.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#F8FAFC]">Reference: {a.reference || a.id}</p>
                      <p className="text-[#94A3B8]">{formatDateTime(a.createdAt)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[#00D98B]">{formatMoney(Number(a.amount || 0), a.currency || 'KES')}</p>
                      <StatusText status={a.status} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {transactions.length > 0 && (
            <section className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-3">
              <h2 className="font-semibold text-[#F8FAFC]">Wallet Ledger Statement ({transactions.length})</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[#94A3B8] border-b border-white/[0.08]">
                    <tr>
                      <th className="py-2 pr-4">Date</th>
                      <th className="py-2 pr-4">Type</th>
                      <th className="py-2 pr-4">Amount</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2">Reference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 pr-4 text-[#94A3B8]">{formatDateTime(t.createdAt)}</td>
                        <td className="py-2.5 pr-4 text-[#F8FAFC]">{formatStatusLabel(t.type)}</td>
                        <td className="py-2.5 pr-4 font-mono text-[#00D98B]">{formatMoney(Number(t.amount || 0), t.currency || 'USD')}</td>
                        <td className="py-2.5 pr-4"><StatusText status={t.status} /></td>
                        <td className="py-2.5 font-mono text-[#94A3B8]">{t.reference || t.id}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {withdrawals.length > 0 && (
            <section className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-3">
              <h2 className="font-semibold text-[#F8FAFC]">Withdrawal Confirmations ({withdrawals.length})</h2>
              <div className="space-y-2">
                {withdrawals.map((w) => (
                  <div key={w.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#F8FAFC]">{w.paymentMethod || 'Withdrawal'} — Ref: {w.paymentReference || w.id}</p>
                      <p className="text-[#94A3B8]">{formatDateTime(w.createdAt)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[#F8FAFC]">{formatMoney(Number(w.amount || 0), w.currency || 'USD')}</p>
                      <StatusText status={w.status} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {completions.length > 0 && (
            <section className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-3">
              <h2 className="font-semibold text-[#F8FAFC] flex items-center gap-2">
                <Award className="w-4 h-4 text-[#FBBF24]" /> Video Assessment Completion Records
              </h2>
              <div className="space-y-2">
                {completions.map((c) => (
                  <div key={c.id} className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#F8FAFC]">{c.taskTitle || c.taskId}</p>
                      <p className="text-[#94A3B8]">Score: {c.reviewScore ?? c.initialScore ?? '—'} · Signed: {c.signatureId ? 'Yes' : 'No'}</p>
                    </div>
                    <StatusText status={c.status} />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
