import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  collection,
  doc,
  getDocs,
  increment,
  limit,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Download,
  FileUp,
  MessageSquare,
  Play,
  Search,
  Send,
  Star,
  Wallet,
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
import { logAuditEvent } from '../../lib/firestoreService';
import { triggerAutomatedEmail } from '../../lib/emailNotificationClient';
import { makeId } from '../../lib/validators';
import { JobLifecycleBar } from '../../components/workplace/JobLifecycleBar';
import { SubmissionHistoryList } from '../../components/workplace/SubmissionHistoryList';
import { MarketplaceReviewForm } from '../../components/workplace/MarketplaceReviewForm';
import {
  EmptyState,
  LoadingRows,
  MetricBlock,
  PageHeader,
  dangerBtnClass,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

type WorkerTab =
  | 'overview'
  | 'browse'
  | 'proposals'
  | 'accepted'
  | 'to-start'
  | 'active'
  | 'submit'
  | 'corrections'
  | 'completed'
  | 'earnings'
  | 'wallet'
  | 'withdrawals';

function resolveWorkerTab(pathname: string): WorkerTab {
  if (pathname.endsWith('/browse')) return 'browse';
  if (pathname.endsWith('/proposals')) return 'proposals';
  if (pathname.endsWith('/accepted')) return 'accepted';
  if (pathname.endsWith('/to-start')) return 'to-start';
  if (pathname.endsWith('/active')) return 'active';
  if (pathname.endsWith('/submit')) return 'submit';
  if (pathname.endsWith('/corrections')) return 'corrections';
  if (pathname.endsWith('/completed')) return 'completed';
  if (pathname.endsWith('/earnings')) return 'earnings';
  if (pathname.endsWith('/wallet')) return 'wallet';
  if (pathname.endsWith('/withdrawals')) return 'withdrawals';
  return 'overview';
}

export function WorkerPortal() {
  const { firebaseUser, userRecord, wallet } = useAuth();
  const { portalSettings, pushToast } = usePlatform();
  const { pathname } = useLocation();
  const activeTab = resolveWorkerTab(pathname);

  const [openTasks, setOpenTasks] = useState<MarketplaceTask[]>([]);
  const [assignedTasks, setAssignedTasks] = useState<MarketplaceTask[]>([]);
  const [myProposals, setMyProposals] = useState<TaskProposal[]>([]);
  const [submissions, setSubmissions] = useState<TaskSubmissionRecord[]>([]);
  const [reviews, setReviews] = useState<MarketplaceReview[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  // Browse filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'newest' | 'budget_high' | 'budget_low' | 'deadline'>('newest');
  const [proposalFilter, setProposalFilter] = useState('all');

  // Proposal composer
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [proposedAmount, setProposedAmount] = useState('');
  const [estimatedDelivery, setEstimatedDelivery] = useState('2 days');
  const [coverMessage, setCoverMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Deliverable submission & dispute state per task
  const [submissionNotes, setSubmissionNotes] = useState<Record<string, string>>({});
  const [submissionFiles, setSubmissionFiles] = useState<Record<string, File | null>>({});
  const [disputeNotes, setDisputeNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const uid = firebaseUser.uid;
      const [openSnap, assignedSnap, propSnap, subSnap, revGivenSnap, revRecvSnap, txSnap] = await Promise.all([
        getDocs(query(collection(db, 'marketplaceTasks'), where('status', 'in', ['open', 'published', 'proposal_pending']))),
        getDocs(query(collection(db, 'marketplaceTasks'), where('assignedWorkerId', '==', uid))),
        getDocs(query(collection(db, 'taskProposals'), where('workerId', '==', uid))),
        getDocs(query(collection(db, 'taskSubmissions'), where('workerId', '==', uid))),
        getDocs(query(collection(db, 'marketplaceReviews'), where('reviewerId', '==', uid))),
        getDocs(query(collection(db, 'marketplaceReviews'), where('revieweeId', '==', uid))),
        getDocs(query(collection(db, 'walletTransactions'), where('studentId', '==', uid), limit(30))),
      ]);

      setOpenTasks(
        openSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MarketplaceTask, 'id'>) }))
          .filter((t) => t.clientId !== uid)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
      setAssignedTasks(
        assignedSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MarketplaceTask, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
      setMyProposals(
        propSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskProposal, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
      setSubmissions(
        subSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskSubmissionRecord, 'id'>) }))
          .sort((a, b) => b.version - a.version)
      );

      const mergedReviews = new Map<string, MarketplaceReview>();
      for (const d of [...revGivenSnap.docs, ...revRecvSnap.docs]) {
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
      pushToast(err instanceof Error ? err.message : 'Unable to load worker workplace data.', 'error');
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

  const alreadyProposedIds = useMemo(
    () => new Set(myProposals.filter((p) => p.status !== 'withdrawn').map((p) => p.taskId)),
    [myProposals]
  );

  const acceptedProposalCount = myProposals.filter((p) => p.status === 'accepted').length;
  const acceptedToStart = assignedTasks.filter((t) => t.status === 'assigned' || t.status === 'accepted');
  const activeJobs = assignedTasks.filter((t) =>
    ['in_progress', 'submitted', 'resubmitted', 'under_client_review', 'under_admin_review'].includes(t.status)
  );
  const submittableJobs = assignedTasks.filter((t) => t.status === 'in_progress' || t.status === 'correction_requested');
  const correctionJobs = assignedTasks.filter((t) => t.status === 'correction_requested');
  const completedJobs = assignedTasks.filter((t) => ['approved', 'completed'].includes(t.status));

  const filteredOpenTasks = useMemo(() => {
    return openTasks
      .filter((t) => {
        if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          (t.requiredSkills || []).some((s) => s.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'budget_high') return b.budget - a.budget;
        if (sortBy === 'budget_low') return a.budget - b.budget;
        if (sortBy === 'deadline') return (a.deadline || '9999').localeCompare(b.deadline || '9999');
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [openTasks, categoryFilter, search, sortBy]);

  const filteredProposals = useMemo(() => {
    return myProposals.filter((p) => proposalFilter === 'all' || p.status === proposalFilter);
  }, [myProposals, proposalFilter]);

  const handleSubmitProposal = async (task: MarketplaceTask) => {
    if (!firebaseUser || !userRecord) return;
    if (alreadyProposedIds.has(task.id)) {
      pushToast('You have already submitted an active proposal for this job.', 'error');
      return;
    }
    const price = Number(proposedAmount || task.budget);
    if (!Number.isFinite(price) || price <= 0 || coverMessage.trim().length < 10) {
      pushToast('Enter a valid offer price and cover message (at least 10 characters).', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      const proposalId = makeId('prop');
      const batch = writeBatch(db);
      batch.set(doc(db, 'taskProposals', proposalId), {
        taskId: task.id,
        taskTitle: task.title,
        clientId: task.clientId,
        workerId: firebaseUser.uid,
        workerName: userRecord.fullName,
        workerEmail: userRecord.email,
        proposedAmount: price,
        currency: task.currency,
        estimatedDelivery: estimatedDelivery.trim() || '2 days',
        coverMessage: coverMessage.trim().slice(0, 2000),
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      batch.update(doc(db, 'marketplaceTasks', task.id), {
        proposalCount: increment(1),
        ...(task.status === 'open' || task.status === 'published' ? { status: 'proposal_pending' } : {}),
        updatedAt: now,
      });
      await batch.commit();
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
    setBusyId(proposal.id);
    try {
      await updateDoc(doc(db, 'taskProposals', proposal.id), {
        status: 'withdrawn',
        updatedAt: new Date().toISOString(),
      });
      pushToast('Proposal withdrawn.', 'info');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not withdraw proposal.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleStartTask = async (task: MarketplaceTask) => {
    setBusyId(task.id);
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
        details: `Worker started assigned job "${task.title}"`,
        actorRole: 'worker',
      });
      void triggerAutomatedEmail({ eventType: 'task.started', entityId: task.id });
      pushToast('Job started. Delivery tracking is now active.', 'success');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to start job.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitDeliverable = async (task: MarketplaceTask) => {
    if (!firebaseUser || !userRecord) return;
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
      const existingVersions = submissionsByTask[task.id] || [];
      const nextVersion = Math.max(task.submissionVersion || 0, existingVersions.length) + 1;
      const subId = makeId('sub');

      const batch = writeBatch(db);
      batch.set(doc(db, 'taskSubmissions', subId), {
        taskId: task.id,
        taskTitle: task.title,
        clientId: task.clientId,
        workerId: firebaseUser.uid,
        workerName: userRecord.fullName,
        version: nextVersion,
        notes: notes.slice(0, 2000),
        ...(submissionFileUrl ? { fileUrl: submissionFileUrl } : {}),
        ...(submissionFileName ? { fileName: submissionFileName } : {}),
        status: nextStatus,
        createdAt: now,
        updatedAt: now,
      });
      batch.update(doc(db, 'marketplaceTasks', task.id), {
        status: nextStatus,
        submittedAt: now,
        reviewWindowEndsAt,
        submissionNotes: notes,
        submissionFileUrl,
        submissionFileName,
        submissionVersion: nextVersion,
        updatedAt: now,
      });
      await batch.commit();

      await logAuditEvent({
        action: nextStatus === 'resubmitted' ? 'worker_resubmitted_work' : 'worker_submitted_work',
        targetType: 'marketplaceTasks',
        targetId: task.id,
        details: `Submitted version v${nextVersion} for "${task.title}"`,
        actorRole: 'worker',
      });
      void triggerAutomatedEmail({
        eventType: 'client.submission_received',
        entityId: task.id,
        discriminator: `${nextStatus}_v${nextVersion}_${now.slice(0, 16)}`,
      });
      setSubmissionNotes((prev) => ({ ...prev, [task.id]: '' }));
      setSubmissionFiles((prev) => ({ ...prev, [task.id]: null }));
      pushToast(`Version v${nextVersion} submitted. ${reviewWindowMins}-minute review window is active.`, 'success');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Deliverable submission failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRaiseDispute = async (task: MarketplaceTask) => {
    const reason = (disputeNotes[task.id] || '').trim();
    if (reason.length < 10) {
      pushToast('Describe the dispute clearly (at least 10 characters).', 'error');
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
        details: `Worker raised dispute: ${reason}`,
        actorRole: 'worker',
      });
      pushToast('Dispute logged for administrator review.', 'info');
      setDisputeNotes((prev) => ({ ...prev, [task.id]: '' }));
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not raise dispute.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const earningTransactions = transactions.filter((t) =>
    ['assignment_reward', 'video_reward', 'referral_reward'].includes(t.type)
  );
  const withdrawalTransactions = transactions.filter((t) => t.type === 'withdrawal');

  const renderJobCard = (task: MarketplaceTask, allowSubmit = true) => {
    const canStart = task.status === 'assigned' || task.status === 'accepted';
    const canSubmit = allowSubmit && (task.status === 'in_progress' || task.status === 'correction_requested');
    const canDispute = ['assigned', 'in_progress', 'submitted', 'resubmitted', 'correction_requested'].includes(task.status);
    const canReviewClient = ['approved', 'completed'].includes(task.status) && !task.workerReviewId;
    const taskSubs = submissionsByTask[task.id] || [];

    return (
      <article key={task.id} className="glass-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs text-[#94A3B8]">
              {task.category}
              <span aria-hidden="true"> · </span>
              Deadline {formatDate(task.deadline)}
              {task.clientName ? ` · Client: ${task.clientName}` : ''}
            </p>
            <h3 className="text-base font-semibold text-[#F8FAFC] mt-0.5">{task.title}</h3>
            <p className="text-xs mt-1 text-[#94A3B8]">
              <span className={`font-semibold ${getStatusColorClass(task.status)}`}>{formatStatusLabel(task.status)}</span>
              {task.startedAt ? ` · Started ${formatDateTime(task.startedAt)}` : ''}
              {task.reviewWindowEndsAt && ['submitted', 'resubmitted'].includes(task.status)
                ? ` · Review window until ${formatDateTime(task.reviewWindowEndsAt)}`
                : ''}
            </p>
          </div>
          <div className="sm:text-right shrink-0">
            <p className="num-currency text-lg font-bold text-[#00D98B]">
              {formatMoney(task.agreedAmount ?? task.budget, task.currency)}
            </p>
            {task.workerNetAmount !== undefined && (
              <p className="text-xs text-[#94A3B8] tabular-nums">
                Net credited: {formatMoney(task.workerNetAmount, task.currency)}
              </p>
            )}
          </div>
        </div>

        <JobLifecycleBar status={task.status} />

        {task.instructions && (
          <p className="text-xs text-[#CBD5E1] bg-[#070E1A] rounded-xl px-4 py-3 border border-white/[0.06]">
            Client instructions: {task.instructions}
          </p>
        )}

        {task.status === 'correction_requested' && task.correctionNotes && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 text-xs text-amber-200">
            Correction requested: {task.correctionNotes}
          </div>
        )}

        {task.attachmentUrl && (
          <a
            href={task.attachmentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8] hover:underline"
          >
            <Download className="w-3.5 h-3.5" />
            Task brief: {task.attachmentName || 'Download attachment'}
          </a>
        )}

        {canStart && (
          <div className="pt-2">
            <button
              type="button"
              disabled={busyId === task.id}
              onClick={() => void handleStartTask(task)}
              className={primaryBtnClass}
            >
              <Play className="w-4 h-4" /> Start Work
            </button>
          </div>
        )}

        {canSubmit && (
          <div className="pt-3 border-t border-white/[0.08] space-y-3">
            <label className={labelClass}>
              {task.status === 'correction_requested' ? 'Revision notes' : 'Submission notes'}
            </label>
            <textarea
              rows={3}
              value={submissionNotes[task.id] || ''}
              onChange={(e) => setSubmissionNotes((prev) => ({ ...prev, [task.id]: e.target.value }))}
              placeholder={
                task.status === 'correction_requested'
                  ? 'Explain how you addressed every requested correction...'
                  : 'Summarize the completed deliverables and any notes for the client...'
              }
              className={inputClass}
            />
            <label className="flex items-center gap-3 rounded-xl border border-dashed border-white/15 bg-[#070E1A] px-4 py-3 text-sm text-[#94A3B8] cursor-pointer hover:border-[#00D98B]/50 transition-colors">
              <FileUp className="w-4 h-4 text-[#00D98B] shrink-0" />
              <span className="truncate">
                {submissionFiles[task.id]?.name || 'Upload deliverable (PDF, DOCX, XLSX, ZIP, JPG, PNG, WebP · max 15 MB)'}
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
              <Send className="w-4 h-4" />
              {submitting
                ? 'Uploading deliverable...'
                : task.status === 'correction_requested'
                ? 'Resubmit Revised Work'
                : 'Submit Completed Work'}
            </button>
          </div>
        )}

        <SubmissionHistoryList submissions={taskSubs} />

        {canDispute && (
          <div className="pt-3 border-t border-white/[0.08] flex flex-col sm:flex-row gap-2.5">
            <input
              value={disputeNotes[task.id] || ''}
              onChange={(e) => setDisputeNotes((prev) => ({ ...prev, [task.id]: e.target.value }))}
              placeholder="Issue with this job? Enter dispute details..."
              className={`${inputClass} flex-1`}
            />
            <button
              type="button"
              disabled={busyId === task.id}
              onClick={() => void handleRaiseDispute(task)}
              className={dangerBtnClass}
            >
              <AlertTriangle className="w-4 h-4" /> Raise Dispute
            </button>
          </div>
        )}

        {canReviewClient && firebaseUser && userRecord && (
          <MarketplaceReviewForm
            task={task}
            reviewerId={firebaseUser.uid}
            reviewerName={userRecord.fullName}
            reviewerRole="worker"
            onSubmitted={() => {
              pushToast('Review submitted. Thank you!', 'success');
              void loadData();
            }}
            onError={(msg) => pushToast(msg, 'error')}
          />
        )}
      </article>
    );
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Worker Workplace"
        subtitle="Discover open client jobs, submit proposals, deliver versioned work, resolve corrections, and track verified earnings."
        action={
          <div className="flex flex-wrap gap-2.5">
            <Link to="/worker/browse" className={primaryBtnClass}>
              Browse Jobs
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
          label="Available Opportunities"
          value={loading ? '—' : openTasks.length}
          hint="Open for proposals"
          accent="blue"
        />
        <MetricBlock
          label="Proposals Submitted"
          value={loading ? '—' : myProposals.length}
          hint={`${acceptedProposalCount} accepted`}
          accent="default"
        />
        <MetricBlock
          label="Active Assignments"
          value={loading ? '—' : acceptedToStart.length + activeJobs.length + correctionJobs.length}
          hint={`${acceptedToStart.length} ready to start · ${correctionJobs.length} revision(s)`}
          accent="purple"
        />
        <MetricBlock
          label="Completed Jobs"
          value={loading ? '—' : completedJobs.length}
          hint={wallet ? `Available: ${formatMoney(wallet.availableBalance, wallet.currency)}` : 'No wallet yet'}
          accent="emerald"
        />
      </div>

      {/* Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-[#0D1726]/85 border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#F8FAFC]">Your Active Assignments</h2>
              <Link to="/worker/active" className="text-xs font-medium text-[#38BDF8] hover:underline whitespace-nowrap">
                View all ({assignedTasks.length})
              </Link>
            </div>
            {loading ? (
              <LoadingRows rows={3} />
            ) : assignedTasks.length === 0 ? (
              <EmptyState
                title="No assignments yet"
                description="Browse available client jobs and submit a competitive proposal to win your first assignment."
                action={<Link to="/worker/browse" className={primaryBtnClass}>Browse Available Jobs</Link>}
              />
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {assignedTasks.slice(0, 5).map((t) => (
                  <div key={t.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F8FAFC] truncate">{t.title}</p>
                        <p className="text-xs text-[#94A3B8] mt-0.5">
                          <span className={getStatusColorClass(t.status)}>{formatStatusLabel(t.status)}</span>
                          <span aria-hidden="true"> · </span>
                          Deadline {formatDate(t.deadline)}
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
            <h2 className="text-base font-bold text-[#F8FAFC]">Work Queue</h2>
            <div className="divide-y divide-white/[0.06] text-sm">
              {[
                { label: 'Jobs ready to start', count: acceptedToStart.length, to: '/worker/to-start', color: 'text-[#38BDF8]' },
                { label: 'Active in progress', count: activeJobs.length, to: '/worker/active', color: 'text-[#C4B5FD]' },
                { label: 'Corrections requested', count: correctionJobs.length, to: '/worker/corrections', color: 'text-amber-400' },
                { label: 'Ready to submit', count: submittableJobs.length, to: '/worker/submit', color: 'text-[#00D98B]' },
                { label: 'Completed jobs', count: completedJobs.length, to: '/worker/completed', color: 'text-[#00D98B]' },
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
            {wallet && (
              <div className="pt-3 border-t border-white/[0.08] space-y-1 text-xs text-[#94A3B8]">
                <p>Pending balance: <span className="font-mono text-[#38BDF8] tabular-nums">{formatMoney(wallet.pendingBalance || 0, wallet.currency)}</span></p>
                <p>Total earned: <span className="font-mono text-[#00D98B] tabular-nums">{formatMoney(wallet.totalEarned || 0, wallet.currency)}</span></p>
                <p>Total withdrawn: <span className="font-mono text-[#F8FAFC] tabular-nums">{formatMoney(wallet.totalWithdrawn || 0, wallet.currency)}</span></p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Available Jobs */}
      {activeTab === 'browse' && (
        <section className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search jobs by title, description, or skill..."
                className={`${inputClass} pl-10`}
              />
            </div>
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={`${inputClass} md:w-52`}>
              <option value="all">All categories</option>
              {MARKETPLACE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'budget_high' | 'budget_low' | 'deadline')}
              className={`${inputClass} md:w-44`}
            >
              <option value="newest">Newest first</option>
              <option value="budget_high">Highest budget</option>
              <option value="budget_low">Lowest budget</option>
              <option value="deadline">Soonest deadline</option>
            </select>
          </div>

          {loading ? (
            <LoadingRows rows={4} />
          ) : filteredOpenTasks.length === 0 ? (
            <EmptyState
              title="No matching jobs available"
              description="Check back soon as clients publish new opportunities, or broaden your filters."
            />
          ) : (
            <div className="space-y-4">
              {filteredOpenTasks.map((task) => {
                const proposed = alreadyProposedIds.has(task.id);
                const isOpenForm = selectedTaskId === task.id;
                return (
                  <article key={task.id} className="glass-card rounded-2xl p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-[#94A3B8]">
                          {task.category}
                          <span aria-hidden="true"> · </span>
                          Deadline {formatDate(task.deadline)}
                          {task.clientName ? ` · Client: ${task.clientName}` : ''}
                        </p>
                        <h3 className="text-base font-semibold text-[#F8FAFC] mt-0.5">{task.title}</h3>
                      </div>
                      <p className="num-currency text-lg font-bold text-[#00D98B] shrink-0">
                        {formatMoney(task.budget, task.currency)}
                      </p>
                    </div>
                    <p className="text-sm text-[#CBD5E1] leading-relaxed">{task.description}</p>
                    {task.requiredSkills && task.requiredSkills.length > 0 && (
                      <p className="text-xs text-[#94A3B8]">
                        Required skills: <span className="text-[#F8FAFC]">{task.requiredSkills.join(' · ')}</span>
                      </p>
                    )}
                    {task.instructions && (
                      <p className="text-xs text-[#94A3B8] bg-[#070E1A] rounded-xl px-4 py-3 border border-white/[0.06]">
                        {task.instructions}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-4 pt-1">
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
                          className="inline-flex items-center gap-1 text-xs text-[#38BDF8] hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Brief: {task.attachmentName || 'Attachment'}
                        </a>
                      )}
                    </div>

                    {isOpenForm && (
                      <div className="pt-4 border-t border-white/[0.08] space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className={labelClass}>Your proposed price ({task.currency})</label>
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
                              placeholder="e.g., 24 hours / 3 days"
                              className={inputClass}
                            />
                          </div>
                        </div>
                        <div>
                          <label className={labelClass}>Cover message</label>
                          <textarea
                            rows={3}
                            value={coverMessage}
                            onChange={(e) => setCoverMessage(e.target.value)}
                            placeholder="Share your relevant experience, methodology, and delivery timeline."
                            className={inputClass}
                          />
                        </div>
                        <div className="flex flex-wrap gap-2.5">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleSubmitProposal(task)}
                            className={primaryBtnClass}
                          >
                            {submitting ? 'Submitting...' : 'Confirm Proposal'}
                          </button>
                          <button type="button" onClick={() => setSelectedTaskId(null)} className={secondaryBtnClass}>
                            Cancel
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

      {/* My Proposals */}
      {activeTab === 'proposals' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#F8FAFC]">My Proposals</h2>
            <div className="flex flex-wrap gap-1 p-1 bg-[#0D1726] border border-white/[0.08] rounded-xl">
              {['all', 'pending', 'under_review', 'accepted', 'rejected', 'withdrawn'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setProposalFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    proposalFilter === st ? 'bg-[#00D98B]/15 text-[#00D98B]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {st === 'all' ? 'All' : st === 'pending' ? 'Submitted' : formatStatusLabel(st)}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <LoadingRows rows={3} />
          ) : filteredProposals.length === 0 ? (
            <EmptyState
              title="No proposals found"
              description="Submit proposals on available client jobs to track them here."
              action={<Link to="/worker/browse" className={primaryBtnClass}>Browse Jobs</Link>}
            />
          ) : (
            <div className="space-y-3">
              {filteredProposals.map((p) => (
                <article key={p.id} className="glass-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm font-semibold text-[#F8FAFC] truncate">{p.taskTitle}</h3>
                    <p className="text-xs text-[#94A3B8]">
                      <span className={`font-semibold ${getStatusColorClass(p.status)}`}>
                        {p.status === 'pending' ? 'Submitted' : formatStatusLabel(p.status)}
                      </span>
                      <span aria-hidden="true"> · </span>
                      ETA: {p.estimatedDelivery}
                      <span aria-hidden="true"> · </span>
                      {formatDateTime(p.createdAt)}
                    </p>
                    {p.clientFeedback && <p className="text-xs text-[#CBD5E1]">Client note: {p.clientFeedback}</p>}
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="num-currency text-base font-bold text-[#00D98B]">
                      {formatMoney(p.proposedAmount, p.currency)}
                    </span>
                    {(p.status === 'pending' || p.status === 'under_review') && (
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => void handleWithdrawProposal(p)}
                        className="text-xs font-medium text-rose-400 hover:underline cursor-pointer"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Accepted / Jobs to Start / Active / Submit / Corrections / Completed */}
      {(activeTab === 'accepted' ||
        activeTab === 'to-start' ||
        activeTab === 'active' ||
        activeTab === 'submit' ||
        activeTab === 'corrections' ||
        activeTab === 'completed') && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[#F8FAFC]">
            {activeTab === 'accepted'
              ? 'Accepted Jobs'
              : activeTab === 'to-start'
              ? 'Jobs Ready to Start'
              : activeTab === 'active'
              ? 'Active Jobs'
              : activeTab === 'submit'
              ? 'Submit Deliverables'
              : activeTab === 'corrections'
              ? 'Corrections Requested'
              : 'Completed Jobs'}
          </h2>
          {(() => {
            const list =
              activeTab === 'accepted' || activeTab === 'to-start'
                ? acceptedToStart
                : activeTab === 'active'
                ? activeJobs
                : activeTab === 'submit'
                ? submittableJobs
                : activeTab === 'corrections'
                ? correctionJobs
                : completedJobs;
            if (loading) return <LoadingRows rows={3} />;
            if (list.length === 0) {
              return (
                <EmptyState
                  title="No jobs in this queue"
                  description={
                    activeTab === 'completed'
                      ? 'Completed jobs and verified earnings appear here after client or admin approval.'
                      : 'Accepted and assigned jobs will appear here automatically as they progress.'
                  }
                  action={<Link to="/worker/browse" className={primaryBtnClass}>Browse Open Jobs</Link>}
                />
              );
            }
            return (
              <div className="space-y-4">
                {list.map((t) => renderJobCard(t, activeTab !== 'completed'))}
              </div>
            );
          })()}

          {activeTab === 'completed' && reviews.length > 0 && (
            <div className="pt-4 space-y-3">
              <h3 className="text-base font-bold text-[#F8FAFC]">Your Job Reviews</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {reviews.map((r) => (
                  <div key={r.id} className="glass-card rounded-2xl p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#F8FAFC] truncate">{r.taskTitle}</p>
                      <span className="inline-flex items-center gap-1 text-xs font-mono text-[#00D98B]">
                        <Star className="w-3.5 h-3.5 fill-[#00D98B]" /> {r.rating}/5
                      </span>
                    </div>
                    <p className="text-xs text-[#CBD5E1]">{r.comment}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* My Earnings / My Wallet / Withdrawals */}
      {(activeTab === 'earnings' || activeTab === 'wallet' || activeTab === 'withdrawals') && (
        <section className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBlock
              label="Available Balance"
              value={wallet ? formatMoney(wallet.availableBalance, wallet.currency) : '—'}
              accent="emerald"
            />
            <MetricBlock
              label="Pending Earnings"
              value={wallet ? formatMoney(wallet.pendingBalance || 0, wallet.currency) : '—'}
              accent="blue"
            />
            <MetricBlock
              label="Total Earnings"
              value={wallet ? formatMoney(wallet.totalEarned || 0, wallet.currency) : '—'}
              accent="purple"
            />
            <MetricBlock
              label="Total Withdrawals"
              value={wallet ? formatMoney(wallet.totalWithdrawn || 0, wallet.currency) : '—'}
              hint={`Current fee: ${portalSettings.withdrawalChargePercent ?? 25}%`}
              accent="default"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to="/dashboard/wallet" className={primaryBtnClass}>
              <Wallet className="w-4 h-4" /> Open Full Wallet
            </Link>
            <Link to="/dashboard/withdrawals" className={secondaryBtnClass}>
              <ArrowLeftRight className="w-4 h-4" /> Request Withdrawal
            </Link>
          </div>

          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.08]">
              <h2 className="text-base font-bold text-[#F8FAFC]">
                {activeTab === 'earnings'
                  ? 'Verified Earnings Ledger'
                  : activeTab === 'withdrawals'
                  ? 'Withdrawal Transactions'
                  : 'Wallet Activity'}
              </h2>
            </div>
            {(() => {
              const rows =
                activeTab === 'earnings'
                  ? earningTransactions
                  : activeTab === 'withdrawals'
                  ? withdrawalTransactions
                  : transactions;
              if (loading) return <div className="p-6"><LoadingRows rows={3} /></div>;
              if (rows.length === 0) {
                return (
                  <div className="p-6">
                    <EmptyState
                      title="No records yet"
                      description="All wallet credits are strictly verified and recorded server-side once work is approved."
                    />
                  </div>
                );
              }
              return (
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
                      {rows.map((tx) => (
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
              );
            })()}
          </div>
        </section>
      )}
    </div>
  );
}
