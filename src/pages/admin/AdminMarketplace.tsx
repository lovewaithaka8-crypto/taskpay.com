import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, updateDoc } from 'firebase/firestore';
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, Search } from 'lucide-react';
import { db } from '../../lib/firebase';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDate, formatDateTime, formatMoney, formatStatusLabel, getStatusColorClass } from '../../lib/constants';
import { MarketplaceTask, MarketplaceTaskStatus, TaskProposal, TaskSubmissionRecord } from '../../lib/types';
import { logAuditEvent } from '../../lib/firestoreService';
import { triggerAutomatedEmail } from '../../lib/emailNotificationClient';
import { callReviewWorkApi } from '../../lib/marketplaceClient';
import { JobLifecycleBar } from '../../components/workplace/JobLifecycleBar';
import { SubmissionHistoryList } from '../../components/workplace/SubmissionHistoryList';
import {
  EmptyState,
  MetricBlock,
  PageHeader,
  inputClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

type AdminTab = 'all' | 'review' | 'proposals' | 'disputes' | 'completed';

const AWAITING_REVIEW_STATUSES: MarketplaceTaskStatus[] = [
  'submitted',
  'resubmitted',
  'under_client_review',
  'under_admin_review',
];

export function AdminMarketplace() {
  const { portalSettings, pushToast } = usePlatform();
  const [tasks, setTasks] = useState<MarketplaceTask[]>([]);
  const [proposals, setProposals] = useState<TaskProposal[]>([]);
  const [submissions, setSubmissions] = useState<TaskSubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tSnap, pSnap, sSnap] = await Promise.all([
        getDocs(collection(db, 'marketplaceTasks')),
        getDocs(collection(db, 'taskProposals')),
        getDocs(collection(db, 'taskSubmissions')),
      ]);
      setTasks(
        tSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MarketplaceTask, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
      setProposals(
        pSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskProposal, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
      setSubmissions(
        sSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskSubmissionRecord, 'id'>) }))
          .sort((a, b) => b.version - a.version)
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to load marketplace records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const submissionsByTask = useMemo(() => {
    const map: Record<string, TaskSubmissionRecord[]> = {};
    for (const sub of submissions) {
      if (!map[sub.taskId]) map[sub.taskId] = [];
      map[sub.taskId].push(sub);
    }
    return map;
  }, [submissions]);

  const runEmailHook = (taskId: string, nextStatus: MarketplaceTaskStatus, nowIso: string) => {
    if (nextStatus === 'completed') {
      void triggerAutomatedEmail({ eventType: 'task.completed', entityId: taskId });
    } else if (nextStatus === 'cancelled') {
      void triggerAutomatedEmail({ eventType: 'task.cancelled', entityId: taskId });
    } else if (nextStatus === 'correction_requested') {
      void triggerAutomatedEmail({
        eventType: 'task.updated',
        entityId: taskId,
        discriminator: `fix_${nowIso.slice(0, 16)}`,
      });
    }
  };

  const applyFallbackStatusUpdate = async (
    task: MarketplaceTask,
    nextStatus: MarketplaceTaskStatus,
    note: string,
    latestSub?: TaskSubmissionRecord
  ) => {
    const now = new Date().toISOString();
    await updateDoc(doc(db, 'marketplaceTasks', task.id), {
      status: nextStatus,
      adminNotes: note || task.adminNotes || '',
      correctionNotes:
        nextStatus === 'correction_requested' ? note || 'Admin requested revisions.' : task.correctionNotes || '',
      cancellationReason:
        nextStatus === 'cancelled' ? note || 'Cancelled by administrator.' : task.cancellationReason || '',
      completedAt: nextStatus === 'completed' ? now : task.completedAt || null,
      updatedAt: now,
    });
    if (latestSub && (nextStatus === 'correction_requested' || nextStatus === 'completed')) {
      await updateDoc(doc(db, 'taskSubmissions', latestSub.id), {
        status: nextStatus === 'completed' ? 'approved' : 'correction_requested',
        reviewerFeedback: note || '',
        reviewedAt: now,
        updatedAt: now,
      });
    }
    await logAuditEvent({
      action: `admin_task_${nextStatus}`,
      targetType: 'marketplaceTasks',
      targetId: task.id,
      details: note || `Admin updated task "${task.title}" to ${nextStatus}`,
    });
    runEmailHook(task.id, nextStatus, now);
  };

  const handleReviewDecision = async (
    task: MarketplaceTask,
    decision: 'approve' | 'correction' | 'under_admin_review' | 'cancel'
  ) => {
    const note = (notesMap[task.id] || '').trim();
    const taskSubs = submissionsByTask[task.id] || [];
    const latestSub = taskSubs[0];
    const nextStatus: MarketplaceTaskStatus =
      decision === 'approve'
        ? 'completed'
        : decision === 'correction'
        ? 'correction_requested'
        : decision === 'cancel'
        ? 'cancelled'
        : 'under_admin_review';

    setBusyTaskId(task.id);
    try {
      const res = await callReviewWorkApi({
        taskId: task.id,
        decision,
        notes: note,
        submissionId: latestSub?.id,
      });

      if (res.ok) {
        const now = new Date().toISOString();
        runEmailHook(task.id, nextStatus, now);
        if (decision === 'approve') {
          if (res.alreadyCredited) {
            pushToast('Job approved and completed. Worker wallet was already credited.', 'success');
          } else if (res.rewardCredited && typeof res.workerNetAmount === 'number') {
            pushToast(
              `Job completed. Credited ${formatMoney(res.workerNetAmount, task.currency)} net to worker wallet.`,
              'success'
            );
          } else {
            pushToast('Job approved and marked completed.', 'success');
          }
        } else {
          pushToast(`Task updated to ${formatStatusLabel(nextStatus)}.`, 'success');
        }
        setNotesMap((prev) => ({ ...prev, [task.id]: '' }));
        await loadAll();
        return;
      }

      if (res.adminUnavailable) {
        await applyFallbackStatusUpdate(task, nextStatus, note, latestSub);
        setNotesMap((prev) => ({ ...prev, [task.id]: '' }));
        pushToast(
          decision === 'approve'
            ? 'Status updated to Completed. Server Admin Firestore credentials are needed to credit the worker wallet automatically.'
            : `Task updated to ${formatStatusLabel(nextStatus)} (status-only mode).`,
          'info'
        );
        await loadAll();
        return;
      }

      pushToast(res.error || 'Unable to process review action.', 'error');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleResumeDisputedTask = async (task: MarketplaceTask) => {
    const note = (notesMap[task.id] || '').trim();
    setBusyTaskId(task.id);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'marketplaceTasks', task.id), {
        status: 'in_progress',
        adminNotes: note || 'Dispute reviewed — work resumed.',
        updatedAt: now,
      });
      await logAuditEvent({
        action: 'admin_dispute_resumed',
        targetType: 'marketplaceTasks',
        targetId: task.id,
        details: note || `Admin returned disputed task "${task.title}" to in_progress`,
      });
      setNotesMap((prev) => ({ ...prev, [task.id]: '' }));
      pushToast('Dispute resolved — task returned to In Progress.', 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to resolve dispute.', 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  const underReviewCount = tasks.filter((t) => AWAITING_REVIEW_STATUSES.includes(t.status)).length;
  const disputedCount = tasks.filter((t) => t.status === 'disputed').length;
  const completedCount = tasks.filter((t) => ['approved', 'completed'].includes(t.status)).length;

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (activeTab === 'review' && !AWAITING_REVIEW_STATUSES.includes(t.status)) return false;
      if (activeTab === 'disputes' && t.status !== 'disputed') return false;
      if (activeTab === 'completed' && !['approved', 'completed'].includes(t.status)) return false;
      if (activeTab === 'all' && statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.clientName || '').toLowerCase().includes(q) ||
        (t.assignedWorkerName || '').toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [tasks, activeTab, statusFilter, search]);

  const filteredProposals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return proposals.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.taskTitle.toLowerCase().includes(q) ||
        p.workerName.toLowerCase().includes(q) ||
        (p.workerEmail || '').toLowerCase().includes(q) ||
        p.coverMessage.toLowerCase().includes(q)
      );
    });
  }, [proposals, statusFilter, search]);

  const tabs: Array<{ key: AdminTab; label: string; count: number }> = [
    { key: 'all', label: 'All Jobs', count: tasks.length },
    { key: 'review', label: 'Awaiting Review', count: underReviewCount },
    { key: 'proposals', label: 'Proposals', count: proposals.length },
    { key: 'disputes', label: 'Disputes', count: disputedCount },
    { key: 'completed', label: 'Completed', count: completedCount },
  ];

  const handleTabChange = (tab: AdminTab) => {
    setActiveTab(tab);
    setStatusFilter('all');
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Marketplace Task Control"
        subtitle={`Central oversight for client-posted jobs, worker proposals, versioned submissions, disputes, and the ${portalSettings.adminReviewWindowMinutes || 90}-minute administrative review window.`}
        action={
          <button type="button" onClick={() => void loadAll()} className={secondaryBtnClass}>
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock label="Total Jobs" value={tasks.length} accent="default" />
        <MetricBlock label="Proposals Submitted" value={proposals.length} accent="blue" />
        <MetricBlock
          label="Awaiting Review"
          value={underReviewCount}
          hint={`${disputedCount} disputed`}
          accent="purple"
        />
        <MetricBlock label="Completed" value={completedCount} accent="emerald" />
      </div>

      {/* Segmented View Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3" role="tablist">
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTabChange(tab.key)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#00D98B]/15 text-[#00D98B] border border-[#00D98B]/30'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              {tab.label} <span className="tabular-nums opacity-80">({tab.count})</span>
            </button>
          );
        })}
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              activeTab === 'proposals'
                ? 'Search proposals by job title, worker, or message...'
                : 'Search by job title, category, client, or worker...'
            }
            className={`${inputClass} pl-10`}
          />
        </div>
        {activeTab === 'all' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`${inputClass} sm:w-56`}
          >
            <option value="all">All statuses</option>
            <option value="open">Open</option>
            <option value="proposal_pending">Proposal Pending</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="submitted">Submitted</option>
            <option value="under_client_review">Under Client Review</option>
            <option value="under_admin_review">Under Admin Review</option>
            <option value="correction_requested">Correction Requested</option>
            <option value="resubmitted">Resubmitted</option>
            <option value="disputed">Disputed</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        )}
        {activeTab === 'proposals' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`${inputClass} sm:w-48`}
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="under_review">Under Review</option>
            <option value="accepted">Accepted</option>
            <option value="rejected">Rejected</option>
            <option value="withdrawn">Withdrawn</option>
          </select>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-[#94A3B8]">Loading marketplace records...</p>
      ) : activeTab === 'proposals' ? (
        filteredProposals.length === 0 ? (
          <EmptyState
            title="No proposals found"
            description="Worker proposals submitted against client jobs will appear here."
          />
        ) : (
          <div className="glass-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.08] text-[#94A3B8]">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Job</th>
                    <th className="px-5 py-3.5 font-semibold">Worker</th>
                    <th className="px-5 py-3.5 font-semibold">Offer</th>
                    <th className="px-5 py-3.5 font-semibold">ETA</th>
                    <th className="px-5 py-3.5 font-semibold">Status</th>
                    <th className="px-5 py-3.5 font-semibold">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredProposals.map((proposal) => (
                    <tr key={proposal.id} className="align-top hover:bg-white/[0.02]">
                      <td className="px-5 py-4 max-w-[260px]">
                        <p className="font-semibold text-[#F8FAFC]">{proposal.taskTitle}</p>
                        <p className="text-[#94A3B8] mt-1 line-clamp-2">{proposal.coverMessage}</p>
                        {proposal.clientFeedback && (
                          <p className="text-amber-300/90 mt-1">Feedback: {proposal.clientFeedback}</p>
                        )}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <p className="text-[#F8FAFC] font-medium">{proposal.workerName}</p>
                        {proposal.workerEmail && (
                          <p className="text-[#64748B] mt-0.5">{proposal.workerEmail}</p>
                        )}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap num-currency font-semibold text-[#00D98B]">
                        {formatMoney(proposal.proposedAmount, proposal.currency)}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-[#CBD5E1]">
                        {proposal.estimatedDelivery || '—'}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className={`font-semibold ${getStatusColorClass(proposal.status)}`}>
                          {formatStatusLabel(proposal.status)}
                        </span>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-[#64748B] tabular-nums">
                        {formatDateTime(proposal.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          title="No marketplace jobs match"
          description="Jobs matching this filter will appear here with full audit, version history, and payout controls."
        />
      ) : (
        <div className="space-y-4">
          {filteredTasks.map((task) => {
            const windowEndsMs = task.reviewWindowEndsAt ? new Date(task.reviewWindowEndsAt).getTime() : 0;
            const minsRemaining = windowEndsMs ? Math.ceil((windowEndsMs - Date.now()) / 60_000) : null;
            const taskSubs = submissionsByTask[task.id] || [];
            const isBusy = busyTaskId === task.id;
            const isClosed = task.status === 'completed' || task.status === 'cancelled';

            return (
              <div key={task.id} className="glass-card rounded-2xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-[#94A3B8]">
                      {task.category} · Client: {task.clientName || task.clientEmail || task.clientId}
                      {task.assignedWorkerName ? ` · Worker: ${task.assignedWorkerName}` : ''}
                      {typeof task.proposalCount === 'number' ? ` · ${task.proposalCount} proposals` : ''}
                    </p>
                    <h3 className="text-base font-semibold text-[#F8FAFC] mt-0.5">{task.title}</h3>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs">
                      <span className={`font-semibold ${getStatusColorClass(task.status)}`}>
                        {formatStatusLabel(task.status)}
                      </span>
                      <span aria-hidden="true" className="text-[#475569]">·</span>
                      <span className="text-[#94A3B8] tabular-nums">Deadline: {formatDate(task.deadline)}</span>
                      {minsRemaining !== null && AWAITING_REVIEW_STATUSES.includes(task.status) && (
                        <>
                          <span aria-hidden="true" className="text-[#475569]">·</span>
                          <span
                            className={`inline-flex items-center gap-1 font-medium tabular-nums ${
                              minsRemaining > 0 ? 'text-[#38BDF8]' : 'text-amber-400'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            {minsRemaining > 0 ? `${minsRemaining}m left in review window` : 'Review window elapsed'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <p className="num-currency text-lg font-bold text-[#00D98B]">
                      {formatMoney(task.agreedAmount ?? task.budget, task.currency)}
                    </p>
                    {task.rewardCredited && typeof task.workerNetAmount === 'number' && (
                      <p className="inline-flex items-center gap-1 text-[11px] text-[#00D98B] mt-0.5 tabular-nums">
                        <CheckCircle2 className="w-3 h-3" />
                        Net {formatMoney(task.workerNetAmount, task.currency)} credited
                        {typeof task.platformFeeAmount === 'number'
                          ? ` · Fee ${formatMoney(task.platformFeeAmount, task.currency)}`
                          : ''}
                      </p>
                    )}
                  </div>
                </div>

                <JobLifecycleBar status={task.status} />

                {task.status === 'disputed' && (
                  <div className="flex items-start gap-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 p-3.5 text-xs text-rose-200">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
                    <div className="space-y-0.5">
                      <p className="font-semibold">Dispute reported</p>
                      <p>{task.disputeReason || 'No reason provided.'}</p>
                      {task.disputedAt && (
                        <p className="text-rose-300/80 tabular-nums">Raised {formatDateTime(task.disputedAt)}</p>
                      )}
                    </div>
                  </div>
                )}

                {task.submissionNotes && taskSubs.length === 0 && (
                  <p className="text-xs text-[#CBD5E1] bg-[#070E1A] rounded-xl p-3 border border-white/[0.06]">
                    <strong>Submission notes:</strong> {task.submissionNotes}
                  </p>
                )}

                {task.adminNotes && (
                  <p className="text-xs text-[#94A3B8]">
                    <span className="text-[#CBD5E1] font-medium">Last admin note:</span> {task.adminNotes}
                  </p>
                )}

                <SubmissionHistoryList submissions={taskSubs} />

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  {task.attachmentUrl && (
                    <a
                      href={task.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#38BDF8] hover:underline"
                    >
                      Job brief ({task.attachmentName || 'Download'})
                    </a>
                  )}
                  {task.submissionFileUrl && taskSubs.length === 0 && (
                    <a
                      href={task.submissionFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#00D98B] hover:underline"
                    >
                      Worker deliverable ({task.submissionFileName || 'Download'})
                    </a>
                  )}
                  {task.completedTxId && (
                    <span className="font-mono text-[#64748B]">Tx: {task.completedTxId}</span>
                  )}
                  <span className="text-[#64748B] tabular-nums">
                    Updated {formatDateTime(task.updatedAt || task.createdAt)}
                  </span>
                </div>

                {!isClosed && (
                  <div className="pt-3 border-t border-white/[0.08] flex flex-col lg:flex-row gap-3">
                    <input
                      value={notesMap[task.id] || ''}
                      onChange={(e) => setNotesMap((prev) => ({ ...prev, [task.id]: e.target.value }))}
                      placeholder={
                        task.status === 'disputed'
                          ? 'Dispute resolution note...'
                          : 'Admin audit note / correction instructions...'
                      }
                      className={`${inputClass} flex-1`}
                    />
                    <div className="flex flex-wrap gap-2">
                      {task.status === 'disputed' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleResumeDisputedTask(task)}
                          className={secondaryBtnClass}
                        >
                          Resume Work
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleReviewDecision(task, 'under_admin_review')}
                        className={secondaryBtnClass}
                      >
                        Mark Review
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleReviewDecision(task, 'correction')}
                        className={secondaryBtnClass}
                      >
                        Request Fix
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleReviewDecision(task, 'approve')}
                        className={primaryBtnClass}
                      >
                        {isBusy ? 'Processing...' : 'Approve & Complete'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleReviewDecision(task, 'cancel')}
                        className="px-4 py-2 rounded-xl border border-rose-500/30 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
