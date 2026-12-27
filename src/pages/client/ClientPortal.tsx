import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { CheckCircle2, FileUp, MessageSquare, PlusCircle, XCircle } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import {
  MARKETPLACE_CATEGORIES,
  formatDate,
  formatDateTime,
  formatMoney,
  formatStatusLabel,
  getStatusColorClass,
} from '../../lib/constants';
import { MarketplaceTask, TaskProposal } from '../../lib/types';
import { uploadMarketplaceAttachment } from '../../lib/storageService';
import { makeId } from '../../lib/validators';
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

const LIFECYCLE_STEPS = [
  'open',
  'proposal_pending',
  'assigned',
  'in_progress',
  'submitted',
  'under_admin_review',
  'approved',
  'completed',
];

export function ClientPortal() {
  const { firebaseUser, userRecord, wallet } = useAuth();
  const { portalSettings, pushToast } = usePlatform();
  const { pathname } = useLocation();

  const activeTab: 'overview' | 'post' | 'tasks' | 'proposals' | 'work' =
    pathname.endsWith('/post-task')
      ? 'post'
      : pathname.endsWith('/tasks')
      ? 'tasks'
      : pathname.endsWith('/proposals')
      ? 'proposals'
      : pathname.endsWith('/work')
      ? 'work'
      : 'overview';

  const [tasks, setTasks] = useState<MarketplaceTask[]>([]);
  const [proposals, setProposals] = useState<TaskProposal[]>([]);
  const [loading, setLoading] = useState(true);

  // Post Task form
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(MARKETPLACE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [budget, setBudget] = useState('');
  const [currency, setCurrency] = useState('KES');
  const [deadline, setDeadline] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Review modal state
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [tSnap, pSnap] = await Promise.all([
        getDocs(query(collection(db, 'marketplaceTasks'), where('clientId', '==', firebaseUser.uid))),
        getDocs(query(collection(db, 'taskProposals'), where('clientId', '==', firebaseUser.uid))),
      ]);
      const loadedTasks = tSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<MarketplaceTask, 'id'>) }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const loadedProposals = pSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskProposal, 'id'>) }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setTasks(loadedTasks);
      setProposals(loadedProposals);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to load client tasks.', 'error');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePostTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !userRecord) return;
    const numericBudget = Number(budget);
    if (!title.trim() || !description.trim() || !Number.isFinite(numericBudget) || numericBudget <= 0) {
      pushToast('Enter a valid task title, description, and budget.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const taskId = makeId('task');
      let attachmentUrl = '';
      let attachmentName = '';
      if (attachmentFile) {
        const uploaded = await uploadMarketplaceAttachment('tasks', taskId, attachmentFile);
        attachmentUrl = uploaded.url;
        attachmentName = uploaded.name;
      }

      const now = new Date().toISOString();
      const newTask: Omit<MarketplaceTask, 'id'> = {
        title: title.trim(),
        category,
        description: description.trim(),
        instructions: instructions.trim(),
        budget: numericBudget,
        currency,
        deadline: deadline || undefined,
        attachmentUrl: attachmentUrl || undefined,
        attachmentName: attachmentName || undefined,
        clientId: firebaseUser.uid,
        clientName: userRecord.fullName,
        clientEmail: userRecord.email,
        status: 'open',
        proposalCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      const postedRef = await addDoc(collection(db, 'marketplaceTasks'), newTask);
      await logAuditEvent({
        action: 'marketplace_task_posted',
        targetType: 'marketplaceTasks',
        targetId: postedRef.id,
        details: `Client posted task "${title.trim()}" (${currency} ${numericBudget})`,
        actorRole: 'client',
      });
      void triggerAutomatedEmail({ eventType: 'task.posted_by_client', entityId: postedRef.id });
      setTitle('');
      setDescription('');
      setInstructions('');
      setBudget('');
      setDeadline('');
      setAttachmentFile(null);
      pushToast('Task published to the TASKPAY marketplace.', 'success');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to post task.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptProposal = async (proposal: TaskProposal) => {
    const targetTask = tasks.find((t) => t.id === proposal.taskId);
    if (!targetTask) return;
    try {
      const now = new Date().toISOString();
      const batch = writeBatch(db);
      batch.update(doc(db, 'taskProposals', proposal.id), {
        status: 'accepted',
        clientFeedback: feedbackMap[proposal.id] || 'Accepted for task execution.',
        updatedAt: now,
      });
      // Reject other pending proposals on the same task
      proposals
        .filter((p) => p.taskId === proposal.taskId && p.id !== proposal.id && p.status === 'pending')
        .forEach((other) => {
          batch.update(doc(db, 'taskProposals', other.id), {
            status: 'rejected',
            clientFeedback: 'Another proposal was selected for this task.',
            updatedAt: now,
          });
        });
      batch.update(doc(db, 'marketplaceTasks', proposal.taskId), {
        status: 'assigned',
        assignedWorkerId: proposal.workerId,
        assignedWorkerName: proposal.workerName,
        assignedWorkerEmail: proposal.workerEmail || '',
        acceptedProposalId: proposal.id,
        agreedAmount: proposal.proposedAmount,
        updatedAt: now,
      });
      await batch.commit();
      await logAuditEvent({
        action: 'proposal_accepted',
        targetType: 'marketplaceTasks',
        targetId: proposal.taskId,
        details: `Accepted proposal ${proposal.id} from ${proposal.workerName}`,
        actorRole: 'client',
      });
      void triggerAutomatedEmail({ eventType: 'task.proposal_accepted', entityId: proposal.taskId });
      pushToast(`Proposal accepted. ${proposal.workerName} is now assigned.`, 'success');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not accept proposal.', 'error');
    }
  };

  const handleRejectProposal = async (proposal: TaskProposal) => {
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'taskProposals', proposal.id), {
        status: 'rejected',
        clientFeedback: feedbackMap[proposal.id] || 'Thank you for applying.',
        updatedAt: now,
      });
      pushToast('Proposal rejected.', 'info');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not reject proposal.', 'error');
    }
  };

  const handleReviewDecision = async (task: MarketplaceTask, decision: 'approve' | 'correction') => {
    try {
      const now = new Date().toISOString();
      const note = (feedbackMap[task.id] || '').trim();
      if (decision === 'correction' && !note) {
        pushToast('Please write correction instructions before returning work.', 'error');
        return;
      }
      await updateDoc(doc(db, 'marketplaceTasks', task.id), {
        status: decision === 'approve' ? 'completed' : 'correction_requested',
        completedAt: decision === 'approve' ? now : task.completedAt || null,
        correctionNotes: decision === 'correction' ? note : task.correctionNotes || '',
        updatedAt: now,
      });
      await logAuditEvent({
        action: decision === 'approve' ? 'task_approved_completed' : 'task_correction_requested',
        targetType: 'marketplaceTasks',
        targetId: task.id,
        details: decision === 'approve' ? 'Client approved submitted work' : `Correction requested: ${note}`,
        actorRole: 'client',
      });
      void triggerAutomatedEmail({
        eventType: decision === 'approve' ? 'task.completed' : 'task.updated',
        entityId: task.id,
        discriminator: `${decision}_${now.slice(0, 16)}`,
      });
      pushToast(
        decision === 'approve' ? 'Work approved and marked Completed.' : 'Correction request sent to worker.',
        'success'
      );
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update task status.', 'error');
    }
  };

  const handleCancelTask = async (task: MarketplaceTask) => {
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'marketplaceTasks', task.id), {
        status: 'cancelled',
        cancellationReason: feedbackMap[task.id] || 'Cancelled by client.',
        updatedAt: now,
      });
      void triggerAutomatedEmail({ eventType: 'task.cancelled', entityId: task.id });
      pushToast('Task cancelled.', 'info');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not cancel task.', 'error');
    }
  };

  const pendingProposals = proposals.filter((p) => p.status === 'pending');
  const submittedTasks = tasks.filter((t) =>
    ['submitted', 'resubmitted', 'under_client_review', 'under_admin_review'].includes(t.status)
  );
  const activeTasks = tasks.filter((t) => ['assigned', 'accepted', 'in_progress', 'correction_requested'].includes(t.status));
  const completedTasks = tasks.filter((t) => ['approved', 'completed'].includes(t.status));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Client Workplace"
        subtitle="Post tasks, compare verified worker proposals, track progress, review deliverables, and manage communications via TASKPAY CONNECT."
        action={
          <div className="flex flex-wrap gap-3">
            <Link to="/client/post-task" className={primaryBtnClass}>
              <PlusCircle className="w-4 h-4" />
              Post New Task
            </Link>
            <Link to="/connect" className={secondaryBtnClass}>
              <MessageSquare className="w-4 h-4" />
              TASKPAY CONNECT
            </Link>
          </div>
        }
      />

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock label="Posted Tasks" value={tasks.length} accent="default" />
        <MetricBlock label="Pending Proposals" value={pendingProposals.length} accent="blue" />
        <MetricBlock label="Active / In Progress" value={activeTasks.length} accent="purple" />
        <MetricBlock
          label="Completed Tasks"
          value={completedTasks.length}
          hint={wallet ? `Wallet: ${formatMoney(wallet.availableBalance, wallet.currency)}` : undefined}
          accent="emerald"
        />
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3">
        {[
          { to: '/client', label: 'Overview', active: activeTab === 'overview' },
          { to: '/client/post-task', label: 'Post a Task', active: activeTab === 'post' },
          { to: '/client/tasks', label: `My Tasks (${tasks.length})`, active: activeTab === 'tasks' },
          { to: '/client/proposals', label: `Proposals (${pendingProposals.length})`, active: activeTab === 'proposals' },
          { to: '/client/work', label: `Review Work (${submittedTasks.length})`, active: activeTab === 'work' },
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

      {/* Post Task Form */}
      {(activeTab === 'post' || activeTab === 'overview') && (
        <section className="glass-panel rounded-2xl p-6 sm:p-8">
          <h2 className="tp-card-title text-[#F8FAFC] mb-1">Post a New Task</h2>
          <p className="text-sm text-[#94A3B8] mb-6">
            Specify deliverables, deadline, budget, and optional reference attachments. Review window: {portalSettings.adminReviewWindowMinutes || 90} minutes after submission.
          </p>
          <form onSubmit={handlePostTask} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Task title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Literature synthesis and APA formatting"
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>Category</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                  {MARKETPLACE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className={labelClass}>Description</label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the scope, expectations, and deliverables clearly."
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className={labelClass}>Additional instructions (optional)</label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Formatting rules, citation style, file format, or references."
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Budget</label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="1500"
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>Currency</label>
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputClass}>
                  <option value="KES">KES</option>
                  <option value="USD">USD</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Deadline</label>
                <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={inputClass} />
              </div>
            </div>

            <div>
              <label className={labelClass}>Attachment (optional, PDF/DOC/DOCX/JPG/PNG)</label>
              <label className="flex items-center gap-3 rounded-xl border border-dashed border-white/15 bg-[#070E1A] px-4 py-3 text-sm text-[#94A3B8] cursor-pointer hover:border-[#00D98B]/50">
                <FileUp className="w-4 h-4 text-[#00D98B] shrink-0" />
                <span className="truncate">{attachmentFile ? attachmentFile.name : 'Choose a file to attach...'}</span>
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <button type="submit" disabled={submitting} className={primaryBtnClass}>
              {submitting ? 'Publishing task...' : 'Publish Task to Marketplace'}
            </button>
          </form>
        </section>
      )}

      {/* Incoming Proposals */}
      {(activeTab === 'proposals' || activeTab === 'overview') && (
        <section className="space-y-4">
          <h2 className="tp-card-title text-[#F8FAFC]">Proposals Received</h2>
          {loading ? (
            <p className="text-sm text-[#94A3B8]">Loading proposals...</p>
          ) : proposals.length === 0 ? (
            <EmptyState
              title="No proposals yet"
              description="Once workers submit offers on your published tasks, you can inspect and accept or reject them here."
            />
          ) : (
            <div className="space-y-3">
              {proposals.map((p) => (
                <div key={p.id} className="glass-card rounded-2xl p-6 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#94A3B8]">{p.taskTitle}</p>
                      <h3 className="text-base font-semibold text-[#F8FAFC] mt-0.5">{p.workerName}</h3>
                      <p className={`text-xs font-medium mt-1 ${getStatusColorClass(p.status)}`}>
                        {formatStatusLabel(p.status)} · ETA: {p.estimatedDelivery}
                      </p>
                    </div>
                    <p className="num-currency text-lg font-bold text-[#00D98B]">
                      {formatMoney(p.proposedAmount, p.currency)}
                    </p>
                  </div>
                  <p className="text-sm text-[#CBD5E1] leading-relaxed">{p.coverMessage}</p>
                  {p.status === 'pending' && (
                    <div className="pt-3 border-t border-white/[0.08] flex flex-col sm:flex-row gap-3">
                      <input
                        value={feedbackMap[p.id] || ''}
                        onChange={(e) => setFeedbackMap((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        placeholder="Optional message / feedback to worker..."
                        className={`${inputClass} flex-1`}
                      />
                      <button
                        type="button"
                        onClick={() => void handleAcceptProposal(p)}
                        className={primaryBtnClass}
                      >
                        <CheckCircle2 className="w-4 h-4" /> Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRejectProposal(p)}
                        className={secondaryBtnClass}
                      >
                        <XCircle className="w-4 h-4" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Review Submitted Work */}
      {(activeTab === 'work' || activeTab === 'overview') && submittedTasks.length > 0 && (
        <section className="space-y-4">
          <h2 className="tp-card-title text-[#F8FAFC]">Work Awaiting Your Review</h2>
          <div className="space-y-3">
            {submittedTasks.map((t) => (
              <div key={t.id} className="glass-card rounded-2xl p-6 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[#F8FAFC]">{t.title}</h3>
                    <p className="text-xs text-[#94A3B8] mt-1">
                      Worker: {t.assignedWorkerName || '—'} · Submitted {formatDateTime(t.submittedAt)}
                    </p>
                  </div>
                  <span className={`text-xs font-semibold ${getStatusColorClass(t.status)}`}>
                    {formatStatusLabel(t.status)}
                  </span>
                </div>
                {t.submissionNotes && <p className="text-sm text-[#CBD5E1]">{t.submissionNotes}</p>}
                {t.submissionFileUrl && (
                  <a
                    href={t.submissionFileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-xs font-semibold text-[#38BDF8] hover:underline"
                  >
                    Download deliverable: {t.submissionFileName || 'Attached File'}
                  </a>
                )}
                <div className="pt-3 border-t border-white/[0.08] flex flex-col sm:flex-row gap-3">
                  <input
                    value={feedbackMap[t.id] || ''}
                    onChange={(e) => setFeedbackMap((prev) => ({ ...prev, [t.id]: e.target.value }))}
                    placeholder="Feedback or required correction instructions..."
                    className={`${inputClass} flex-1`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleReviewDecision(t, 'approve')}
                    className={primaryBtnClass}
                  >
                    Approve Work
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleReviewDecision(t, 'correction')}
                    className={secondaryBtnClass}
                  >
                    Request Correction
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* My Posted Tasks Table */}
      {(activeTab === 'tasks' || activeTab === 'overview') && (
        <section className="space-y-4">
          <h2 className="tp-card-title text-[#F8FAFC]">My Tasks</h2>
          {loading ? (
            <p className="text-sm text-[#94A3B8]">Loading tasks...</p>
          ) : tasks.length === 0 ? (
            <EmptyState
              title="You have not posted any tasks yet"
              description="Post your first task above to receive proposals from verified workers."
            />
          ) : (
            <div className="space-y-3">
              {tasks.map((t) => {
                const stepIdx = LIFECYCLE_STEPS.indexOf(t.status);
                return (
                  <div key={t.id} className="glass-card rounded-2xl p-6 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#94A3B8]">
                          {t.category} · Deadline {formatDate(t.deadline)}
                        </p>
                        <h3 className="text-base font-semibold text-[#F8FAFC] mt-0.5">{t.title}</h3>
                        <p className={`text-xs font-semibold mt-1 ${getStatusColorClass(t.status)}`}>
                          {formatStatusLabel(t.status)}
                          {t.assignedWorkerName && ` · Assigned to ${t.assignedWorkerName}`}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="num-currency text-base font-bold text-[#00D98B]">
                          {formatMoney(t.agreedAmount ?? t.budget, t.currency)}
                        </p>
                        <p className="text-xs text-[#94A3B8]">{t.proposalCount || 0} proposal(s)</p>
                      </div>
                    </div>

                    {stepIdx >= 0 && (
                      <div className="grid grid-cols-4 sm:grid-cols-8 gap-1 pt-2">
                        {LIFECYCLE_STEPS.map((st, idx) => (
                          <div
                            key={st}
                            className={`h-1.5 rounded-full ${
                              idx <= stepIdx ? 'bg-[#00D98B]' : 'bg-white/[0.08]'
                            }`}
                            title={formatStatusLabel(st)}
                          />
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-2 text-xs">
                      {t.attachmentUrl && (
                        <a
                          href={t.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#38BDF8] hover:underline"
                        >
                          Attachment: {t.attachmentName || 'File'}
                        </a>
                      )}
                      {['open', 'published', 'draft'].includes(t.status) && (
                        <button
                          type="button"
                          onClick={() => void handleCancelTask(t)}
                          className="text-rose-400 hover:underline cursor-pointer"
                        >
                          Cancel Task
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
