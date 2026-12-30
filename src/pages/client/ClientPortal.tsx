import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Download,
  FileUp,
  MessageSquare,
  PlusCircle,
  Search,
  Settings,
  Star,
  UserCheck,
  XCircle,
} from 'lucide-react';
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
import {
  MarketplaceReview,
  MarketplaceTask,
  TaskProposal,
  TaskSubmissionRecord,
  WalletTransaction,
} from '../../lib/types';
import { uploadMarketplaceAttachment } from '../../lib/storageService';
import { makeId } from '../../lib/validators';
import { logAuditEvent } from '../../lib/firestoreService';
import { triggerAutomatedEmail } from '../../lib/emailNotificationClient';
import { callAcceptProposalApi, callReviewWorkApi } from '../../lib/marketplaceClient';
import { JobLifecycleBar } from '../../components/workplace/JobLifecycleBar';
import { SubmissionHistoryList } from '../../components/workplace/SubmissionHistoryList';
import { MarketplaceReviewForm } from '../../components/workplace/MarketplaceReviewForm';
import {
  EmptyState,
  LoadingRows,
  MetricBlock,
  PageHeader,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
  dangerBtnClass,
} from '../../components/UIPrimitives';

type ClientTab =
  | 'overview'
  | 'post'
  | 'tasks'
  | 'proposals'
  | 'workers'
  | 'active'
  | 'work'
  | 'corrections'
  | 'approved'
  | 'payments'
  | 'reviews'
  | 'disputes'
  | 'settings';

function resolveClientTab(pathname: string): ClientTab {
  if (pathname.endsWith('/post-task')) return 'post';
  if (pathname.endsWith('/tasks')) return 'tasks';
  if (pathname.endsWith('/proposals')) return 'proposals';
  if (pathname.endsWith('/workers')) return 'workers';
  if (pathname.endsWith('/active')) return 'active';
  if (pathname.endsWith('/work')) return 'work';
  if (pathname.endsWith('/corrections')) return 'corrections';
  if (pathname.endsWith('/approved')) return 'approved';
  if (pathname.endsWith('/payments')) return 'payments';
  if (pathname.endsWith('/reviews')) return 'reviews';
  if (pathname.endsWith('/disputes')) return 'disputes';
  if (pathname.endsWith('/settings')) return 'settings';
  return 'overview';
}

