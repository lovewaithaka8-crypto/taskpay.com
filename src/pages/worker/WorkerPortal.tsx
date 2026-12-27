import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  increment,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { FileUp, MessageSquare, Play, Send, Wallet } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatStatusLabel,
  getStatusColorClass,
} from '../../lib/constants';
import { MarketplaceTask, TaskProposal } from '../../lib/types';
import { uploadMarketplaceAttachment } from '../../lib/storageService';
import { logAuditEvent } from '../../lib/firestoreService';
import { triggerAutomatedEmail } from '../../lib/emailNotificationClient';
import {
  EmptyState,
  MetricBlock,
  PageHeader,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

export function WorkerPortal() {
  const { firebaseUser, userRecord, wallet } = useAuth();
  const { portalSettings, pushToast } = usePlatform();
  const { pathname } = useLocation();

  const activeTab: 'overview' | 'browse' | 'proposals' | 'active' =
    pathname.endsWith('/browse')
      ? 'browse'
      : pathname.endsWith('/proposals')
      ? 'proposals'
      : pathname.endsWith('/active')
      ? 'active'
      : 'overview';

  const [openTasks, setOpenTasks] = useState<MarketplaceTask[]>([]);
  const [assignedTasks, setAssignedTasks] = useState<MarketplaceTask[]>([]);
  const [myProposals, setMyProposals] = useState<TaskProposal[]>([]);
  const [loading, setLoading] = useState(true);

  // Proposal form per task
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [proposedAmount, setProposedAmount] = useState('');
  const [estimatedDelivery, setEstimatedDelivery] = useState('2 days');
  const [coverMessage, setCoverMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Submission notes & file per task
  const [submissionNotes, setSubmissionNotes] = useState<Record<string, string>>({});
  const [submissionFiles, setSubmissionFiles] = useState<Record<string, File | null>>({});

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [openSnap, assignedSnap, propSnap] = await Promise.all([
        getDocs(query(collection(db, 'marketplaceTasks'), where('status', 'in', ['open', 'published']))),
        getDocs(query(collection(db, 'marketplaceTasks'), where('assignedWorkerId', '==', firebaseUser.uid))),
        getDocs(query(collection(db, 'taskProposals'), where('workerId', '==', firebaseUser.uid))),
      ]);
      setOpenTasks(
        openSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MarketplaceTask, 'id'>) }))
          .filter((t) => t.clientId !== firebaseUser.uid)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setAssignedTasks(
        assignedSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MarketplaceTask, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setMyProposals(
        propSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskProposal, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to load worker tasks.', 'error');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmitProposal = async (task: MarketplaceTask) => {
    if (!firebaseUser || !userRecord) return;
    const price = Number(proposedAmount || task.budget);
    if (!Number.isFinite(price) || price <= 0 || !coverMessage.trim()) {
      pushToast('Enter a valid offer price and cover message.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      await addDoc(collection(db, 'taskProposals'), {
        taskId: task.id,
        taskTitle: task.title,
        clientId: task.clientId,
        workerId: firebaseUser.uid,
        workerName: userRecord.fullName,
        workerEmail: userRecord.email,
        proposedAmount: price,
        currency: task.currency,
        estimatedDelivery: estimatedDelivery.trim() || '2 days',
        coverMessage: coverMessage.trim(),
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      await updateDoc(doc(db, 'marketplaceTasks', task.id), {
        proposalCount: increment(1),
        updatedAt: now,
      });
      void triggerAutomatedEmail({ eventType: 'task.proposal_received', entityId: task.id });
      setSelectedTaskId(null);
      setProposedAmount('');
      setCoverMessage('');
      pushToast('Proposal submitted successfully.', 'success');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not submit proposal.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdrawProposal = async (proposal: TaskProposal) => {
    try {
      await updateDoc(doc(db, 'taskProposals', proposal.id), {
        status: 'withdrawn',
        updatedAt: new Date().toISOString(),
      });
      pushToast('Proposal withdrawn.', 'info');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not withdraw proposal.', 'error');
    }
  };

  const handleStartTask = async (task: MarketplaceTask) => {
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'marketplaceTasks', task.id), {
        status: 'in_progress',
        startedAt: now,
        updatedAt: now,
      });
      await logAuditEvent({
        action: 'worker_started_task',
        targetType: 'marketplaceTasks',
        targetId: task.id,
        details: `Worker started assigned task "${task.title}"`,
        actorRole: 'worker',
      });
      void triggerAutomatedEmail({ eventType: 'task.started', entityId: task.id });
      pushToast('Task started. Delivery timer is now active.', 'success');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to start task.', 'error');
    }
  };

  const handleSubmitDeliverable = async (task: MarketplaceTask) => {
    const notes = (submissionNotes[task.id] || '').trim();
    const file = submissionFiles[task.id] || null;
    if (!notes && !file) {
      pushToast('Provide delivery notes or upload a deliverable file.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      let submissionFileUrl = task.submissionFileUrl || '';
      let submissionFileName = task.submissionFileName || '';
      if (file) {
        const uploaded = await uploadMarketplaceAttachment('submissions', task.id, file);
        submissionFileUrl = uploaded.url;
        submissionFileName = uploaded.name;
      }
      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      const reviewWindowMins = portalSettings.adminReviewWindowMinutes || 90;
      const reviewWindowEndsAt = new Date(nowMs + reviewWindowMins * 60_000).toISOString();
      const nextStatus = task.status === 'correction_requested' ? 'resubmitted' : 'submitted';
      await updateDoc(doc(db, 'marketplaceTasks', task.id), {
        status: nextStatus,
        submittedAt: now,
        reviewWindowEndsAt,
        submissionNotes: notes,
        submissionFileUrl,
        submissionFileName,
        updatedAt: now,
      });
      await logAuditEvent({
        action: nextStatus === 'resubmitted' ? 'worker_resubmitted_work' : 'worker_submitted_work',
        targetType: 'marketplaceTasks',
        targetId: task.id,
        details: `Work submitted for "${task.title}" (${reviewWindowMins}-min review window started)`,
        actorRole: 'worker',
      });
      void triggerAutomatedEmail({
        eventType: 'client.submission_received',
        entityId: task.id,
        discriminator: `${nextStatus}_${now.slice(0, 16)}`,
      });
      pushToast(`Deliverable submitted. ${reviewWindowMins}-minute review window is active.`, 'success');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Submission failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const completedCount = assignedTasks.filter((t) => ['approved', 'completed'].includes(t.status)).length;
  const activeCount = assignedTasks.filter((t) =>
    ['assigned', 'accepted', 'in_progress', 'correction_requested'].includes(t.status)
  ).length;
  const alreadyProposedIds = new Set(myProposals.filter((p) => p.status !== 'withdrawn').map((p) => p.taskId));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Worker & Service Provider Workplace"
        subtitle="Browse open client tasks, submit competitive proposals, deliver quality work, respond to corrections, and track verified payouts."
        action={
          <div className="flex flex-wrap gap-3">
            <Link to="/dashboard/withdrawals" className={primaryBtnClass}>
              <Wallet className="w-4 h-4" />
              Withdrawals ({portalSettings.withdrawalChargePercent ?? 25}% fee)
            </Link>
            <Link to="/connect" className={secondaryBtnClass}>
              <MessageSquare className="w-4 h-4" />
              TASKPAY CONNECT
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock label="Open Tasks" value={openTasks.length} accent="blue" />
        <MetricBlock label="Submitted Proposals" value={myProposals.length} accent="default" />
        <MetricBlock label="Active / Assigned" value={activeCount} accent="purple" />
        <MetricBlock
          label="Completed Tasks"
          value={completedCount}
          hint={wallet ? `Wallet: ${formatMoney(wallet.availableBalance, wallet.currency)}` : undefined}
          accent="emerald"
        />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3">
        {[
          { to: '/worker', label: 'Overview', active: activeTab === 'overview' },
          { to: '/worker/browse', label: `Browse Tasks (${openTasks.length})`, active: activeTab === 'browse' },
          { to: '/worker/proposals', label: `My Proposals (${myProposals.length})`, active: activeTab === 'proposals' },
          { to: '/worker/active', label: `Assigned Work (${assignedTasks.length})`, active: activeTab === 'active' },
        ].map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
              tab.active
                ? 'bg-[#00D98B]/15 text-[#00D98B]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {/* Browse Open Tasks */}
      {(activeTab === 'browse' || activeTab === 'overview') && (
        <section className="space-y-4">
          <h2 className="tp-card-title text-[#F8FAFC]">Available Marketplace Tasks</h2>
          {loading ? (
            <p className="text-sm text-[#94A3B8]">Loading open tasks...</p>
          ) : openTasks.length === 0 ? (
            <EmptyState
              title="No open marketplace tasks right now"
              description="When clients publish tasks, they will appear here ready for your proposal."
            />
          ) : (
            <div className="space-y-4">
              {openTasks.map((task) => {
                const proposed = alreadyProposedIds.has(task.id);
                const isOpenForm = selectedTaskId === task.id;
                return (
                  <div key={task.id} className="glass-card rounded-2xl p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#94A3B8]">
                          {task.category} · Deadline {formatDate(task.deadline)}
                        </p>
                        <h3 className="text-base font-semibold text-[#F8FAFC] mt-0.5">{task.title}</h3>
                      </div>
                      <p className="num-currency text-lg font-bold text-[#00D98B]">
                        {formatMoney(task.budget, task.currency)}
                      </p>
                    </div>
                    <p className="text-sm text-[#CBD5E1] leading-relaxed">{task.description}</p>
                    {task.instructions && (
                      <p className="text-xs text-[#94A3B8] border-l-2 border-[#38BDF8]/40 pl-3">
                        {task.instructions}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      {proposed ? (
                        <span className="text-xs font-semibold text-[#00D98B]">Proposal already submitted</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTaskId(isOpenForm ? null : task.id);
                            setProposedAmount(String(task.budget));
                          }}
                          className={primaryBtnClass}
                        >
                          <Send className="w-4 h-4" /> Submit Proposal
                        </button>
                      )}
                      {task.attachmentUrl && (
                        <a
                          href={task.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[#38BDF8] hover:underline"
                        >
                          View brief attachment
                        </a>
                      )}
                    </div>

                    {isOpenForm && (
                      <div className="pt-4 border-t border-white/[0.08] space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className={labelClass}>Your offer ({task.currency})</label>
                            <input
                              type="number"
                              min={1}
                              step="any"
                              value={proposedAmount}
                              onChange={(e) => setProposedAmount(e.target.value)}
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>Estimated delivery</label>
                            <input
                              value={estimatedDelivery}
                              onChange={(e) => setEstimatedDelivery(e.target.value)}
                              placeholder="e.g., 24 hours / 2 days"
                              className={inputClass}
                            />
                          </div>
                        </div>
                        <div>
                          <label className={labelClass}>Proposal message</label>
                          <textarea
                            rows={3}
                            value={coverMessage}
                            onChange={(e) => setCoverMessage(e.target.value)}
                            placeholder="Outline your relevant experience and delivery plan."
                            className={inputClass}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleSubmitProposal(task)}
                          className={primaryBtnClass}
                        >
                          {submitting ? 'Sending...' : 'Confirm & Send Proposal'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Assigned & Active Work */}
      {(activeTab === 'active' || activeTab === 'overview') && (
        <section className="space-y-4">
          <h2 className="tp-card-title text-[#F8FAFC]">My Assigned & Completed Work</h2>
          {assignedTasks.length === 0 ? (
            <EmptyState
              title="No assigned tasks yet"
              description="Submit proposals on open tasks. When a client accepts your offer, the task moves here for execution and delivery."
            />
          ) : (
            <div className="space-y-4">
              {assignedTasks.map((task) => {
                const canStart = task.status === 'assigned' || task.status === 'accepted';
                const canSubmit = task.status === 'in_progress' || task.status === 'correction_requested';
                return (
                  <div key={task.id} className="glass-card rounded-2xl p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-[#F8FAFC]">{task.title}</h3>
                        <p className={`text-xs font-semibold mt-1 ${getStatusColorClass(task.status)}`}>
                          {formatStatusLabel(task.status)}
                          {task.startedAt && ` · Started ${formatDateTime(task.startedAt)}`}
                          {task.reviewWindowEndsAt && ` · Review window until ${formatDateTime(task.reviewWindowEndsAt)}`}
                        </p>
                      </div>
                      <p className="num-currency text-base font-bold text-[#00D98B]">
                        {formatMoney(task.agreedAmount ?? task.budget, task.currency)}
                      </p>
                    </div>

                    {task.status === 'correction_requested' && task.correctionNotes && (
                      <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 text-xs text-amber-200">
                        <strong>Correction requested:</strong> {task.correctionNotes}
                      </div>
                    )}

                    {canStart && (
                      <button
                        type="button"
                        onClick={() => void handleStartTask(task)}
                        className={primaryBtnClass}
                      >
                        <Play className="w-4 h-4" /> Start Task Now
                      </button>
                    )}

                    {canSubmit && (
                      <div className="pt-3 border-t border-white/[0.08] space-y-3">
                        <textarea
                          rows={3}
                          value={submissionNotes[task.id] || ''}
                          onChange={(e) =>
                            setSubmissionNotes((prev) => ({ ...prev, [task.id]: e.target.value }))
                          }
                          placeholder="Describe your completed deliverable or revision changes..."
                          className={inputClass}
                        />
                        <label className="flex items-center gap-3 rounded-xl border border-dashed border-white/15 bg-[#070E1A] px-4 py-3 text-sm text-[#94A3B8] cursor-pointer">
                          <FileUp className="w-4 h-4 text-[#00D98B] shrink-0" />
                          <span className="truncate">
                            {submissionFiles[task.id]?.name || 'Attach deliverable file (optional)...'}
                          </span>
                          <input
                            type="file"
                            className="hidden"
                            onChange={(e) =>
                              setSubmissionFiles((prev) => ({
                                ...prev,
                                [task.id]: e.target.files?.[0] || null,
                              }))
                            }
                          />
                        </label>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleSubmitDeliverable(task)}
                          className={primaryBtnClass}
                        >
                          {submitting
                            ? 'Uploading...'
                            : task.status === 'correction_requested'
                            ? 'Resubmit Revised Work'
                            : 'Submit Completed Work'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* My Proposals */}
      {(activeTab === 'proposals' || activeTab === 'overview') && myProposals.length > 0 && (
        <section className="space-y-4">
          <h2 className="tp-card-title text-[#F8FAFC]">My Proposals</h2>
          <div className="glass-panel rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/[0.08] text-xs text-[#94A3B8]">
                <tr>
                  <th className="px-5 py-3">Task</th>
                  <th className="px-5 py-3">Offer</th>
                  <th className="px-5 py-3">ETA</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {myProposals.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3 font-medium text-[#F8FAFC]">{p.taskTitle}</td>
                    <td className="px-5 py-3 num-currency text-[#00D98B]">
                      {formatMoney(p.proposedAmount, p.currency)}
                    </td>
                    <td className="px-5 py-3 text-[#94A3B8]">{p.estimatedDelivery}</td>
                    <td className={`px-5 py-3 text-xs font-semibold ${getStatusColorClass(p.status)}`}>
                      {formatStatusLabel(p.status)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {p.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => void handleWithdrawProposal(p)}
                          className="text-xs text-rose-400 hover:underline cursor-pointer"
                        >
                          Withdraw
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
