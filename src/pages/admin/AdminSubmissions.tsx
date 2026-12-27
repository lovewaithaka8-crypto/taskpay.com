import React, { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { Download, Search } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime, formatMoney, formatStatusLabel } from '../../lib/constants';
import { AssignmentSubmission } from '../../lib/types';
import { approveAssignmentSubmissionAtomic, createNotification, logAuditEvent } from '../../lib/firestoreService';
import { triggerAutomatedEmail } from '../../lib/emailNotificationClient';
import { isValidSafeUrl } from '../../lib/validators';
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

const SUB_TABS = ['all', 'submitted', 'under_review', 'correction_required', 'approved', 'rejected'];

export function AdminSubmissions() {
  const { firebaseUser, effectiveRole } = useAuth();
  const { pushToast } = usePlatform();

  const [items, setItems] = useState<AssignmentSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<AssignmentSubmission | null>(null);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'assignmentSubmissions'),
      (snap) => {
        setItems(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AssignmentSubmission, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  const handleApprove = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const result = await approveAssignmentSubmissionAtomic({
        submission: selected,
        reviewerFeedback: feedback || 'Approved after review',
        actorRole: effectiveRole,
      });
      if (result.alreadyCredited) {
        pushToast('Already credited — duplicate reward safely prevented.', 'info');
      } else {
        void triggerAutomatedEmail({
          eventType: 'submission.approved',
          entityId: selected.id,
          discriminator: result.txId || 'approved',
        });
        pushToast(`Approved and credited via ledger ID ${result.txId}.`, 'success');
      }
      setSelected(null);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Approval failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (status: 'correction_required' | 'rejected') => {
    if (!selected || !firebaseUser) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'assignmentSubmissions', selected.id), {
        status,
        reviewerId: firebaseUser.uid,
        reviewerFeedback: feedback.trim().slice(0, 1500),
        updatedAt: new Date().toISOString(),
      });
      await createNotification({
        userId: selected.studentId,
        title: status === 'correction_required' ? 'Correction Requested' : 'Submission Rejected',
        message: `Update on "${selected.assignmentTitle || 'Assignment'}": ${feedback || status.replace('_', ' ')}`,
        category: 'assignment',
      });
      await logAuditEvent({
        action: `submission_${status}`,
        targetType: 'assignmentSubmissions',
        targetId: selected.id,
        details: feedback,
        actorRole: effectiveRole,
      });
      void triggerAutomatedEmail({
        eventType: status === 'correction_required' ? 'submission.requires_corrections' : 'submission.rejected',
        entityId: selected.id,
        discriminator: `${status}_${new Date().toISOString().slice(0, 16)}`,
      });
      pushToast(`Submission marked ${status.replace('_', ' ')}.`, 'info');
      setSelected(null);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = items.filter((s) => {
    const matchStatus = statusFilter === 'all' || s.status === statusFilter;
    const matchQ =
      !q ||
      (s.assignmentTitle || '').toLowerCase().includes(q) ||
      (s.studentName || '').toLowerCase().includes(q) ||
      (s.studentEmail || '').toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Submission Reviews"
        subtitle="Approving a submission credits the student wallet atomically using a duplicate-safe ledger transaction ID."
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {SUB_TABS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-[#00D98B]/15 text-[#00D98B]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
              }`}
            >
              {st === 'all' ? `All (${items.length})` : formatStatusLabel(st)}
            </button>
          ))}
        </div>
        <div className="relative md:w-64">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student or task..."
            className={`${inputClass} pl-8 py-2 text-xs`}
          />
        </div>
      </div>

      {loading ? (
        <LoadingRows rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No submissions match"
          description="Student assignment submissions matching your filter will appear here for review."
        />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.08]">
                  <th className="px-5 py-3.5 font-medium">Assignment</th>
                  <th className="px-5 py-3.5 font-medium">Student</th>
                  <th className="px-5 py-3.5 font-medium">Submitted</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium text-right">Reward</th>
                  <th className="px-5 py-3.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((s) => (
                  <tr key={s.id}>
                    <td className="px-5 py-3.5 font-medium text-[#F8FAFC]">{s.assignmentTitle || s.assignmentId}</td>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="text-[#CBD5E1]">{s.studentName || 'Student'}</p>
                      <p className="text-[#64748B]">{s.studentEmail}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums">{formatDateTime(s.createdAt)}</td>
                    <td className="px-5 py-3.5"><StatusText status={s.status} /></td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-[#00D98B] tabular-nums whitespace-nowrap">
                      {formatMoney(s.rewardAmount, s.currency)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(s);
                          setFeedback(s.reviewerFeedback || '');
                        }}
                        className="text-xs font-medium text-[#38BDF8] hover:underline cursor-pointer"
                      >
                        Review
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
        title={selected?.assignmentTitle || 'Review Submission'}
        subtitle={selected ? `Submitted by ${selected.studentName || selected.studentEmail} · ${formatMoney(selected.rewardAmount, selected.currency)}` : ''}
        maxWidth="max-w-2xl"
      >
        {selected && (
          <div className="space-y-5">
            <div className="bg-[#080F1B] border border-white/[0.07] rounded-xl p-4 text-sm text-[#CBD5E1] whitespace-pre-wrap">
              {selected.notes || 'No written notes provided.'}
            </div>

            {selected.fileUrl && isValidSafeUrl(selected.fileUrl) && (
              <a href={selected.fileUrl} target="_blank" rel="noopener noreferrer" className={secondaryBtnClass}>
                <Download className="w-4 h-4" />
                Download {selected.fileName || 'Submitted File'}
              </a>
            )}

            <div>
              <label className={labelClass}>Reviewer Feedback</label>
              <textarea rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} className={inputClass} />
            </div>

            {selected.rewardCredited ? (
              <p className="text-xs font-mono text-[#00D98B]">
                Already credited · Transaction ID: {selected.transactionId}
              </p>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                <button type="button" disabled={busy} onClick={() => void handleApprove()} className={primaryBtnClass}>
                  Approve & Credit Wallet
                </button>
                <button type="button" disabled={busy} onClick={() => void handleDecision('correction_required')} className={secondaryBtnClass}>
                  Request Correction
                </button>
                <button type="button" disabled={busy} onClick={() => void handleDecision('rejected')} className={dangerBtnClass}>
                  Reject
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
