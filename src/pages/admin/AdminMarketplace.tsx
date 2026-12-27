import React, { useCallback, useEffect, useState } from 'react';
import { collection, doc, getDocs, updateDoc } from 'firebase/firestore';
import { Clock, RefreshCw, Search } from 'lucide-react';
import { db } from '../../lib/firebase';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDate, formatDateTime, formatMoney, formatStatusLabel, getStatusColorClass } from '../../lib/constants';
import { MarketplaceTask, MarketplaceTaskStatus, TaskProposal } from '../../lib/types';
import { logAuditEvent } from '../../lib/firestoreService';
import { triggerAutomatedEmail } from '../../lib/emailNotificationClient';
import {
  EmptyState,
  MetricBlock,
  PageHeader,
  inputClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

export function AdminMarketplace() {
  const { portalSettings, pushToast } = usePlatform();
  const [tasks, setTasks] = useState<MarketplaceTask[]>([]);
  const [proposals, setProposals] = useState<TaskProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tSnap, pSnap] = await Promise.all([
        getDocs(collection(db, 'marketplaceTasks')),
        getDocs(collection(db, 'taskProposals')),
      ]);
      setTasks(
        tSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MarketplaceTask, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setProposals(
        pSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskProposal, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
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

  const updateTaskStatus = async (task: MarketplaceTask, nextStatus: MarketplaceTaskStatus) => {
    try {
      const now = new Date().toISOString();
      const note = (notesMap[task.id] || '').trim();
      await updateDoc(doc(db, 'marketplaceTasks', task.id), {
        status: nextStatus,
        adminNotes: note || task.adminNotes || '',
        correctionNotes: nextStatus === 'correction_requested' ? note || 'Admin requested revisions.' : task.correctionNotes || '',
        completedAt: nextStatus === 'completed' ? now : task.completedAt || null,
        updatedAt: now,
      });
      await logAuditEvent({
        action: `admin_task_${nextStatus}`,
        targetType: 'marketplaceTasks',
        targetId: task.id,
        details: note || `Admin updated task "${task.title}" to ${nextStatus}`,
      });
      if (nextStatus === 'completed') {
        void triggerAutomatedEmail({ eventType: 'task.completed', entityId: task.id });
      } else if (nextStatus === 'cancelled') {
        void triggerAutomatedEmail({ eventType: 'task.cancelled', entityId: task.id });
      } else if (nextStatus === 'correction_requested') {
        void triggerAutomatedEmail({
          eventType: 'task.updated',
          entityId: task.id,
          discriminator: `fix_${now.slice(0, 16)}`,
        });
      }
      pushToast(`Task updated to ${formatStatusLabel(nextStatus)}.`, 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const filtered = tasks.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      t.title.toLowerCase().includes(q) ||
      (t.clientName || '').toLowerCase().includes(q) ||
      (t.assignedWorkerName || '').toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q)
    );
  });

  const underReviewCount = tasks.filter((t) =>
    ['submitted', 'resubmitted', 'under_client_review', 'under_admin_review'].includes(t.status)
  ).length;
  const disputedCount = tasks.filter((t) => t.status === 'disputed').length;
  const completedCount = tasks.filter((t) => ['approved', 'completed'].includes(t.status)).length;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Marketplace Task Control"
        subtitle={`Central oversight for all client-posted tasks, worker proposals, corrections, disputes, and the ${portalSettings.adminReviewWindowMinutes || 90}-minute administrative review window.`}
        action={
          <button type="button" onClick={() => void loadAll()} className={secondaryBtnClass}>
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock label="Total Tasks" value={tasks.length} accent="default" />
        <MetricBlock label="Proposals Submitted" value={proposals.length} accent="blue" />
        <MetricBlock label="Awaiting Review" value={underReviewCount} hint={`${disputedCount} disputed`} accent="purple" />
        <MetricBlock label="Completed" value={completedCount} accent="emerald" />
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by task title, category, client, or worker..."
            className={`${inputClass} pl-10`}
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputClass} sm:w-56`}>
          <option value="all">All statuses</option>
          <option value="open">Open</option>
          <option value="assigned">Assigned</option>
          <option value="in_progress">In Progress</option>
          <option value="submitted">Submitted</option>
          <option value="under_admin_review">Under Admin Review</option>
          <option value="correction_requested">Correction Requested</option>
          <option value="resubmitted">Resubmitted</option>
          <option value="disputed">Disputed</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {loading ? (
        <p className="text-sm text-[#94A3B8]">Loading marketplace tasks...</p>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No marketplace tasks match"
          description="Tasks posted by clients will appear here with full audit and review controls."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((task) => {
            const windowEndsMs = task.reviewWindowEndsAt ? new Date(task.reviewWindowEndsAt).getTime() : 0;
            const minsRemaining = windowEndsMs ? Math.ceil((windowEndsMs - Date.now()) / 60_000) : null;
            return (
              <div key={task.id} className="glass-card rounded-2xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#94A3B8]">
                      {task.category} · Client: {task.clientName || task.clientEmail || task.clientId}
                      {task.assignedWorkerName ? ` · Worker: ${task.assignedWorkerName}` : ''}
                    </p>
                    <h3 className="text-base font-semibold text-[#F8FAFC] mt-0.5">{task.title}</h3>
                    <div className="flex flex-wrap items-center gap-3 mt-1 text-xs">
                      <span className={`font-semibold ${getStatusColorClass(task.status)}`}>
                        {formatStatusLabel(task.status)}
                      </span>
                      <span className="text-[#94A3B8]">Deadline: {formatDate(task.deadline)}</span>
                      {minsRemaining !== null && ['submitted', 'resubmitted', 'under_admin_review'].includes(task.status) && (
                        <span className={`inline-flex items-center gap-1 font-medium ${minsRemaining > 0 ? 'text-[#38BDF8]' : 'text-amber-400'}`}>
                          <Clock className="w-3.5 h-3.5" />
                          {minsRemaining > 0 ? `${minsRemaining}m left in review window` : 'Review window elapsed'}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="num-currency text-lg font-bold text-[#00D98B]">
                    {formatMoney(task.agreedAmount ?? task.budget, task.currency)}
                  </p>
                </div>

                {task.submissionNotes && (
                  <p className="text-xs text-[#CBD5E1] bg-[#070E1A] rounded-xl p-3 border border-white/[0.06]">
                    <strong>Submission notes:</strong> {task.submissionNotes}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  {task.attachmentUrl && (
                    <a href={task.attachmentUrl} target="_blank" rel="noopener noreferrer" className="text-[#38BDF8] hover:underline">
                      Task brief file
                    </a>
                  )}
                  {task.submissionFileUrl && (
                    <a href={task.submissionFileUrl} target="_blank" rel="noopener noreferrer" className="text-[#00D98B] hover:underline">
                      Worker deliverable ({task.submissionFileName || 'Download'})
                    </a>
                  )}
                  <span className="text-[#64748B]">Updated {formatDateTime(task.updatedAt || task.createdAt)}</span>
                </div>

                <div className="pt-3 border-t border-white/[0.08] flex flex-col lg:flex-row gap-3">
                  <input
                    value={notesMap[task.id] || ''}
                    onChange={(e) => setNotesMap((prev) => ({ ...prev, [task.id]: e.target.value }))}
                    placeholder="Admin audit note / correction instructions..."
                    className={`${inputClass} flex-1`}
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void updateTaskStatus(task, 'under_admin_review')}
                      className={secondaryBtnClass}
                    >
                      Mark Review
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateTaskStatus(task, 'correction_requested')}
                      className={secondaryBtnClass}
                    >
                      Request Fix
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateTaskStatus(task, 'completed')}
                      className={primaryBtnClass}
                    >
                      Approve & Complete
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateTaskStatus(task, 'cancelled')}
                      className="px-4 py-2 rounded-xl border border-rose-500/30 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