export function ClientPortal() {
  const { firebaseUser, userRecord, wallet } = useAuth();
  const { portalSettings, pushToast } = usePlatform();
  const { pathname } = useLocation();
  const activeTab = resolveClientTab(pathname);

  const [tasks, setTasks] = useState<MarketplaceTask[]>([]);
  const [proposals, setProposals] = useState<TaskProposal[]>([]);
  const [submissions, setSubmissions] = useState<TaskSubmissionRecord[]>([]);
  const [reviews, setReviews] = useState<MarketplaceReview[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & search
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'newest' | 'budget_high' | 'deadline'>('newest');
  const [proposalFilter, setProposalFilter] = useState('all');

  // Post a Job form
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(MARKETPLACE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [skillsInput, setSkillsInput] = useState('');
  const [workersRequired, setWorkersRequired] = useState('1');
  const [budget, setBudget] = useState('');
  const [currency, setCurrency] = useState('KES');
  const [deadline, setDeadline] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Action feedback/dispute inputs per ID
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const uid = firebaseUser.uid;
      const [tSnap, pSnap, sSnap, rGivenSnap, rRecvSnap, txSnap] = await Promise.all([
        getDocs(query(collection(db, 'marketplaceTasks'), where('clientId', '==', uid))),
        getDocs(query(collection(db, 'taskProposals'), where('clientId', '==', uid))),
        getDocs(query(collection(db, 'taskSubmissions'), where('clientId', '==', uid))),
        getDocs(query(collection(db, 'marketplaceReviews'), where('reviewerId', '==', uid))),
        getDocs(query(collection(db, 'marketplaceReviews'), where('revieweeId', '==', uid))),
        getDocs(query(collection(db, 'walletTransactions'), where('studentId', '==', uid), limit(30))),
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

      const mergedReviews = new Map<string, MarketplaceReview>();
      for (const d of [...rGivenSnap.docs, ...rRecvSnap.docs]) {
        mergedReviews.set(d.id, { id: d.id, ...(d.data() as Omit<MarketplaceReview, 'id'>) });
      }
      setReviews(
        Array.from(mergedReviews.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );

      setTransactions(
        txSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<WalletTransaction, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to load client workplace records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const submissionsByTask = useMemo(() => {
    const map: Record<string, TaskSubmissionRecord[]> = {};
    for (const s of submissions) {
      if (!map[s.taskId]) map[s.taskId] = [];
      map[s.taskId].push(s);
    }
    return map;
  }, [submissions]);

  const openJobs = tasks.filter((t) => ['open', 'published', 'proposal_pending'].includes(t.status));
  const pendingProposals = proposals.filter((p) => p.status === 'pending' || p.status === 'under_review');
  const acceptedProposals = proposals.filter((p) => p.status === 'accepted');
  const assignedWorkers = tasks.filter((t) => Boolean(t.assignedWorkerId));
  const activeProjects = tasks.filter((t) => ['assigned', 'accepted', 'in_progress'].includes(t.status));
  const submittedWork = tasks.filter((t) =>
    ['submitted', 'resubmitted', 'under_client_review', 'under_admin_review'].includes(t.status)
  );
  const correctionJobs = tasks.filter((t) => t.status === 'correction_requested');
  const completedJobs = tasks.filter((t) => ['approved', 'completed'].includes(t.status));
  const disputedJobs = tasks.filter((t) => t.status === 'disputed');

  const handlePostTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !userRecord) return;
    const numericBudget = Number(budget);
    const numWorkers = Math.max(1, Math.min(50, Math.floor(Number(workersRequired) || 1)));
    if (title.trim().length < 4 || description.trim().length < 15) {
      pushToast('Provide a clear job title (4+ chars) and description (15+ chars).', 'error');
      return;
    }
    if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
      pushToast('Enter a valid positive budget amount.', 'error');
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

      const requiredSkills = skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);

      const now = new Date().toISOString();
      const newTask: Omit<MarketplaceTask, 'id'> = {
        title: title.trim(),
        category,
        description: description.trim(),
        instructions: instructions.trim(),
        ...(requiredSkills.length > 0 ? { requiredSkills } : {}),
        workersRequired: numWorkers,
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
        submissionVersion: 0,
        createdAt: now,
        updatedAt: now,
      };
      const postedRef = await addDoc(collection(db, 'marketplaceTasks'), newTask);
      await logAuditEvent({
        action: 'marketplace_task_posted',
        targetType: 'marketplaceTasks',
        targetId: postedRef.id,
        details: `Client posted job "${title.trim()}" (${currency} ${numericBudget})`,
        actorRole: 'client',
      });
      void triggerAutomatedEmail({ eventType: 'task.posted_by_client', entityId: postedRef.id });

      setTitle('');
      setDescription('');
      setInstructions('');
      setSkillsInput('');
      setWorkersRequired('1');
      setBudget('');
      setDeadline('');
      setAttachmentFile(null);
      pushToast('Job published and now visible to eligible workers.', 'success');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to publish job.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkProposalUnderReview = async (proposal: TaskProposal) => {
    setBusyId(proposal.id);
    try {
      await updateDoc(doc(db, 'taskProposals', proposal.id), {
        status: 'under_review',
        updatedAt: new Date().toISOString(),
      });
      pushToast('Proposal marked as Under Review.', 'info');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update proposal.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptProposal = async (proposal: TaskProposal) => {
    const targetTask = tasks.find((t) => t.id === proposal.taskId);
    if (!targetTask) return;
    setBusyId(proposal.id);
    const feedback = (feedbackMap[proposal.id] || '').trim();
    try {
      // Attempt atomic server-side transition first (also sends cross-user worker notifications)
      const apiRes = await callAcceptProposalApi({ proposalId: proposal.id, feedback });
      if (apiRes.ok) {
        void triggerAutomatedEmail({ eventType: 'task.proposal_accepted', entityId: proposal.taskId });
        pushToast(`Proposal accepted. ${proposal.workerName} has been assigned and notified.`, 'success');
        await loadData();
        return;
      }

      if (!apiRes.adminUnavailable) {
        pushToast(apiRes.error || 'Could not accept proposal.', 'error');
        return;
      }

      // Fallback when server-side Admin Firestore credentials are not configured in this environment
      const now = new Date().toISOString();
      const batch = writeBatch(db);
      batch.update(doc(db, 'taskProposals', proposal.id), {
        status: 'accepted',
        clientFeedback: feedback || 'Accepted for task execution.',
        updatedAt: now,
      });
      proposals
        .filter(
          (p) =>
            p.taskId === proposal.taskId &&
            p.id !== proposal.id &&
            (p.status === 'pending' || p.status === 'under_review')
        )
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
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectProposal = async (proposal: TaskProposal) => {
    setBusyId(proposal.id);
    try {
      await updateDoc(doc(db, 'taskProposals', proposal.id), {
        status: 'rejected',
        clientFeedback: (feedbackMap[proposal.id] || '').trim() || 'Thank you for applying.',
        updatedAt: new Date().toISOString(),
      });
      pushToast('Proposal rejected.', 'info');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not reject proposal.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewDecision = async (task: MarketplaceTask, decision: 'approve' | 'correction') => {
    const note = (feedbackMap[task.id] || '').trim();
    if (decision === 'correction' && !note) {
      pushToast('Enter clear correction instructions before returning work.', 'error');
      return;
    }
    const latestSub = (submissionsByTask[task.id] || [])[0];
    setBusyId(task.id);
    try {
      const apiRes = await callReviewWorkApi({
        taskId: task.id,
        decision,
        notes: note,
        submissionId: latestSub?.id,
      });

      if (apiRes.ok) {
        void triggerAutomatedEmail({
          eventType: decision === 'approve' ? 'task.completed' : 'task.updated',
          entityId: task.id,
          discriminator: `${decision}_${new Date().toISOString().slice(0, 16)}`,
        });
        pushToast(
          decision === 'approve'
            ? apiRes.rewardCredited && !apiRes.alreadyCredited
              ? `Work approved. Net earnings (${formatMoney(apiRes.workerNetAmount || 0, task.currency)}) credited server-side.`
              : 'Work approved and marked Completed.'
            : 'Correction request sent to worker.',
          'success'
        );
        setFeedbackMap((prev) => ({ ...prev, [task.id]: '' }));
        await loadData();
        return;
      }

      if (!apiRes.adminUnavailable) {
        pushToast(apiRes.error || 'Could not process review decision.', 'error');
        return;
      }

      // Fallback status update only (NEVER credits a wallet from the browser)
      const now = new Date().toISOString();
      const batch = writeBatch(db);
      batch.update(doc(db, 'marketplaceTasks', task.id), {
        status: decision === 'approve' ? 'completed' : 'correction_requested',
        ...(decision === 'approve' ? { completedAt: now } : { correctionNotes: note }),
        updatedAt: now,
      });
      if (latestSub) {
        batch.update(doc(db, 'taskSubmissions', latestSub.id), {
          status: decision === 'approve' ? 'approved' : 'correction_requested',
          reviewerFeedback: note || (decision === 'approve' ? 'Approved by client.' : ''),
          reviewedBy: firebaseUser?.uid || '',
          reviewedAt: now,
          updatedAt: now,
        });
      }
      await batch.commit();
      await logAuditEvent({
        action: decision === 'approve' ? 'task_approved_completed' : 'task_correction_requested',
        targetType: 'marketplaceTasks',
        targetId: task.id,
        details:
          decision === 'approve'
            ? 'Client approved submitted work (server wallet payout requires Admin Firestore credentials)'
            : `Correction requested: ${note}`,
        actorRole: 'client',
      });
      void triggerAutomatedEmail({
        eventType: decision === 'approve' ? 'task.completed' : 'task.updated',
        entityId: task.id,
        discriminator: `${decision}_${now.slice(0, 16)}`,
      });
      pushToast(
        decision === 'approve'
          ? 'Work marked Completed. Worker earnings release requires server-side finance verification.'
          : 'Correction request recorded for the worker.',
        'success'
      );
      setFeedbackMap((prev) => ({ ...prev, [task.id]: '' }));
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update task status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRaiseDispute = async (task: MarketplaceTask) => {
    const reason = (feedbackMap[task.id] || '').trim();
    if (reason.length < 10) {
      pushToast('Please explain the dispute clearly (at least 10 characters).', 'error');
      return;
    }
    setBusyId(task.id);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'marketplaceTasks', task.id), {
        status: 'disputed',
        disputeReason: reason,
        disputedBy: firebaseUser?.uid || '',
        disputedAt: now,
        updatedAt: now,
      });
      await logAuditEvent({
        action: 'marketplace_dispute_raised',
        targetType: 'marketplaceTasks',
        targetId: task.id,
        details: `Client raised dispute: ${reason}`,
        actorRole: 'client',
      });
      pushToast('Dispute submitted for administrator review.', 'info');
      setFeedbackMap((prev) => ({ ...prev, [task.id]: '' }));
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not raise dispute.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelTask = async (task: MarketplaceTask) => {
    setBusyId(task.id);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'marketplaceTasks', task.id), {
        status: 'cancelled',
        cancellationReason: (feedbackMap[task.id] || '').trim() || 'Cancelled by client.',
        updatedAt: now,
      });
      void triggerAutomatedEmail({ eventType: 'task.cancelled', entityId: task.id });
      pushToast('Job cancelled.', 'info');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not cancel job.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filteredTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          (t.assignedWorkerName || '').toLowerCase().includes(q) ||
          (t.requiredSkills || []).some((s) => s.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'budget_high') return (b.agreedAmount ?? b.budget) - (a.agreedAmount ?? a.budget);
        if (sortBy === 'deadline') return (a.deadline || '9999').localeCompare(b.deadline || '9999');
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [tasks, statusFilter, search, sortBy]);

  const filteredProposals = useMemo(() => {
    return proposals.filter((p) => proposalFilter === 'all' || p.status === proposalFilter);
  }, [proposals, proposalFilter]);

  const totalCompletedValue = completedJobs.reduce((sum, t) => sum + (t.agreedAmount ?? t.budget ?? 0), 0);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Client Workplace"
        subtitle="Post jobs, compare worker proposals, monitor active projects, inspect versioned deliverables, and manage payments securely."
        action={
          <div className="flex flex-wrap gap-2.5">
            <Link to="/client/post-task" className={primaryBtnClass}>
              <PlusCircle className="w-4 h-4" />
              Post a Job
            </Link>
            <Link to="/connect" className={secondaryBtnClass}>
              <MessageSquare className="w-4 h-4" />
              Messages
            </Link>
          </div>
        }
      />

      {/* Live Firebase KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock
          label="Total Jobs Posted"
          value={loading ? '—' : tasks.length}
          hint={`${openJobs.length} open`}
          accent="default"
        />
        <MetricBlock
          label="Proposals Received"
          value={loading ? '—' : proposals.length}
          hint={`${pendingProposals.length} pending · ${acceptedProposals.length} accepted`}
          accent="blue"
        />
        <MetricBlock
          label="Active Projects"
          value={loading ? '—' : activeProjects.length}
          hint={`${submittedWork.length} awaiting review`}
          accent="purple"
        />
        <MetricBlock
          label="Completed Projects"
          value={loading ? '—' : completedJobs.length}
          hint={wallet ? `Wallet: ${formatMoney(wallet.availableBalance, wallet.currency)}` : 'No wallet yet'}
          accent="emerald"
        />
      </div>

      {/* Overview quick action hub */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#F8FAFC]">Recent Jobs & Progress</h2>
              <Link to="/client/tasks" className="text-xs font-medium text-[#38BDF8] hover:underline whitespace-nowrap">
                View all ({tasks.length})
              </Link>
            </div>
            {loading ? (
              <LoadingRows rows={3} />
            ) : tasks.length === 0 ? (
              <EmptyState
                title="No jobs posted yet"
                description="Publish your first job brief to start receiving proposals from verified workers."
                action={
                  <Link to="/client/post-task" className={primaryBtnClass}>
                    Post Your First Job
                  </Link>
                }
              />
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {tasks.slice(0, 5).map((t) => (
                  <div key={t.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F8FAFC] truncate">{t.title}</p>
                        <p className="text-xs text-[#94A3B8] mt-0.5">
                          {t.category}
                          <span aria-hidden="true"> · </span>
                          <span className={getStatusColorClass(t.status)}>{formatStatusLabel(t.status)}</span>
                          {t.assignedWorkerName ? ` · ${t.assignedWorkerName}` : ` · ${t.proposalCount || 0} proposal(s)`}
                        </p>
                      </div>
                      <p className="num-currency text-sm font-bold text-[#00D98B] shrink-0">
                        {formatMoney(t.agreedAmount ?? t.budget, t.currency)}
                      </p>
                    </div>
                    <JobLifecycleBar status={t.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#F8FAFC]">Action Queue</h2>
            <div className="divide-y divide-white/[0.06] text-sm">
              {[
                { label: 'Proposals to review', count: pendingProposals.length, to: '/client/proposals', color: 'text-[#38BDF8]' },
                { label: 'Submitted deliverables', count: submittedWork.length, to: '/client/work', color: 'text-[#00D98B]' },
                { label: 'Corrections in progress', count: correctionJobs.length, to: '/client/corrections', color: 'text-amber-400' },
                { label: 'Open disputes', count: disputedJobs.length, to: '/client/disputes', color: 'text-rose-400' },
                { label: 'Selected workers', count: assignedWorkers.length, to: '/client/workers', color: 'text-[#C4B5FD]' },
              ].map((row) => (
                <Link
                  key={row.to}
                  to={row.to}
                  className="flex items-center justify-between gap-3 py-3 hover:text-[#00D98B] transition-colors"
                >
                  <span className="text-[#CBD5E1]">{row.label}</span>
                  <span className={`font-mono font-semibold tabular-nums flex items-center gap-1.5 ${row.color}`}>
                    {row.count}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </Link>
              ))}
            </div>
            <div className="pt-3 border-t border-white/[0.08]">
              <p className="text-xs text-[#94A3B8]">
                Standard review window: <span className="text-[#F8FAFC] font-mono tabular-nums">{portalSettings.adminReviewWindowMinutes || 90} min</span>
              </p>
              <p className="text-xs text-[#94A3B8] mt-1">
                Platform commission: <span className="text-[#F8FAFC] font-mono tabular-nums">{portalSettings.platformCommissionPercent ?? 10}%</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Post a Job */}
      {activeTab === 'post' && (
        <section className="glass-panel rounded-2xl p-6 sm:p-8">
          <h2 className="text-lg font-bold text-[#F8FAFC] mb-1">Post a New Job</h2>
          <p className="text-sm text-[#94A3B8] mb-6">
            Describe the required deliverables, skills, budget, and deadline. Once published, eligible workers can submit proposals immediately.
          </p>
          <form onSubmit={handlePostTask} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Job title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Financial spreadsheet analysis & executive summary"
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
              <label className={labelClass}>Detailed description</label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Outline the scope of work, quality expectations, and deliverables."
                className={inputClass}
                required
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Required skills (comma-separated)</label>
                <input
                  value={skillsInput}
                  onChange={(e) => setSkillsInput(e.target.value)}
                  placeholder="e.g., Excel, APA Formatting, Research, Editing"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Workers required</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={workersRequired}
                  onChange={(e) => setWorkersRequired(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Special instructions (optional)</label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Formatting requirements, citation rules, delivery file format, or milestones."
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
                  placeholder="2500"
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
              <label className={labelClass}>Supporting attachment (PDF, DOC, DOCX, XLS, XLSX, ZIP, JPG, PNG, WebP · max 15 MB)</label>
              <label className="flex items-center gap-3 rounded-xl border border-dashed border-white/15 bg-[#070E1A] px-4 py-3 text-sm text-[#94A3B8] cursor-pointer hover:border-[#00D98B]/50 transition-colors">
                <FileUp className="w-4 h-4 text-[#00D98B] shrink-0" />
                <span className="truncate">{attachmentFile ? attachmentFile.name : 'Choose reference file to attach...'}</span>
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button type="submit" disabled={submitting} className={primaryBtnClass}>
                {submitting ? 'Publishing job...' : 'Publish Job to Workplace'}
              </button>
              <Link to="/client/tasks" className={secondaryBtnClass}>Cancel</Link>
            </div>
          </form>
        </section>
      )}

      {/* My Posted Jobs */}
      {activeTab === 'tasks' && (
        <section className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by job title, category, skill, or worker..."
                className={`${inputClass} pl-10`}
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputClass} md:w-48`}>
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="proposal_pending">Proposals Pending</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="submitted">Submitted</option>
              <option value="correction_requested">Correction Requested</option>
              <option value="resubmitted">Resubmitted</option>
              <option value="completed">Completed</option>
              <option value="disputed">Disputed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'newest' | 'budget_high' | 'deadline')} className={`${inputClass} md:w-44`}>
              <option value="newest">Newest first</option>
              <option value="budget_high">Highest budget</option>
              <option value="deadline">Earliest deadline</option>
            </select>
          </div>

          {loading ? (
            <LoadingRows rows={4} />
          ) : filteredTasks.length === 0 ? (
            <EmptyState
              title="No posted jobs match"
              description="Post a job or adjust your search and status filters."
              action={
                <Link to="/client/post-task" className={primaryBtnClass}>Post a Job</Link>
              }
            />
          ) : (
            <div className="space-y-4">
              {filteredTasks.map((t) => (
                <article key={t.id} className="glass-card rounded-2xl p-6 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-[#94A3B8]">
                        {t.category}
                        <span aria-hidden="true"> · </span>
                        Deadline {formatDate(t.deadline)}
                        {t.workersRequired && t.workersRequired > 1 ? ` · ${t.workersRequired} workers needed` : ''}
                      </p>
                      <h3 className="text-base font-semibold text-[#F8FAFC] mt-0.5">{t.title}</h3>
                      <p className="text-xs mt-1 text-[#94A3B8]">
                        <span className={`font-semibold ${getStatusColorClass(t.status)}`}>{formatStatusLabel(t.status)}</span>
                        <span aria-hidden="true"> · </span>
                        {t.proposalCount || 0} proposal(s)
                        {t.assignedWorkerName ? ` · Assigned to ${t.assignedWorkerName}` : ''}
                      </p>
                    </div>
                    <p className="num-currency text-lg font-bold text-[#00D98B] shrink-0">
                      {formatMoney(t.agreedAmount ?? t.budget, t.currency)}
                    </p>
                  </div>

                  {t.requiredSkills && t.requiredSkills.length > 0 && (
                    <p className="text-xs text-[#94A3B8]">
                      Skills: <span className="text-[#CBD5E1]">{t.requiredSkills.join(' · ')}</span>
                    </p>
                  )}

                  <JobLifecycleBar status={t.status} />

                  <div className="flex flex-wrap items-center gap-4 pt-2 text-xs">
                    {t.attachmentUrl && (
                      <a
                        href={t.attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#38BDF8] hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Brief: {t.attachmentName || 'Attachment'}
                      </a>
                    )}
                    {['open', 'published', 'draft', 'proposal_pending'].includes(t.status) && (
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => void handleCancelTask(t)}
                        className="text-rose-400 hover:underline cursor-pointer"
                      >
                        Cancel Job
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Proposals Received */}
      {activeTab === 'proposals' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#F8FAFC]">Proposals Received</h2>
            <div className="flex flex-wrap gap-1 p-1 bg-[#0D1726] border border-white/[0.08] rounded-xl">
              {['all', 'pending', 'under_review', 'accepted', 'rejected'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setProposalFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    proposalFilter === st ? 'bg-[#00D98B]/15 text-[#00D98B]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {st === 'all' ? 'All' : formatStatusLabel(st)}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <LoadingRows rows={3} />
          ) : filteredProposals.length === 0 ? (
            <EmptyState
              title="No proposals in this view"
              description="Worker proposals on your published jobs will appear here with proposed price, ETA, and cover message."
            />
          ) : (
            <div className="space-y-4">
              {filteredProposals.map((p) => {
                const actionable = p.status === 'pending' || p.status === 'under_review';
                return (
                  <article key={p.id} className="glass-card rounded-2xl p-6 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#94A3B8]">{p.taskTitle}</p>
                        <h3 className="text-base font-semibold text-[#F8FAFC] mt-0.5">{p.workerName}</h3>
                        <p className="text-xs text-[#94A3B8] mt-1">
                          <span className={`font-semibold ${getStatusColorClass(p.status)}`}>{formatStatusLabel(p.status)}</span>
                          <span aria-hidden="true"> · </span>
                          ETA: {p.estimatedDelivery}
                          <span aria-hidden="true"> · </span>
                          Sent {formatDateTime(p.createdAt)}
                        </p>
                      </div>
                      <p className="num-currency text-lg font-bold text-[#00D98B] shrink-0">
                        {formatMoney(p.proposedAmount, p.currency)}
                      </p>
                    </div>
                    <p className="text-sm text-[#CBD5E1] leading-relaxed">{p.coverMessage}</p>
                    {p.clientFeedback && !actionable && (
                      <p className="text-xs text-[#94A3B8]">Your note: {p.clientFeedback}</p>
                    )}
                    {actionable && (
                      <div className="pt-3 border-t border-white/[0.08] flex flex-col lg:flex-row gap-3">
                        <input
                          value={feedbackMap[p.id] || ''}
                          onChange={(e) => setFeedbackMap((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          placeholder="Optional message / onboarding note for worker..."
                          className={`${inputClass} flex-1`}
                        />
                        <div className="flex flex-wrap gap-2">
                          {p.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => void handleMarkProposalUnderReview(p)}
                              className={secondaryBtnClass}
                            >
                              Under Review
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => void handleAcceptProposal(p)}
                            className={primaryBtnClass}
                          >
                            <CheckCircle2 className="w-4 h-4" /> Accept & Assign
                          </button>
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => void handleRejectProposal(p)}
                            className={dangerBtnClass}
                          >
                            <XCircle className="w-4 h-4" /> Reject
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Selected Workers */}
      {activeTab === 'workers' && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[#F8FAFC]">Selected Workers</h2>
          {loading ? (
            <LoadingRows rows={3} />
          ) : assignedWorkers.length === 0 ? (
            <EmptyState
              title="No workers assigned yet"
              description="Accept a proposal to assign a verified worker and start project collaboration."
              action={<Link to="/client/proposals" className={primaryBtnClass}>Review Proposals</Link>}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {assignedWorkers.map((t) => (
                <div key={t.id} className="glass-card rounded-2xl p-6 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#94A3B8]">{t.title}</p>
                      <h3 className="text-base font-semibold text-[#F8FAFC] flex items-center gap-2 mt-0.5">
                        <UserCheck className="w-4 h-4 text-[#00D98B] shrink-0" />
                        <span>{t.assignedWorkerName || 'Assigned Worker'}</span>
                      </h3>
                      <p className="text-xs text-[#94A3B8] mt-1">
                        <span className={`font-semibold ${getStatusColorClass(t.status)}`}>{formatStatusLabel(t.status)}</span>
                        <span aria-hidden="true"> · </span>
                        Deadline {formatDate(t.deadline)}
                      </p>
                    </div>
                    <p className="num-currency text-base font-bold text-[#00D98B]">
                      {formatMoney(t.agreedAmount ?? t.budget, t.currency)}
                    </p>
                  </div>
                  <Link to="/connect" className={`${secondaryBtnClass} text-xs`}>
                    <MessageSquare className="w-3.5 h-3.5" /> Message Worker
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Active Projects / Submitted Work / Corrections / Approved Work */}
      {(activeTab === 'active' || activeTab === 'work' || activeTab === 'corrections' || activeTab === 'approved') && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[#F8FAFC]">
            {activeTab === 'active'
              ? 'Active Projects'
              : activeTab === 'work'
              ? 'Submitted Work Awaiting Review'
              : activeTab === 'corrections'
              ? 'Corrections Requested'
              : 'Approved & Completed Work'}
          </h2>
          {(() => {
            const list =
              activeTab === 'active'
                ? activeProjects
                : activeTab === 'work'
                ? submittedWork
                : activeTab === 'corrections'
                ? correctionJobs
                : completedJobs;
            if (loading) return <LoadingRows rows={3} />;
            if (list.length === 0) {
              return (
                <EmptyState
                  title="No jobs in this stage"
                  description="As projects move through assignment, execution, review, and completion, records appear here in real time."
                />
              );
            }
            return (
              <div className="space-y-4">
                {list.map((t) => {
                  const taskSubs = submissionsByTask[t.id] || [];
                  const canReview = ['submitted', 'resubmitted', 'under_client_review', 'under_admin_review'].includes(t.status);
                  const canDispute = ['assigned', 'in_progress', 'submitted', 'resubmitted', 'correction_requested'].includes(t.status);
                  const canReviewWorker = ['approved', 'completed'].includes(t.status) && !t.clientReviewId;
                  return (
                    <article key={t.id} className="glass-card rounded-2xl p-6 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-semibold text-[#F8FAFC]">{t.title}</h3>
                          <p className="text-xs text-[#94A3B8] mt-1">
                            Worker: {t.assignedWorkerName || '—'}
                            <span aria-hidden="true"> · </span>
                            <span className={`font-semibold ${getStatusColorClass(t.status)}`}>{formatStatusLabel(t.status)}</span>
                            <span aria-hidden="true"> · </span>
                            Updated {formatDateTime(t.updatedAt || t.createdAt)}
                          </p>
                        </div>
                        <p className="num-currency text-lg font-bold text-[#00D98B] shrink-0">
                          {formatMoney(t.agreedAmount ?? t.budget, t.currency)}
                        </p>
                      </div>

                      <JobLifecycleBar status={t.status} />

                      {t.correctionNotes && activeTab === 'corrections' && (
                        <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 text-xs text-amber-200">
                          Correction instructions: {t.correctionNotes}
                        </div>
                      )}

                      {t.submissionNotes && (
                        <p className="text-sm text-[#CBD5E1] leading-relaxed">{t.submissionNotes}</p>
                      )}

                      {t.submissionFileUrl && (
                        <a
                          href={t.submissionFileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#38BDF8] hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Latest deliverable: {t.submissionFileName || 'Attached File'}
                        </a>
                      )}

                      <SubmissionHistoryList submissions={taskSubs} />

                      {(canReview || canDispute) && (
                        <div className="pt-3 border-t border-white/[0.08] flex flex-col lg:flex-row gap-3">
                          <input
                            value={feedbackMap[t.id] || ''}
                            onChange={(e) => setFeedbackMap((prev) => ({ ...prev, [t.id]: e.target.value }))}
                            placeholder={canReview ? 'Approval feedback, correction instructions, or dispute reason...' : 'Enter dispute reason if an issue arises...'}
                            className={`${inputClass} flex-1`}
                          />
                          <div className="flex flex-wrap gap-2">
                            {canReview && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === t.id}
                                  onClick={() => void handleReviewDecision(t, 'approve')}
                                  className={primaryBtnClass}
                                >
                                  <CheckCircle2 className="w-4 h-4" /> Approve Work
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === t.id}
                                  onClick={() => void handleReviewDecision(t, 'correction')}
                                  className={secondaryBtnClass}
                                >
                                  Request Correction
                                </button>
                              </>
                            )}
                            {canDispute && (
                              <button
                                type="button"
                                disabled={busyId === t.id}
                                onClick={() => void handleRaiseDispute(t)}
                                className={dangerBtnClass}
                              >
                                <AlertTriangle className="w-4 h-4" /> Dispute
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {canReviewWorker && firebaseUser && userRecord && (
                        <MarketplaceReviewForm
                          task={t}
                          reviewerId={firebaseUser.uid}
                          reviewerName={userRecord.fullName}
                          reviewerRole="client"
                          onSubmitted={() => {
                            pushToast('Review submitted. Thank you!', 'success');
                            void loadData();
                          }}
                          onError={(msg) => pushToast(msg, 'error')}
                        />
                      )}
                      {t.clientReviewId && (
                        <p className="text-xs text-[#00D98B] flex items-center gap-1.5">
                          <Star className="w-3.5 h-3.5 fill-[#00D98B]" /> Review submitted for this job.
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            );
          })()}
        </section>
      )}

      {/* Payments */}
      {activeTab === 'payments' && (
        <section className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricBlock
              label="Available Wallet Balance"
              value={wallet ? formatMoney(wallet.availableBalance, wallet.currency) : '—'}
              accent="emerald"
            />
            <MetricBlock
              label="Pending Balance"
              value={wallet ? formatMoney(wallet.pendingBalance || 0, wallet.currency) : '—'}
              accent="blue"
            />
            <MetricBlock
              label="Completed Jobs Value"
              value={formatMoney(totalCompletedValue, currency)}
              hint={`${completedJobs.length} completed job(s)`}
              accent="purple"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to="/dashboard/wallet" className={primaryBtnClass}>
              <CreditCard className="w-4 h-4" /> Open Full Wallet & Deposit
            </Link>
            <Link to="/dashboard/withdrawals" className={secondaryBtnClass}>
              Withdrawal History
            </Link>
          </div>

          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08]">
              <h2 className="text-base font-bold text-[#F8FAFC]">Recent Verified Ledger Transactions</h2>
            </div>
            {loading ? (
              <div className="p-6"><LoadingRows rows={3} /></div>
            ) : transactions.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No wallet transactions yet"
                  description="Verified deposits, completed job payouts, and refunds will appear here once processed server-side."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/[0.08] text-xs text-[#94A3B8]">
                    <tr>
                      <th className="px-6 py-3">Description</th>
                      <th className="px-6 py-3">Reference</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3 text-right">Amount</th>
                      <th className="px-6 py-3 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {transactions.map((tx) => (
                      <tr key={tx.transactionId}>
                        <td className="px-6 py-3 text-[#F8FAFC]">{tx.description}</td>
                        <td className="px-6 py-3 font-mono text-xs text-[#94A3B8]">{tx.reference}</td>
                        <td className={`px-6 py-3 text-xs font-semibold ${getStatusColorClass(tx.status)}`}>
                          {formatStatusLabel(tx.status)}
                        </td>
                        <td className="px-6 py-3 text-right num-currency font-semibold text-[#00D98B]">
                          {formatMoney(tx.amount, tx.currency)}
                        </td>
                        <td className="px-6 py-3 text-right text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
                          {formatDate(tx.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Reviews */}
      {activeTab === 'reviews' && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[#F8FAFC]">Job Reviews</h2>
          {loading ? (
            <LoadingRows rows={3} />
          ) : reviews.length === 0 ? (
            <EmptyState
              title="No workplace reviews yet"
              description="Once a job is approved and completed, both you and the assigned worker can leave verified ratings."
              action={<Link to="/client/approved" className={primaryBtnClass}>View Completed Jobs</Link>}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {reviews.map((r) => (
                <article key={r.id} className="glass-card rounded-2xl p-6 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-[#94A3B8]">{r.taskTitle}</p>
                      <h3 className="text-sm font-semibold text-[#F8FAFC] mt-0.5">
                        {r.reviewerId === firebaseUser?.uid ? `You reviewed ${r.revieweeName}` : `${r.reviewerName} reviewed you`}
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#00D98B]">
                      <Star className="w-3.5 h-3.5 fill-[#00D98B]" /> {r.rating}/5
                    </span>
                  </div>
                  <p className="text-sm text-[#CBD5E1] leading-relaxed">{r.comment}</p>
                  <p className="text-xs text-[#64748B] tabular-nums">{formatDateTime(r.createdAt)}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Disputes */}
      {activeTab === 'disputes' && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[#F8FAFC]">Disputes</h2>
          {loading ? (
            <LoadingRows rows={2} />
          ) : disputedJobs.length === 0 ? (
            <EmptyState
              title="No open disputes"
              description="If a deliverable does not match the agreed scope after corrections, you can raise a dispute from Active Projects or Submitted Work."
            />
          ) : (
            <div className="space-y-4">
              {disputedJobs.map((t) => (
                <article key={t.id} className="glass-card rounded-2xl p-6 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-[#F8FAFC]">{t.title}</h3>
                      <p className="text-xs text-rose-300 mt-1">
                        Disputed {formatDateTime(t.disputedAt || t.updatedAt)} · Worker: {t.assignedWorkerName || '—'}
                      </p>
                    </div>
                    <p className="num-currency text-base font-bold text-[#00D98B]">
                      {formatMoney(t.agreedAmount ?? t.budget, t.currency)}
                    </p>
                  </div>
                  <p className="text-sm text-[#CBD5E1]">{t.disputeReason || 'Awaiting admin review.'}</p>
                  {t.adminNotes && (
                    <p className="text-xs text-[#38BDF8]">Administrator note: {t.adminNotes}</p>
                  )}
                  <Link to="/connect" className={`${secondaryBtnClass} text-xs`}>
                    <MessageSquare className="w-3.5 h-3.5" /> Open Support Messages
                  </Link>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Workplace Settings */}
      {activeTab === 'settings' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="glass-card rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#00D98B]" /> Account & Security
            </h2>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              Manage your profile information, email notifications, password security, and account preferences.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <Link to="/dashboard/profile" className={primaryBtnClass}>Edit Profile</Link>
              <Link to="/dashboard/security" className={secondaryBtnClass}>Security & Verification</Link>
              <Link to="/dashboard/settings" className={secondaryBtnClass}>Email Preferences</Link>
            </div>
          </div>
          <div className="glass-card rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-bold text-[#F8FAFC]">Marketplace Policy Summary</h2>
            <div className="space-y-2 text-sm text-[#94A3B8]">
              <p>Review window after delivery: <span className="text-[#F8FAFC] font-mono tabular-nums">{portalSettings.adminReviewWindowMinutes || 90} minutes</span></p>
              <p>Platform service commission: <span className="text-[#F8FAFC] font-mono tabular-nums">{portalSettings.platformCommissionPercent ?? 10}%</span></p>
              <p>Withdrawal fee: <span className="text-[#F8FAFC] font-mono tabular-nums">{portalSettings.withdrawalChargePercent ?? 25}%</span></p>
              <p>Account status: <span className={getStatusColorClass(userRecord?.accountStatus)}>{formatStatusLabel(userRecord?.accountStatus)}</span></p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
