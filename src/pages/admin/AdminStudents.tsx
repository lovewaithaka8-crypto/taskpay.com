import React, { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, query, updateDoc, where } from 'firebase/firestore';
import { Search } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDate, formatDateTime, formatMoney, formatStatusLabel } from '../../lib/constants';
import {
  AccountStatus,
  AssignmentSubmission,
  StudentProfile,
  VideoCompletion,
  Wallet,
  WalletTransaction,
  Withdrawal,
} from '../../lib/types';
import { createNotification, logAuditEvent } from '../../lib/firestoreService';
import { triggerAutomatedEmail } from '../../lib/emailNotificationClient';
import {
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  StatusText,
  dangerBtnClass,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

export function AdminStudents() {
  const { effectiveRole, hasPermission, isSuperAdmin } = useAuth();
  const { pushToast, settings } = usePlatform();
  const canVerify = isSuperAdmin || hasPermission('verify_students') || hasPermission('manage_students');
  const canSuspend = isSuperAdmin || hasPermission('suspend_accounts');

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [selected, setSelected] = useState<StudentProfile | null>(null);
  const [selectedWallet, setSelectedWallet] = useState<Wallet | null>(null);
  const [selectedSubs, setSelectedSubs] = useState<AssignmentSubmission[]>([]);
  const [selectedVComps, setSelectedVComps] = useState<VideoCompletion[]>([]);
  const [selectedTxs, setSelectedTxs] = useState<WalletTransaction[]>([]);
  const [selectedWds, setSelectedWds] = useState<Withdrawal[]>([]);
  const [adminNotes, setAdminNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const loadStudents = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'studentProfiles'), limit(200)));
      setStudents(
        snap.docs
          .map((d) => d.data() as StudentProfile)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStudents();
  }, []);

  const openStudent = async (s: StudentProfile) => {
    setSelected(s);
    setAdminNotes(s.adminNotes || '');
    const [wRes, subRes, vcRes, txRes, wdRes] = await Promise.allSettled([
      getDoc(doc(db, 'wallets', s.uid)),
      getDocs(query(collection(db, 'assignmentSubmissions'), where('studentId', '==', s.uid), limit(25))),
      getDocs(query(collection(db, 'videoCompletions'), where('studentId', '==', s.uid), limit(25))),
      getDocs(query(collection(db, 'walletTransactions'), where('studentId', '==', s.uid), limit(20))),
      getDocs(query(collection(db, 'withdrawals'), where('studentId', '==', s.uid), limit(25))),
    ]);
    setSelectedWallet(
      wRes.status === 'fulfilled' && wRes.value.exists() ? (wRes.value.data() as Wallet) : null
    );
    setSelectedSubs(
      subRes.status === 'fulfilled'
        ? subRes.value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssignmentSubmission, 'id'>) }))
        : []
    );
    setSelectedVComps(
      vcRes.status === 'fulfilled'
        ? vcRes.value.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoCompletion, 'id'>) }))
        : []
    );
    setSelectedTxs(
      txRes.status === 'fulfilled'
        ? txRes.value.docs
            .map((d) => ({ id: d.id, ...(d.data() as WalletTransaction) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        : []
    );
    setSelectedWds(
      wdRes.status === 'fulfilled'
        ? wdRes.value.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Withdrawal, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        : []
    );
  };

  const setAccountStatus = async (student: StudentProfile, status: AccountStatus) => {
    setBusy(true);
    try {
      const now = new Date().toISOString();
      await Promise.all([
        updateDoc(doc(db, 'studentProfiles', student.uid), {
          accountStatus: status,
          adminNotes: adminNotes.slice(0, 1000),
          updatedAt: now,
        }),
        updateDoc(doc(db, 'users', student.uid), {
          accountStatus: status,
          updatedAt: now,
        }),
      ]);
      await createNotification({
        userId: student.uid,
        title: status === 'active' ? 'Account Approved' : status === 'suspended' ? 'Account Suspended' : 'Account Status Updated',
        message:
          status === 'active'
            ? 'Your student account is now active. You have full access to assignments and video campaigns.'
            : 'Your account status has been updated by an administrator.',
        category: 'account',
      });
      await logAuditEvent({
        action: `student_status_${status}`,
        targetType: 'studentProfiles',
        targetId: student.uid,
        details: `Set ${student.email} status to ${status}`,
        actorRole: effectiveRole,
      });
      const emailEvent =
        status === 'active'
          ? student.accountStatus === 'suspended'
            ? 'account.restored'
            : 'account.approved'
          : status === 'suspended'
          ? 'account.suspended'
          : status === 'rejected'
          ? 'account.rejected'
          : null;
      if (emailEvent) {
        void triggerAutomatedEmail({
          eventType: emailEvent,
          entityId: student.uid,
          discriminator: `${status}_${now.slice(0, 16)}`,
        });
      }
      pushToast(`Student account marked ${status.replace('_', ' ')}.`, 'success');
      setSelected({ ...student, accountStatus: status, adminNotes });
      await loadStudents();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update student status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveNotes = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'studentProfiles', selected.uid), {
        adminNotes: adminNotes.slice(0, 1000),
        updatedAt: new Date().toISOString(),
      });
      pushToast('Administrative notes saved.', 'success');
      await loadStudents();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save notes.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const filtered = students.filter((s) => {
    const matchStatus = statusFilter === 'all' || s.accountStatus === statusFilter;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      s.fullName.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      (s.phone || '').toLowerCase().includes(q) ||
      (s.referralCode || '').toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  return (
    <div>
      <PageHeader
        title="Student Management"
        subtitle="Review registrations, approve active accounts, suspend accounts, inspect task/withdrawal history, and save administrative notes."
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="md:col-span-2 relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, phone, or referral code..."
            className={`${inputClass} pl-10`}
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={inputClass}>
          <option value="all">All statuses</option>
          <option value="pending_approval">Pending Approval</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {loading ? (
        <LoadingRows rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No registered students found"
          description="Real student profiles will appear here automatically after users register."
        />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.08]">
                  <th className="px-5 py-3.5 font-medium">Student</th>
                  <th className="px-5 py-3.5 font-medium">Country</th>
                  <th className="px-5 py-3.5 font-medium">Referral Code</th>
                  <th className="px-5 py-3.5 font-medium">Joined</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((s) => (
                  <tr key={s.uid} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-[#F8FAFC]">{s.fullName}</p>
                      <p className="text-xs text-[#94A3B8]">{s.email}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#94A3B8]">{s.country || '—'}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#38BDF8]">{s.referralCode}</td>
                    <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums">{formatDate(s.createdAt)}</td>
                    <td className="px-5 py-3.5">
                      <StatusText status={s.accountStatus} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => void openStudent(s)}
                        className="text-xs font-medium text-[#00D98B] hover:underline cursor-pointer"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.fullName || 'Student Profile'}
        subtitle={selected ? `${selected.email} · ${selected.phone || 'No phone'} · ${selected.country || ''}` : ''}
        maxWidth="max-w-2xl"
      >
        {selected && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#080F1B] border border-white/[0.07] rounded-xl p-4">
              <div>
                <p className="text-xs text-[#94A3B8]">Account Status</p>
                <StatusText status={selected.accountStatus} />
              </div>
              <div className="flex flex-wrap gap-2">
                {selected.accountStatus !== 'active' && canVerify && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void setAccountStatus(selected, 'active')}
                    className={primaryBtnClass}
                  >
                    Approve / Activate
                  </button>
                )}
                {selected.accountStatus !== 'suspended' && canSuspend && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void setAccountStatus(selected, 'suspended')}
                    className={dangerBtnClass}
                  >
                    Suspend Account
                  </button>
                )}
              </div>
            </div>

            {selectedWallet && (
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-3.5">
                  <p className="text-[#94A3B8]">Available</p>
                  <p className="text-sm font-mono font-bold text-[#00D98B] mt-1 tabular-nums">
                    {formatMoney(selectedWallet.availableBalance, selectedWallet.currency || settings.currency)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-3.5">
                  <p className="text-[#94A3B8]">Total Earned</p>
                  <p className="text-sm font-mono font-bold text-[#F8FAFC] mt-1 tabular-nums">
                    {formatMoney(selectedWallet.totalEarned, selectedWallet.currency || settings.currency)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-3.5">
                  <p className="text-[#94A3B8]">Withdrawn</p>
                  <p className="text-sm font-mono font-bold text-[#8B5CF6] mt-1 tabular-nums">
                    {formatMoney(selectedWallet.totalWithdrawn, selectedWallet.currency || settings.currency)}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-3">
                <p className="font-semibold text-[#F8FAFC]">Submissions ({selectedSubs.length})</p>
                <p className="text-[#94A3B8] mt-0.5">
                  Approved: {selectedSubs.filter((x) => x.status === 'approved' || x.status === 'paid').length}
                </p>
              </div>
              <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-3">
                <p className="font-semibold text-[#F8FAFC]">Videos ({selectedVComps.length})</p>
                <p className="text-[#94A3B8] mt-0.5">
                  Approved: {selectedVComps.filter((x) => x.status === 'approved' || x.status === 'paid').length}
                </p>
              </div>
              <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-3">
                <p className="font-semibold text-[#F8FAFC]">Withdrawals ({selectedWds.length})</p>
                <p className="text-[#94A3B8] mt-0.5">
                  Paid: {selectedWds.filter((x) => x.status === 'paid').length}
                </p>
              </div>
            </div>

            {selectedTxs.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#F8FAFC]">Recent Wallet History</p>
                <div className="max-h-40 overflow-y-auto rounded-xl border border-white/[0.07] divide-y divide-white/[0.06] text-xs">
                  {selectedTxs.slice(0, 8).map((tx) => (
                    <div key={tx.transactionId} className="px-3.5 py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[#CBD5E1] truncate">{formatStatusLabel(tx.type)} · {tx.description}</p>
                        <p className="text-[11px] text-[#64748B] tabular-nums">{formatDateTime(tx.createdAt)}</p>
                      </div>
                      <span className={`font-mono font-semibold tabular-nums shrink-0 ${tx.amount >= 0 ? 'text-[#00D98B]' : 'text-rose-400'}`}>
                        {tx.amount >= 0 ? '+' : ''}{formatMoney(tx.amount, tx.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className={labelClass}>Administrative Notes</label>
              <textarea
                rows={3}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                className={inputClass}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveNotes()}
                className={`${secondaryBtnClass} mt-2.5`}
              >
                Save Notes
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
