import React, { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime, formatMoney } from '../../lib/constants';
import { VideoCompletion } from '../../lib/types';
import { approveVideoCompletionAtomic, createNotification, logAuditEvent } from '../../lib/firestoreService';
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

type VideoFilter = 'all' | 'pending_review' | 'suspicious' | 'approved' | 'rejected';

export function AdminVideoReviews() {
  const { firebaseUser, effectiveRole } = useAuth();
  const { pushToast } = usePlatform();

  const [items, setItems] = useState<VideoCompletion[]>([]);
  const [filter, setFilter] = useState<VideoFilter>('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<VideoCompletion | null>(null);
  const [rejectNotes, setRejectNotes] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'videoCompletions'),
      (snap) => {
        setItems(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<VideoCompletion, 'id'>) }))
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

  const handleApprove = async (vc: VideoCompletion) => {
    setBusyId(vc.id);
    try {
      const res = await approveVideoCompletionAtomic({
        completion: vc,
        actorRole: effectiveRole,
      });
      pushToast(
        res.alreadyCredited ? 'Already credited — duplicate prevented.' : `Video reward credited (${res.txId}).`,
        res.alreadyCredited ? 'info' : 'success'
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Approval failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const confirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !rejectTarget) return;
    setBusyId(rejectTarget.id);
    try {
      const note = rejectNotes.trim().slice(0, 1000) || 'Rejected during verification review.';
      await updateDoc(doc(db, 'videoCompletions', rejectTarget.id), {
        status: 'rejected',
        reviewerId: firebaseUser.uid,
        reviewerNotes: note,
        updatedAt: new Date().toISOString(),
      });
      await createNotification({
        userId: rejectTarget.studentId,
        title: 'Video Completion Rejected',
        message: `Your viewing session for "${rejectTarget.campaignTitle || 'Video Campaign'}" did not pass verification: ${note}`,
        category: 'video',
      });
      await logAuditEvent({
        action: 'video_completion_rejected',
        targetType: 'videoCompletions',
        targetId: rejectTarget.id,
        details: `Suspicious=${rejectTarget.suspiciousFlag} · ${note}`,
        actorRole: effectiveRole,
      });
      pushToast('Video completion rejected.', 'info');
      setRejectTarget(null);
      setRejectNotes('');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = items.filter((vc) => {
    if (filter === 'all') return true;
    if (filter === 'suspicious') return Boolean(vc.suspiciousFlag || vc.seekSkipDetected || (vc.tabBlurCount || 0) >= 3);
    return vc.status === filter;
  });

  const tabs: { key: VideoFilter; label: string }[] = [
    { key: 'all', label: `All (${items.length})` },
    { key: 'pending_review', label: 'Pending Review' },
    { key: 'suspicious', label: 'Flagged / Suspicious' },
    { key: 'approved', label: 'Approved' },
    { key: 'rejected', label: 'Rejected' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Video Completion Reviews"
        subtitle="Inspect watched duration, seek-skip alerts, and tab blur counts before approving any wallet credit."
      />

      <div className="flex flex-wrap gap-1.5">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilter(t.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
              filter === t.key
                ? 'bg-[#00D98B]/15 text-[#00D98B]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingRows rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No video completions match"
          description="Student viewing submissions matching this filter will appear here for verification and approval."
        />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.08]">
                  <th className="px-5 py-3.5 font-medium">Campaign / Student</th>
                  <th className="px-5 py-3.5 font-medium">Viewing Signals</th>
                  <th className="px-5 py-3.5 font-medium">Submitted</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium text-right">Reward</th>
                  <th className="px-5 py-3.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((vc) => {
                  const flagged = Boolean(vc.suspiciousFlag || vc.seekSkipDetected || (vc.tabBlurCount || 0) >= 3);
                  return (
                    <tr key={vc.id}>
                      <td className="px-5 py-3.5 text-xs">
                        <p className="font-medium text-[#F8FAFC]">{vc.campaignTitle || vc.campaignId}</p>
                        <p className="text-[#94A3B8]">{vc.studentName || vc.studentEmail}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-mono tabular-nums text-[#94A3B8]">
                        {vc.watchedSeconds}s/{vc.requiredWatchSeconds}s
                        <span className="block text-[11px]">
                          Blurs: {vc.tabBlurCount || 0} · Skip:{' '}
                          {vc.seekSkipDetected ? <span className="text-rose-400">Yes</span> : 'No'}
                          {flagged && <span className="ml-2 text-amber-400">Flagged</span>}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#94A3B8] tabular-nums">{formatDateTime(vc.createdAt)}</td>
                      <td className="px-5 py-3.5">
                        <StatusText status={vc.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-[#38BDF8] tabular-nums whitespace-nowrap">
                        {formatMoney(vc.rewardAmount, vc.currency)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {!vc.rewardCredited && vc.status === 'pending_review' ? (
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              disabled={busyId === vc.id}
                              onClick={() => void handleApprove(vc)}
                              className={`${primaryBtnClass} py-1.5 px-3 text-xs`}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyId === vc.id}
                              onClick={() => {
                                setRejectTarget(vc);
                                setRejectNotes(flagged ? 'Viewing telemetry flagged seek skipping or excessive tab switching.' : '');
                              }}
                              className={`${dangerBtnClass} py-1.5 px-3 text-xs`}
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#64748B] font-mono">{vc.transactionId || 'Reviewed'}</span>
                        )}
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
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Video Completion"
        subtitle={rejectTarget ? `${rejectTarget.campaignTitle || rejectTarget.campaignId} · ${rejectTarget.studentName || rejectTarget.studentEmail}` : ''}
      >
        <form onSubmit={confirmReject} className="space-y-4">
          <div>
            <label className={labelClass}>Rejection Reason (sent to student)</label>
            <textarea
              rows={3}
              value={rejectNotes}
              onChange={(e) => setRejectNotes(e.target.value)}
              placeholder="Explain why this viewing session did not pass verification..."
              className={inputClass}
              required
            />
          </div>
          <div className="flex items-center justify-end gap-3">
            <button type="button" onClick={() => setRejectTarget(null)} className={secondaryBtnClass}>
              Cancel
            </button>
            <button type="submit" disabled={Boolean(busyId)} className={dangerBtnClass}>
              Confirm Rejection
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

